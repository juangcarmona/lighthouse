import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, open, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { executionLimits, resourceArgs, executionReceipt, executionFailure } from '../packages/sdlc/src/execution-resources.mjs';

const script = fileURLToPath(new URL('../packages/sdlc/src/managed-command.mjs', import.meta.url));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(read) {
  for (let i = 0; i < 100; i++) { try { const value = await read(); if (value) return value; } catch {} await wait(20); }
  throw Error('Command did not reach the expected state');
}

test('caller redirection to the managed live log retains output once and completes the real command', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-same-log-'));
  try {
    const handle = await open(join(directory, 'install.log'), 'w');
    let result;
    try {
      result = spawnSync(process.execPath, [script, 'run', directory, 'install', '--', process.execPath, '-e', 'console.log("stdout retained");console.error("stderr retained");process.exitCode=7'], { env: { ...process.env, LIGHTHOUSE_COMMAND_PROGRESS_ROOT: directory }, stdio: ['ignore', handle.fd, handle.fd], timeout: 2000, killSignal: 'SIGKILL' });
    } finally { await handle.close(); }
    assert.equal(result.status, 7, result.error?.message);
    const receipt = JSON.parse(await readFile(join(directory, 'install.json')));
    assert.equal(receipt.state, 'completed'); assert.equal(receipt.exitCode, 7);
    assert.equal(await readFile(join(directory, 'install.log'), 'utf8'), 'stdout retained\nstderr retained\n');
    await assert.rejects(access(join(directory, '.active')), { code: 'ENOENT' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('log setup failure preserves another file, settles its receipt and releases the slot for a new attempt', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-existing-log-'));
  try {
    await writeFile(join(directory, 'install.log'), 'Retain this original output.\n');
    const env = { ...process.env, LIGHTHOUSE_COMMAND_PROGRESS_ROOT: directory };
    const result = spawnSync(process.execPath, [script, 'run', directory, 'install', '--', process.execPath, '-e', 'console.log("command executed")'], { env, encoding: 'utf8' });
    assert.equal(result.status, 125); assert.match(result.stderr, /setup failed \(EEXIST\)/);
    assert.ok(!result.stdout.includes('command executed'));
    const receipt = JSON.parse(await readFile(join(directory, 'install.json')));
    assert.equal(receipt.state, 'completed'); assert.equal(receipt.exitCode, 125);
    assert.deepEqual(receipt.failure, { phase: 'setup', code: 'EEXIST' });
    assert.equal(await readFile(join(directory, 'install.log'), 'utf8'), 'Retain this original output.\n');
    await assert.rejects(access(join(directory, '.active')), { code: 'ENOENT' });
    const next = spawnSync(process.execPath, [script, 'run', directory, 'install-retry', '--', process.execPath, '-e', 'console.log("retry executed")'], { env, encoding: 'utf8' });
    assert.equal(next.status, 0, next.stderr); assert.match(next.stdout, /retry executed/);
    assert.equal(JSON.parse(await readFile(join(directory, 'install-retry.json'))).state, 'completed');
    assert.equal(JSON.parse(await readFile(join(directory, 'install.json'))).exitCode, 125);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('workspace commands exclude overlap, retain exit status and stop their children', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-command-'));
  const child = spawn(process.execPath, [script, 'run', directory, 'first', '--', process.execPath, '-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const completed = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  try {
    await until(async () => JSON.parse(await readFile(join(directory, 'first.json'))).state === 'running');
    const overlap = spawnSync(process.execPath, [script, 'run', directory, 'second', '--', process.execPath, '-e', 'process.exit(0)'], { encoding: 'utf8' });
    assert.notEqual(overlap.status, 0);
    assert.match(overlap.stderr, /Another command owns/);
    assert.equal(spawnSync(process.execPath, [script, 'stop', directory]).status, 0);
    assert.notEqual((await completed).code, 0);
    const receipt = JSON.parse(await readFile(join(directory, 'first.json')));
    assert.equal(receipt.state, 'cancelled');
    assert.equal(receipt.signal, 'SIGTERM');
    const next = spawnSync(process.execPath, [script, 'run', directory, 'second', '--', process.execPath, '-e', 'process.exit(7)'], { encoding: 'utf8' });
    assert.equal(next.status, 7, next.stderr);
    assert.equal(JSON.parse(await readFile(join(directory, 'second.json'))).exitCode, 7);
    const duplicate = spawnSync(process.execPath, [script, 'run', directory, 'second', '--', process.execPath, '-e', 'process.exit(0)'], { encoding: 'utf8' });
    assert.notEqual(duplicate.status, 0);
    assert.match(duplicate.stderr, /already has a receipt/);
    assert.equal(JSON.parse(await readFile(join(directory, 'second.json'))).exitCode, 7);
  } finally { child.kill('SIGTERM'); await completed; await rm(directory, { recursive: true, force: true }); }
});

test('operator limits remain bounded and shared by both container phases', () => {
  assert.deepEqual(resourceArgs(executionLimits({})), ['--cpus', '2', '--memory', '4g', '--memory-swap', '4g', '--pids-limit', '1024']);
  assert.deepEqual(resourceArgs(executionLimits({}, false)), ['--cpus', '2', '--memory', '2g', '--memory-swap', '2g', '--pids-limit', '128']);
  assert.equal(executionLimits({}, false).pids, 128);
  assert.equal(executionLimits({ resources: { implementationPids: 512, planningPids: 256 } }).pids, 512);
  for (const resources of [null, [], { other: 512 }, { implementationPids: 0 }, { implementationPids: 4097 }, { implementationPids: '512' }, { planningPids: 128.5 }]) {
    assert.throws(() => executionLimits({ resources }), /Invalid operator resources/);
  }
});

test('failure receipts distinguish rejected tasks, OOM, abort, timeout and cancellation without inventing missing evidence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-receipt-')), path = join(directory, 'receipt.json');
  try {
    for (const [observed, code, reason, status] of [
      [{ resources: { pidsDenied: 3, pidsLimit: 128, pidsPeak: 128 } }, 134, null, 'process-limit'],
      [{ resources: { oomKills: 1 } }, 137, null, 'out-of-memory'],
      [{ signal: 'SIGABRT' }, 134, null, 'aborted'],
      [{}, 137, 'timeout', 'timeout'],
      [{}, 137, 'cancelled', 'cancelled'],
      [{ state: 'cancelled' }, 0, null, 'cancelled'],
      [{}, 7, null, 'failed'],
      [{}, 0, null, 'passed'],
    ]) {
      await writeFile(path, JSON.stringify(observed));
      const receipt = await executionReceipt(path, { code, signal: null }, reason);
      assert.equal(receipt.status, status);
      assert.ok(!executionFailure(receipt).includes('failed or cancelled'));
    }
    await writeFile(path, JSON.stringify({ resourceSamplesDropped: 4 }));
    assert.equal((await executionReceipt(path, { code: 0, signal: null })).resourceSamplesDropped, 4);
    await rm(path);
    const absent = await executionReceipt(path, { code: 134, signal: null });
    assert.equal(absent.status, 'aborted');
    assert.equal(absent.resources.pidsDenied, null);
    await writeFile(path, 'null');
    assert.equal((await executionReceipt(path, { code: 7, signal: null })).status, 'failed');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('completed commands terminate their background descendants before releasing the slot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-descendants-'));
  try {
    const pidFile = join(directory, 'child.pid');
    const code = `const fs=require('node:fs'); const child=require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'}); fs.writeFileSync(${JSON.stringify(pidFile)},String(child.pid)); child.unref();`;
    const run = spawnSync(process.execPath, [script, 'run', directory, 'background', '--', process.execPath, '-e', code], { encoding: 'utf8', timeout: 5000 });
    assert.equal(run.status, 0, run.stderr);
    const pid = Number(await readFile(pidFile, 'utf8'));
    await until(async () => {
      try { return (await readFile(`/proc/${pid}/stat`, 'utf8')).split(') ')[1].startsWith('Z '); }
      catch (error) { if (error.code === 'ENOENT') return true; throw error; }
    });
    assert.equal(JSON.parse(await readFile(join(directory, 'background.json'))).state, 'completed');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
