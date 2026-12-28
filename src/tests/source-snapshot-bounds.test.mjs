import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { snapshotSource } from '../packages/sdlc/src/opencode-execute.mjs';

test('snapshot admits 5001 files while retaining file and byte limits', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lh-large-source-'));
  const out = await mkdtemp(join(tmpdir(), 'lh-large-snapshot-'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args]);
  try {
    git('init', '-q');
    for (let i = 0; i < 5001; i++) await writeFile(join(root, `file-${i}.txt`), 'fixture');
    git('add', '.');
    await snapshotSource(root, out);
    assert.equal(await readFile(join(out, 'file-5000.txt'), 'utf8'), 'fixture');
    await rm(out, { recursive: true, force: true }); await mkdir(out);
    for (let i = 5001; i <= 10000; i++) await writeFile(join(root, `file-${i}.txt`), 'fixture');
    git('add', '.');
    await assert.rejects(snapshotSource(root, out), /Source snapshot exceeds file bound/);
    git('rm', '-q', '--cached', ...Array.from({ length: 5000 }, (_, i) => `file-${i + 5001}.txt`));
    await writeFile(join(root, 'large.bin'), Buffer.alloc(32 * 1024 * 1024));
    git('add', 'large.bin');
    await assert.rejects(snapshotSource(root, out), /Source snapshot exceeds byte bound/);
  } finally { await rm(root, { recursive: true, force: true }); await rm(out, { recursive: true, force: true }); }
});
