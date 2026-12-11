import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { allowedHosts } from './egress-proxy.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id = value => /^[a-f0-9]{64}$/.test(value ?? '');
export function selectExecutor(config, required) {
  if (required !== undefined && !['baseline', 'hardened'].includes(required)) throw Error('Unsupported required executor profile');
  const policy = config.executor;
  if (policy === undefined) {
    if (required === 'hardened') throw Error('Repository requires a hardened executor; operator must configure executor before execution');
    return null;
  }
  if (!policy || Object.keys(policy).some(key => !['profile', 'allowedHosts', 'canary'].includes(key)) || policy.profile !== 'hardened') throw Error('Invalid operator executor policy; omit executor for the baseline');
  allowedHosts(policy.allowedHosts);
  let url;
  try { url = new URL(policy.canary?.url); } catch { throw Error('Hardened executor requires an allowed HTTPS canary and expected HTTP status'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || url.search || !policy.allowedHosts.includes(url.hostname) || !Number.isInteger(policy.canary.status) || policy.canary.status < 200 || policy.canary.status > 499 || Object.keys(policy.canary).some(key => !['url', 'status'].includes(key))) throw Error('Hardened executor requires an allowed HTTPS canary and expected HTTP status');
  const selected = { profile: 'hardened', allowedHosts: [...policy.allowedHosts].sort(), canary: { url: url.href, status: policy.canary.status } };
  return { ...selected, policyDigest: digest(selected) };
}

export async function startExecutor({ policy, image, uid, name, network, harness, run, identity }) {
  const proxy = `${name}-proxy`, egress = `${name}-egress`;
  const receipt = { profile: 'hardened', status: 'unverified', image, policyDigest: policy.policyDigest, identity, credentials: 'in-container-provider-auth; no-provider-auth-in-proxy-or-checks', probes: [] };
  let egressAttempted = false, proxyAttempted = false;
  const cleanup = () => {
    let clean = true;
    if (proxyAttempted) { try { run(['rm', '-f', '-v', proxy]); proxyAttempted = false; } catch { clean = false; } }
    if (egressAttempted) { try { run(['network', 'rm', egress]); egressAttempted = false; } catch { clean = false; } }
    return clean;
  };
  try {
    if (!/^sha256:[a-f0-9]{64}$/.test(image ?? '') || !Number.isInteger(uid) || uid < 1 || !id(identity?.runId) || !/^[a-f0-9]{40}$/.test(identity.sourceRevision ?? '') || !/^\d+$/.test(String(identity.workflowRunId ?? '')) || !Number.isSafeInteger(identity.attempt) || identity.attempt < 1) throw Error('Executor needs a pinned image, non-root UID and immutable run ownership');
    const inspectNetwork = () => JSON.parse(run(['network', 'inspect', network]))[0];
    const internal = inspectNetwork();
    if (!id(internal?.Id) || internal.Driver !== 'bridge' || internal.Internal !== true || internal.EnableIPv6 !== false || internal.Options?.['com.docker.network.bridge.gateway_mode_ipv4'] !== 'isolated') throw Error('Unenforced executor network');
    egressAttempted = true; run(['network', 'create', egress]);
    proxyAttempted = true;
    run(['run', '-d', '--init', '--name', proxy, '--network', egress, '--user', `${uid}:${uid}`, '--read-only', '--memory', '128m', '--memory-swap', '128m', '--cpus', '1', '--pids-limit', '64', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--mount', `type=bind,src=${join(harness, 'src/egress-proxy.mjs')},dst=/proxy.mjs,readonly`, '--env', `LIGHTHOUSE_EGRESS_HOSTS=${JSON.stringify(policy.allowedHosts)}`, '--entrypoint', 'node', image, '/proxy.mjs']);
    run(['network', 'connect', network, proxy]);
    const container = JSON.parse(run(['container', 'inspect', proxy]))[0];
    const address = container?.NetworkSettings?.Networks?.[network]?.IPAddress;
    if (!id(container?.Id) || container.State?.Running !== true || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address ?? '')) throw Error('Executor proxy unavailable');
    const proxyUrl = `http://${address}:3128`;
    const env = [`HTTP_PROXY=${proxyUrl}`, `HTTPS_PROXY=${proxyUrl}`, `http_proxy=${proxyUrl}`, `https_proxy=${proxyUrl}`, 'NO_PROXY=localhost,127.0.0.1,postgres', 'no_proxy=localhost,127.0.0.1,postgres', 'NODE_USE_ENV_PROXY=1'];
    // Readiness and every probe run inside the same restricted network as the workload.
    run(['exec', proxy, 'node', '-e', 'const n=require("node:net");let tries=0;function probe(){const s=n.connect(3128,"127.0.0.1");s.on("connect",()=>{s.end();process.exit(0)});s.on("error",()=>{s.destroy();if(++tries>=30)process.exit(1);setTimeout(probe,100)})}probe()']);
    const output = run(['run', '--rm', '--network', network, '--dns', '127.0.0.1', '--user', `${uid}:${uid}`, '--read-only', '--memory', '128m', '--memory-swap', '128m', '--cpus', '1', '--pids-limit', '64', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', ...env.flatMap(value => ['--env', value]), '--env', `LIGHTHOUSE_EGRESS_PROBE=${JSON.stringify({ canary: policy.canary })}`, '--mount', `type=bind,src=${join(harness, 'src/egress-probe.mjs')},dst=/probe.mjs,readonly`, '--entrypoint', 'node', image, '/probe.mjs']);
    const probes = JSON.parse(output);
    const expected = ['allowed', 'denied-public', 'denied-private', 'denied-metadata'];
    if (!Array.isArray(probes) || probes.length !== expected.length || probes.some((probe, index) => probe?.id !== expected[index] || !['passed', 'failed', 'unverified'].includes(probe.status))) throw Error('Executor probes unavailable');
    receipt.probes = probes.map(({ id, status }) => ({ id, status }));
    receipt.status = probes.some(probe => probe.status === 'failed') ? 'failed' : probes.every(probe => probe.status === 'passed') ? 'passed' : 'unverified';
    if (receipt.status !== 'passed') throw Error('Executor qualification did not pass');
    receipt.networkId = internal.Id; receipt.proxyId = container.Id;
    const verify = () => {
      try {
        const current = inspectNetwork(), active = JSON.parse(run(['container', 'inspect', proxy]))[0];
        if (current.Id !== internal.Id || current.Driver !== 'bridge' || current.Internal !== true || current.EnableIPv6 !== false || current.Options?.['com.docker.network.bridge.gateway_mode_ipv4'] !== 'isolated' || active?.Id !== container.Id || active.State?.Running !== true || active.NetworkSettings?.Networks?.[network]?.IPAddress !== address) throw Error('drift');
      } catch {
        receipt.status = 'failed';
        throw Error('Hardened executor controls changed; stop before execution');
      }
    };
    verify();
    return { env, cleanup, verify, receipt };
  } catch {
    if (receipt.status === 'passed') receipt.status = 'failed';
    cleanup();
    const error = Error(`Hardened executor ${receipt.status}; inspect the allowed canary, pinned image and Docker isolated-network support before retrying`);
    error.executorReceipt = receipt;
    throw error;
  }
}
