import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { sdkRequirement, aspireVersion, compatibleSdk, compatibleAspire, bundleProbe } from './dotnet-prerequisites.mjs';
import { startExecutor } from './executor-profile.mjs';
import { fileURLToPath } from 'node:url';

const imageId = value => /^sha256:[a-f0-9]{64}$/.test(value ?? '');
export function validateEnvironment(value) {
  if (!value || Object.keys(value).some(k => !['schemaVersion', 'profile', 'services', 'executorProfile'].includes(k)) || value.schemaVersion !== 1 || !['base', 'dotnet'].includes(value.profile) || !Array.isArray(value.services) || value.services.length > 1 || value.services.some(s => s !== 'postgresql') || value.executorProfile !== undefined && !['baseline', 'hardened'].includes(value.executorProfile)) {
    throw Error('Invalid .lighthouse/environment.json: use schemaVersion 1, profile base or dotnet, and services [] or ["postgresql"]');
  }
  return value;
}
export function selectEnvironment(config, declaration) {
  if (declaration === null || declaration === undefined) return null;
  validateEnvironment(declaration);
  const selected = config.environments?.[declaration.profile];
  if (!imageId(selected?.image)) throw Error(`Operator must provision environments.${declaration.profile}.image as a pinned local sha256 image ID`);
  if (declaration.services.includes('postgresql') && !imageId(selected.postgresImage)) throw Error(`Operator must pin environments.${declaration.profile}.postgresImage (PostgreSQL 17)`);
  return { profile: declaration.profile, image: selected.image, ...(declaration.services.includes('postgresql') ? { postgresImage: selected.postgresImage } : {}) };
}

// This module runs on the trusted host only. Never mount Docker access in a workload.
const docker = args => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
export const environmentReceipt = selected => selected ? { profile: selected.profile, image: selected.image, services: selected.postgresImage ? [{ type: 'postgresql', image: selected.postgresImage }] : [] } : null;
export const environmentArgs = runtime => runtime ? [...(runtime.network ? ['--network', runtime.network] : []), ...(runtime.restricted ? ['--dns', '127.0.0.1'] : []), ...runtime.env.flatMap(value => ['--env', value])] : [];
export function redactEnvironmentLog(runtime, text) {
  for (const value of runtime.env.filter(v => v.startsWith('SOFA_TEST_DATABASE='))) {
    const connection = value.slice('SOFA_TEST_DATABASE='.length);
    text = text.replaceAll(connection, '[TEST DATABASE]').replaceAll(connection.split('Password=')[1], '[REDACTED]');
  }
  return text;
}

