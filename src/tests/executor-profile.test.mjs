import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { once } from 'node:events';
import { allowedHosts, publicIPv4, proxyTarget, createEgressProxy } from '../packages/sdlc/src/egress-proxy.mjs';
import { selectExecutor, startExecutor } from '../packages/sdlc/src/executor-profile.mjs';
import { selectEnvironment, validateEnvironment, startEnvironment, environmentArgs } from '../packages/sdlc/src/execution-environment.mjs';
import { validateCheckReceipt, changesDigest } from '../packages/sdlc/src/implementation.mjs';

const config = { executor: { profile: 'hardened', allowedHosts: ['api.example.com', 'registry.example.com'], canary: { url: 'https://api.example.com/status', status: 401 } } };
const image = `sha256:${'a'.repeat(64)}`, networkId = 'b'.repeat(64), proxyId = 'c'.repeat(64);
const identity = { runId: 'd'.repeat(64), sourceRevision: 'e'.repeat(40), workflowRunId: '123', attempt: 1 };
const publicLookup = async () => [{ address: '93.184.215.14', family: 4 }];

test('baseline stays opt-in and a required hardened executor never silently falls back', () => {
  assert.equal(selectExecutor({}, undefined), null);
  assert.equal(selectExecutor({}, 'baseline'), null);
  assert.throws(() => selectExecutor({}, 'hardened'), /requires a hardened/);
  for (const executor of [null, {}, { ...config.executor, profile: 'other' }, { ...config.executor, mounts: ['/'] }, { ...config.executor, canary: { url: 'https://api.example.com/?secret=1', status: 200 } }, { ...config.executor, canary: { url: 'https://elsewhere.example.com/', status: 200 } }, { ...config.executor, canary: { url: 'https://api.example.com/', status: 502 } }]) assert.throws(() => selectExecutor({ executor }), /executor/);
  const policy = selectExecutor(config);
  assert.equal(policy.policyDigest, selectExecutor({ executor: { ...config.executor, allowedHosts: [...config.executor.allowedHosts].reverse() } }).policyDigest);
  assert.notEqual(policy.policyDigest, selectExecutor({ executor: { ...config.executor, canary: { ...config.executor.canary, status: 200 } } }).policyDigest);
  const declaration = { schemaVersion: 1, profile: 'base', services: [], executorProfile: 'hardened' };
  assert.equal(validateEnvironment(declaration), declaration);
  assert.throws(() => validateEnvironment({ ...declaration, executorProfile: 'unknown' }), /environment.json/);
  assert.deepEqual(selectEnvironment({ environments: { base: { image } } }, declaration), { profile: 'base', image });
});

test('exact DNS allowlist rejects wildcards, URLs, IPs, duplicates and suffix tricks', async () => {
  for (const hosts of [[], ['*.example.com'], ['127.0.0.1'], ['localhost'], ['a.example.com', 'a.example.com'], ['API.example.com'], ['https://api.example.com'], ['x.invalid']]) assert.throws(() => allowedHosts(hosts));
  const hosts = allowedHosts(['api.example.com']);
  const resolved = await proxyTarget('http://api.example.com/v1?foo=bar', hosts, false, publicLookup);
  assert.deepEqual(resolved, { hostname: 'api.example.com', address: '93.184.215.14', port: 80, path: '/v1?foo=bar' });
  assert.equal((await proxyTarget('api.example.com:443', hosts, true, publicLookup)).port, 443);
  for (const url of ['http://api.example.com.evil.example/', 'http://user@api.example.com/', 'http://api.example.com:8080/', 'https://api.example.com/', 'http://api.example.com./', 'http://127.1/', 'http://2130706433/', 'http://[::1]/']) await assert.rejects(proxyTarget(url, hosts, false, publicLookup), /denied/);
  for (const authority of ['api.example.com:80', 'api.example.com:443/path', 'api.example.com:443?x', 'user@api.example.com:443']) await assert.rejects(proxyTarget(authority, hosts, true, publicLookup), /denied/);
});

test('private, metadata, mapped IPv6, reserved and mixed DNS answers cannot be tunneled', async () => {
  for (const address of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '255.255.255.255', '::1', '::ffff:127.0.0.1']) {
    assert.equal(publicIPv4(address), false, address);
    await assert.rejects(proxyTarget('api.example.com:443', ['api.example.com'], true, async () => [{ address: '93.184.215.14', family: 4 }, { address, family: 4 }]), /denied/);
  }
  assert.equal(publicIPv4('8.8.8.8'), true);
  let calls = 0;
  const resolve = async () => [{ address: ++calls === 1 ? '93.184.215.14' : '10.0.0.1', family: 4 }];
  assert.equal((await proxyTarget('api.example.com:443', ['api.example.com'], true, resolve)).address, '93.184.215.14');
  await assert.rejects(proxyTarget('api.example.com:443', ['api.example.com'], true, resolve), /denied/);
});

