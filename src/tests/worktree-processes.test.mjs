import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectWorktreeProcesses } from '../packages/sdlc/src/worktree-processes.mjs';

test('process inspection finds an open worktree file and fails closed on missing inventory', () => {
  const proc = mkdtempSync(join(tmpdir(), 'worktree-proc-'));
  try {
    mkdirSync(join(proc, 'self', 'ns'), { recursive: true });
    mkdirSync(join(proc, '123', 'ns'), { recursive: true });
    mkdirSync(join(proc, '123', 'fd'));
    writeFileSync(join(proc, 'namespace'), '');
    symlinkSync(join(proc, 'namespace'), join(proc, 'self', 'ns', 'mnt'));
    symlinkSync(join(proc, 'namespace'), join(proc, '123', 'ns', 'mnt'));
    symlinkSync('/task/work/file', join(proc, '123', 'fd', '4'));
    writeFileSync(join(proc, '123', 'maps'), '');
    assert.deepEqual(inspectWorktreeProcesses('/task/work', proc), { status: 'active', processes: [123] });
    rmSync(join(proc, '123', 'fd', '4'));
    assert.equal(inspectWorktreeProcesses('/task/work', proc).status, 'unconfirmed');
    rmSync(join(proc, 'self', 'ns', 'mnt'));
    assert.equal(inspectWorktreeProcesses('/task/work', proc).status, 'unknown');
  } finally { rmSync(proc, { recursive: true, force: true }); }
});