export async function startEnvironment({ selected, image, commands = [], agent = true, name, uid, executor = null, identity, run = docker, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), warn = message => console.error(message) }) {
  if (executor && !selected && !image) throw Error('Hardened executor requires a pinned workload image');
  if (!selected && !image) return { env: [], cleanup() {} };
  const preflight = selected ?? { profile: 'legacy', image };
  const restricted = executor?.profile === 'hardened';
  if ((selected || restricted) && !/^lighthouse-[a-z0-9-]{1,180}$/.test(name)) throw Error('Invalid environment run name');
  const network = selected?.postgresImage || restricted ? `${name}-network` : null;
  const database = `${name}-postgres`;
  let networkAttempted = false, databaseAttempted = false, boundary;
  const cleanup = () => {
    const failures = [];
    if (boundary?.cleanup() === false) failures.push('executor proxy');
    if (databaseAttempted) { try { run(['rm', '-f', '-v', database]); databaseAttempted = false; } catch { failures.push('PostgreSQL container'); } }
    if (networkAttempted) { try { run(['network', 'rm', network]); networkAttempted = false; } catch { failures.push('test network'); } }
    if (failures.length) { warn(`Environment cleanup failed for ${name}: ${failures.join(', ')}; operator cleanup required`); return false; }
    return true;
  };
  const runtime = { network, restricted, env: ['PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium', 'CHROMIUM_PATH=/usr/bin/chromium', 'DOTNET_CLI_HOME=/tmp/dotnet', 'NUGET_PACKAGES=/tmp/nuget-packages', 'DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1', 'DOTNET_NOLOGO=1', 'DOTNET_CLI_TELEMETRY_OPTOUT=1'], cleanup };
  const probe = (label, command) => {
    try {
      return run(['run', '--rm', '--network', 'none', '--user', `${uid}:${uid}`, '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--read-only', '--tmpfs', '/tmp:rw,exec,size=128m', '--env', 'HOME=/tmp', '--env', 'DOTNET_CLI_HOME=/tmp/dotnet', '--env', 'DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1', '--entrypoint', command[0], preflight.image, ...command.slice(1)]).trim();
    } catch { throw Error(`Environment ${preflight.profile} prerequisite failed: ${label}; rebuild and repin the selected image`); }
  };
  try {
    if (!/^v24\./.test(probe('Node.js 24', ['node', '--version']))) throw Error('Environment requires Node.js 24');
    if (selected) { probe('npm', ['npm', '--version']); probe('Git', ['git', '--version']); probe('Chromium', ['chromium', '--version']); }
    if ((selected || agent) && probe('OpenCode 2.1.0', ['opencode', '--version']) !== 'opencode v2.1.0') throw Error('Environment requires OpenCode 2.1.0');
    if (selected?.profile === 'dotnet') {
      if (!compatibleSdk(probe(sdkRequirement, ['dotnet', '--list-sdks']))) throw Error(`Environment requires ${sdkRequirement}`);
      if (!compatibleAspire(probe(`Aspire CLI ${aspireVersion}`, ['aspire', '--version']))) throw Error(`Environment requires Aspire CLI ${aspireVersion}`);
      probe(`Aspire bundle ${aspireVersion}`, ['node', '-e', bundleProbe]);
    }
    // Check image executables without running repository commands before their workspace exists.
    const executables = new Set(commands.flatMap(command => command[0] === 'env' ? ['env', command.slice(1).find(arg => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(arg))] : [command[0]]));
    for (const executable of executables) {
      if (!executable || executable.startsWith('-') || executable.includes('/') && !executable.startsWith('/') || /^\/(workspace|harness)\//.test(executable)) continue;
      probe(`executable ${executable}`, ['node', '-e', 'const fs=require("node:fs"),p=require("node:path"),name=process.argv[1],paths=p.isAbsolute(name)?[name]:(process.env.PATH||"").split(p.delimiter).map(dir=>p.join(dir,name));if(!paths.some(file=>{try{fs.accessSync(file,fs.constants.X_OK);return fs.statSync(file).isFile()}catch{return false}}))process.exit(1)', executable]);
    }
    if (network) {
      networkAttempted = true; run(['network', 'create', ...(restricted ? ['--internal', '--opt', 'com.docker.network.bridge.gateway_mode_ipv4=isolated'] : []), network]);
    }
    if (selected?.postgresImage) {
      const password = randomBytes(24).toString('hex');
      databaseAttempted = true;
      run(['run', '-d', '--name', database, '--network', network, '--network-alias', 'postgres', '--user', '999:999', '--read-only', '--memory', '512m', '--cpus', '1', '--pids-limit', '128', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--tmpfs', '/var/lib/postgresql/data:rw,size=512m,uid=999,gid=999', '--tmpfs', '/var/run/postgresql:rw,size=16m,uid=999,gid=999', '--tmpfs', '/tmp:rw,size=16m', '--env', 'POSTGRES_DB=sofa', '--env', 'POSTGRES_USER=sofa', '--env', `POSTGRES_PASSWORD=${password}`, selected.postgresImage]);
      let ready = false;
      const readinessDeadline = Date.now() + 30000;
      for (let attempt = 0; attempt < 30 && Date.now() < readinessDeadline; attempt++) {
        try { run(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-t', '1', '-U', 'sofa', '-d', 'sofa']); ready = true; break; } catch { await sleep(1000); }
      }
      if (!ready) throw Error('PostgreSQL 17 readiness timed out before agent/check execution');
      const version = run(['exec', database, 'postgres', '--version']);
      if (!/PostgreSQL\) 17\./.test(version)) throw Error('Environment requires PostgreSQL 17');
      runtime.env.push(`SOFA_TEST_DATABASE=Host=postgres;Port=5432;Database=sofa;Username=sofa;Password=${password}`);
    }
    if (restricted) {
      boundary = await startExecutor({ policy: executor, image: preflight.image, uid, name, network, harness: fileURLToPath(new URL('../', import.meta.url)), run, identity });
      runtime.env.push(...boundary.env);
      runtime.executor = boundary.receipt;
      runtime.executor.phase = agent ? 'agent' : 'validation';
      runtime.verifyExecutor = boundary.verify;
    }
    return runtime;
  } catch (error) {
    cleanup();
    // Docker diagnostics can include connection credentials; expose only fixed messages.
    if (error.executorReceipt || /^(Environment |PostgreSQL )/.test(error.message)) throw error;
    throw Error(`Environment ${preflight.profile} provisioning failed before execution; inspect host service availability`);
  }
}