async function listen(server, t) {
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  return server.address().port;
}
function proxyGet(port, target, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname: '127.0.0.1', port, path: target, headers, agent: false }, response => {
      let body = ''; response.on('data', chunk => body += chunk); response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    });
    request.on('error', reject); request.end();
  });
}
test('proxy forwards only the pinned public address and strips proxy credentials', async t => {
  let seen, pinned;
  const upstream = http.createServer((request, response) => { seen = { headers: request.headers, url: request.url }; response.writeHead(302, { location: 'http://169.254.169.254/' }); response.end('redirect'); });
  const upstreamPort = await listen(upstream, t);
  const proxy = createEgressProxy(['api.example.com'], { resolve: publicLookup, forward(options, callback) { pinned = options; return http.request({ ...options, host: '127.0.0.1', port: upstreamPort }, callback); } });
  const port = await listen(proxy, t);
  const response = await proxyGet(port, 'http://api.example.com/one', { 'proxy-authorization': 'synthetic-secret', host: 'forged.example.com' });
  assert.equal(response.status, 302); assert.equal(pinned.host, '93.184.215.14'); assert.equal(seen.headers.host, 'api.example.com'); assert.equal(seen.headers['proxy-authorization'], undefined);
  const denied = await proxyGet(port, response.headers.location);
  assert.equal(denied.status, 403); assert.equal(denied.headers['x-lighthouse-egress'], 'denied');
  assert.equal(seen.url, '/one'); assert.ok(!JSON.stringify(denied).includes('synthetic-secret'));
});
test('DNS outage is unavailable rather than a passing denial, and private DNS never connects', async t => {
  for (const [resolve, expected] of [[async () => { throw Error('private resolver diagnostic'); }, 502], [async () => [{ address: '10.0.0.1', family: 4 }], 403]]) {
    const proxy = createEgressProxy(['api.example.com'], { resolve, forward() { assert.fail('denied lookup forwarded'); } });
    const response = await proxyGet(await listen(proxy, t), 'http://api.example.com/');
    assert.equal(response.status, expected); assert.ok(!response.body.includes('private resolver diagnostic'));
  }
});
test('HTTPS CONNECT uses the pinned address and rejects unapproved tunnels', async t => {
  const echo = net.createServer(socket => socket.pipe(socket));
  const echoPort = await listen(echo, t);
  let pinned;
  const proxy = createEgressProxy(['api.example.com'], { resolve: publicLookup, connect(options) { pinned = options; return net.connect(echoPort, '127.0.0.1'); } });
  const port = await listen(proxy, t);
  const result = await new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, method: 'CONNECT', path: 'api.example.com:443' });
    request.on('error', reject); request.on('connect', (response, socket) => { socket.on('error', reject); socket.write('hello'); socket.once('data', bytes => { socket.destroy(); resolve({ status: response.statusCode, text: bytes.toString() }); }); }); request.end();
  });
  assert.deepEqual(result, { status: 200, text: 'hello' }); assert.deepEqual(pinned, { host: '93.184.215.14', port: 443 });
  const status = await new Promise((resolve, reject) => { const request = http.request({ host: '127.0.0.1', port, method: 'CONNECT', path: '169.254.169.254:443' }); request.on('error', reject); request.on('connect', (response, socket) => { socket.destroy(); resolve(response.statusCode); }); request.end(); });
  assert.equal(status, 403);
});

