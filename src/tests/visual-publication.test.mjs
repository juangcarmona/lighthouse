import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fixture, candidate, inputFiles, sdk } from './fixtures/visual-evidence.mjs';
const { publishVisualEvidence } = await sdk('visual-publication');
const publish = (f, options = {}) => publishVisualEvidence(f.api, f.request, f.envelope, f.directory, { candidateTree: candidate, ...options });

test('simulated producer-to-publisher preserves immutable history and idempotent publication', async t => {
  const f = await fixture(t); let authority = 0;
  const result = await publish(f, { beforeWrite: async () => { authority++; } });
  assert.match(result.url, /blob\/f{40}\/visual\/issue-18/); assert.equal(authority, 2);
  const writes = f.writes.length, history = structuredClone(f.state.entries);
  assert.equal((await publish(f)).url, result.url); assert.equal(f.writes.length, writes); assert.deepEqual(f.state.entries, history);
});

test('meaningful post-capture input changes, missing coverage and failed publication cannot pass', async t => {
  for (const path of ['src/app.css', 'src/main.js', 'assets/logo.svg', 'config.json', 'openspec/changes/issue-18-proposal/design.md']) {
    const f = await fixture(t); f.state.finalFiles = new Map(inputFiles()).set(path, { mode: '100644', content: Buffer.from('post-capture mutation') });
    await assert.rejects(publish(f), /stale/); assert.equal(f.writes.length, 0);
  }
  for (const mutate of [f => { f.envelope.result.output.visualEvidence.items.pop(); }, f => { f.request.visualEvidence.requirements.required[1].route = '/other/'; }, f => { f.state.protected = false; }, f => { f.state.available = false; }, f => { f.state.repository.id = 8; }]) {
    const f = await fixture(t); mutate(f); await assert.rejects(publish(f)); assert.equal(f.writes.length, 0);
  }
});

test('request, candidate, PNG and capture-proof tampering fail without changing historical evidence', async t => {
  for (const mutate of [r => { r.runId = 'spoof'; }, r => { r.candidateTree = 'c'.repeat(40); }, r => { delete r.items[1].capture; r.items[1].captured = true; }, r => { r.items[1].capture.inputSha256 = '0'.repeat(64); }, r => { r.items[1].capture.browser = 'agent-assertion'; }, r => { r.items[1].appearance = 'dark'; }]) {
    const f = await fixture(t), changed = structuredClone(f.retained); mutate(changed);
    await writeFile(join(f.directory, 'visual-evidence.json'), JSON.stringify(changed));
    await assert.rejects(publish(f)); assert.equal(f.writes.length, 0);
  }
  const f = await fixture(t); await publish(f);
  const history = structuredClone(f.state.entries), content = await readFile(join(f.directory, f.retained.items[1].path)); content[32]++;
  await writeFile(join(f.directory, f.retained.items[1].path), content);
  await assert.rejects(publish(f), /content changed/); assert.deepEqual(f.state.entries, history);
});

test('exact host metadata materialized after capture is inert; the rest of the planning tree remains an input', async t => {
  const { retainVisualEvidence } = await sdk('visual-evidence');
  const { blob } = await import('./fixtures/visual-evidence.mjs');
  const f = await fixture(t), path = 'openspec/changes/issue-18-proposal/.openspec.yaml', content = Buffer.from('schema: spec-driven\ncreated: 2026-12-06\n');
  await retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { ...f.options, inertMetadata: { path, blobs: [blob(content)] }, capture: async (files, item, server) => {
    const capture = await f.options.capture(files, item, server);
    if (item.kind === 'candidate') files.set(path, { mode: '100644', content });
    return capture;
  } });
  assert.ok((await publish(f)).commit);
});

test('historical agent-declared receipts remain readable without acquiring a capture-time claim', async t => {
  const { mkdir } = await import('node:fs/promises');
  const { retainVisualEvidence } = await sdk('visual-evidence');
  const { png } = await import('./fixtures/visual-evidence.mjs');
  const f = await fixture(t); f.request.visualEvidence = { schemaVersion: 1 };
  await mkdir(join(f.directory, 'visual'));
  for (const item of f.envelope.result.output.visualEvidence.items) await writeFile(join(f.directory, item.path), png(item.viewport));
  const retained = await retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { candidateTree: candidate });
  assert.equal(retained.items[1].producer, 'agent-declared capture'); assert.equal(retained.capturePolicy, undefined);
  assert.ok((await publish(f)).commit);
  const report = f.writes.find(write => write.path === 'git/blobs' && Buffer.from(write.body.content, 'base64').toString().startsWith('# Visual evidence'));
  assert.match(Buffer.from(report.body.content, 'base64').toString(), /without capture-time freshness/);
});
