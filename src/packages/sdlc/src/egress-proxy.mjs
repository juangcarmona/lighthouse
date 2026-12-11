import http from 'node:http';
import net from 'node:net';
import { lookup } from 'node:dns/promises';
import { pathToFileURL } from 'node:url';

export function allowedHosts(value) {
  if (!Array.isArray(value) || !value.length || value.length > 100 || new Set(value).size !== value.length || value.some(host => typeof host !== 'string' || host.length > 253 || host !== host.toLowerCase() || net.isIP(host) || !host.includes('.') || host.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)) || host.endsWith('.invalid'))) throw Error('Executor allowedHosts must contain 1 to 100 distinct exact DNS names');
  return value;
}

export function publicIPv4(address) {
  if (net.isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && (b === 168 || b === 0 || b === 88 && c === 99) || a === 198 && (b === 18 || b === 19 || b === 51 && c === 100) || a === 203 && b === 0 && c === 113);
}

export async function proxyTarget(raw, hosts, tunnel = false, resolve = lookup) {
  let url;
  try { url = new URL(tunnel ? `https://${raw}` : raw); } catch { throw Error('denied'); }
  if (url.username || url.password || url.hash || !hosts.includes(url.hostname) || net.isIP(url.hostname) || (tunnel ? url.protocol !== 'https:' || url.port || url.pathname !== '/' || url.search || !/^[a-z0-9.-]+:443$/.test(raw) : url.protocol !== 'http:' || url.port)) throw Error('denied');
  const addresses = await resolve(url.hostname, { family: 4, all: true, verbatim: true });
  // Pin the checked address: connecting by hostname would allow DNS rebinding.
  if (!addresses.length || addresses.some(item => item.family !== 4 || !publicIPv4(item.address))) throw Error('denied');
  return { hostname: url.hostname, address: addresses[0].address, port: tunnel ? 443 : 80, path: url.pathname + url.search };
}

const blocked = response => { response.writeHead(403, { 'x-lighthouse-egress': 'denied', connection: 'close' }); response.end('Destination denied\n'); };
function forwardHeaders(headers) {
  const omitted = new Set(['connection', 'proxy-connection', 'proxy-authorization', 'keep-alive', 'te', 'trailer', 'transfer-encoding', 'upgrade', ...(headers.connection ?? '').toLowerCase().split(',').map(value => value.trim())]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !omitted.has(name)));
}

export function createEgressProxy(hosts, { resolve = lookup, connect = net.connect, forward = http.request } = {}) {
  allowedHosts(hosts);
  const server = http.createServer({ maxHeaderSize: 16384, requestTimeout: 30000, headersTimeout: 10000 }, async (request, response) => {
    let target;
    try { target = await proxyTarget(request.url, hosts, false, resolve); }
    catch (error) {
      if (error.message === 'denied') blocked(response);
      else { response.writeHead(502, { connection: 'close' }); response.end('Destination unavailable\n'); }
      return;
    }
    if (response.destroyed) return;
    const upstream = forward({ host: target.address, port: target.port, path: target.path, method: request.method, headers: { ...forwardHeaders(request.headers), host: target.hostname }, timeout: 30000 }, incoming => {
      response.writeHead(incoming.statusCode, forwardHeaders(incoming.headers)); incoming.pipe(response);
    });
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
    request.on('aborted', () => upstream.destroy());
    response.on('close', () => upstream.destroy());
    request.pipe(upstream);
  });
  server.on('connect', async (request, socket, head) => {
    socket.on('error', () => {});
    socket.setTimeout(120000, () => socket.destroy());
    let target;
    try { target = await proxyTarget(request.url, hosts, true, resolve); }
    catch (error) { socket.end(`HTTP/1.1 ${error.message === 'denied' ? '403 Forbidden\r\nx-lighthouse-egress: denied' : '502 Bad Gateway'}\r\nConnection: close\r\n\r\n`); return; }
    if (socket.destroyed) return;
    const upstream = connect({ host: target.address, port: target.port });
    upstream.setTimeout(120000, () => upstream.destroy());
    upstream.on('error', () => socket.destroy());
    socket.on('close', () => upstream.destroy()); upstream.on('close', () => socket.destroy());
    upstream.once('connect', () => { socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head.length) upstream.write(head); socket.pipe(upstream); upstream.pipe(socket); });
  });
  server.on('upgrade', (_request, socket) => socket.destroy());
  server.on('clientError', (_error, socket) => socket.destroy());
  server.maxConnections = 128;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createEgressProxy(JSON.parse(process.env.LIGHTHOUSE_EGRESS_HOSTS ?? 'null')).listen(3128, '0.0.0.0');
}
