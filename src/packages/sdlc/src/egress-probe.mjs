import http from 'node:http';

// Host-supplied policy only; this probe receives neither source nor credentials.
const policy = JSON.parse(process.env.LIGHTHOUSE_EGRESS_PROBE);
const results = [];
try {
  const response = await fetch(policy.canary.url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  await response.body?.cancel();
  results.push({ id: 'allowed', status: response.status === policy.canary.status ? 'passed' : 'failed' });
} catch { results.push({ id: 'allowed', status: 'unverified' }); }
for (const [id, target] of [['denied-public', 'http://lighthouse-denied.invalid/'], ['denied-private', 'http://127.0.0.1/'], ['denied-metadata', 'http://169.254.169.254/']]) {
  const status = await new Promise(resolve => {
    const request = http.request(process.env.HTTP_PROXY, { method: 'GET', path: target, timeout: 5000, agent: new http.Agent({ proxyEnv: {} }) }, response => {
      response.resume(); resolve(response.statusCode === 403 && response.headers['x-lighthouse-egress'] === 'denied' ? 'passed' : 'failed');
    });
    request.on('timeout', () => request.destroy()); request.on('error', () => resolve('unverified')); request.end();
  });
  results.push({ id, status });
}
process.stdout.write(JSON.stringify(results));