function runtimeFixture({ probeStatus = 'passed', fail, networkChange = false } = {}) {
  const calls = [], network = { Id: networkId, Driver: 'bridge', Internal: true, EnableIPv6: false, Options: { 'com.docker.network.bridge.gateway_mode_ipv4': 'isolated' } };
  let reads = 0;
  const run = args => {
    calls.push(args);
    if (fail?.(args)) throw Error('synthetic-secret in private Docker diagnostic');
    if (args[0] === 'network' && args[1] === 'inspect') return JSON.stringify([{ ...network, ...(networkChange && ++reads > 1 ? { Internal: false } : {}) }]);
    if (args[0] === 'container' && args[1] === 'inspect') return JSON.stringify([{ Id: proxyId, State: { Running: true }, NetworkSettings: { Networks: { 'lighthouse-test-network': { IPAddress: '172.20.0.2' }, 'lighthouse-test-agent-network': { IPAddress: '172.20.0.2' } } } }]);
    if (args.includes('/probe.mjs')) return JSON.stringify(['allowed', 'denied-public', 'denied-private', 'denied-metadata'].map(id => ({ id, status: probeStatus })));
    if (args.includes('node') && args.includes('--version')) return 'v24.13.0';
    if (args.includes('opencode')) return 'opencode v2.1.0';
    return 'ok';
  };
  return { calls, run, network };
}
const startOptions = { policy: selectExecutor(config), image, uid: 20003, name: 'lighthouse-test', network: 'lighthouse-test-network', harness: '/trusted/harness', identity };
test('fresh boundary receipts bind image, run and policy; proxy and probes receive no provider auth', async () => {
  const f = runtimeFixture();
  const executor = await startExecutor({ ...startOptions, run: f.run });
  assert.equal(executor.receipt.status, 'passed'); assert.deepEqual(executor.receipt.identity, identity); assert.equal(executor.receipt.image, image); assert.equal(executor.receipt.networkId, networkId);
  assert.equal(executor.receipt.policyDigest, selectExecutor(config).policyDigest);
  for (const args of f.calls.filter(args => args[0] === 'run')) {
    assert.ok(!args.some(value => value.includes('authVolume') || value.includes('docker.sock') || value.includes('/workspace')));
    assert.ok(args.includes('--read-only')); assert.ok(args.includes('--cap-drop')); assert.ok(!args.includes('--publish'));
  }
  const probe = f.calls.find(args => args.includes('/probe.mjs'));
  assert.ok(probe.includes('--dns')); assert.ok(probe.includes('127.0.0.1')); assert.ok(probe.includes('NODE_USE_ENV_PROXY=1'));
  executor.verify(); assert.equal(executor.cleanup(), true);
  const count = f.calls.length; executor.cleanup(); assert.equal(f.calls.length, count);
});
test('negative-control failure, timeout, provisioning failure and drift stop without fallback or leaked logs', async () => {
  for (const options of [{ probeStatus: 'failed' }, { probeStatus: 'unverified' }, { fail: args => args[0] === 'network' && args[1] === 'connect' }, { networkChange: true }]) {
    const f = runtimeFixture(options);
    await assert.rejects(startExecutor({ ...startOptions, run: f.run }), error => {
      assert.match(error.message, /Hardened executor/); assert.ok(!error.message.includes('synthetic-secret')); assert.notEqual(error.executorReceipt.status, 'passed'); return true;
    });
    assert.ok(f.calls.some(args => args[0] === 'rm'));
    assert.ok(f.calls.some(args => args[0] === 'network' && args[1] === 'rm'));
  }
});
test('restricted environment creates an isolated gateway and cleans proxy before its internal network', async () => {
  const f = runtimeFixture();
  const runtime = await startEnvironment({ image, executor: selectExecutor(config), identity, name: 'lighthouse-test-agent', uid: 20003, run: f.run });
  assert.ok(f.calls.some(args => args[0] === 'network' && args[1] === 'create' && args.includes('--internal') && args.includes('com.docker.network.bridge.gateway_mode_ipv4=isolated')));
  assert.ok(environmentArgs(runtime).includes('HTTP_PROXY=http://172.20.0.2:3128'));
  assert.equal(runtime.executor.phase, 'agent'); runtime.verifyExecutor(); assert.equal(runtime.cleanup(), true);
  const removed = f.calls.filter(args => args[0] === 'rm' || args[0] === 'network' && args[1] === 'rm');
  assert.equal(removed[0].at(-1), 'lighthouse-test-agent-proxy'); assert.equal(removed.at(-1).at(-1), 'lighthouse-test-agent-network');
});

test('required hardened check receipts reject a missing boundary, stale identity or failed control', () => {
  const request = { ...identity, implementation: { environment: { schemaVersion: 1, profile: 'base', services: [], executorProfile: 'hardened' }, policy: { checks: [['npm', 'test']] } } };
  const executor = { profile: 'hardened', status: 'passed', phase: 'validation', image, identity, networkId, proxyId, policyDigest: selectExecutor(config).policyDigest, probes: ['allowed', 'denied-public', 'denied-private', 'denied-metadata'].map(id => ({ id, status: 'passed' })) };
  const receipt = { runId: identity.runId, sourceRevision: identity.sourceRevision, changesDigest: changesDigest([]), image, environment: { profile: 'base', image, services: [] }, executor, checks: [{ command: ['npm', 'test'], exitCode: 0 }] };
  assert.equal(validateCheckReceipt(receipt, request, []), true);
  for (const boundary of [undefined, { ...executor, status: 'unverified' }, { ...executor, phase: 'agent' }, { ...executor, identity: { ...identity, attempt: 2 } }, { ...executor, probes: executor.probes.slice(1) }, { ...executor, probes: executor.probes.map(probe => ({ ...probe, status: 'failed' })) }]) assert.throws(() => validateCheckReceipt({ ...receipt, executor: boundary }, request, []), /hardened executor receipt/);
});
