import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fixture, plan, inputFiles, blob, tree, sdk } from './fixtures/visual-evidence.mjs';
const { loadVisualRequirements, validateVisualRequirements, validateVisualEvidence, visualInputIdentity, retainVisualEvidence, readVisualFile } = await sdk('visual-evidence');

test('requirements are admitted independently of submitted screenshots and all identities are required', async t => {
  const f = await fixture(t), value = f.envelope.result.output.visualEvidence;
  assert.deepEqual(validateVisualEvidence(value, f.request), []);
  for (const change of [item => { item.state = 'loading'; }, item => { item.appearance = 'dark'; }, item => { item.viewport.width++; }, item => { item.view = '/other'; }]) {
    const bad = structuredClone(value); change(bad.items[1]);
    assert.match(validateVisualEvidence(bad, f.request).join(), /matching before|required visual/);
  }
  assert.match(validateVisualEvidence({ ...value, items: value.items.slice(1) }, f.request).join(), /matching before|required visual/);
  assert.match(validateVisualEvidence(value, { ...f.request, visualEvidence: { schemaVersion: 2 } }).join(), /independent/);
  assert.match(validateVisualEvidence({ ...value, status: 'not-applicable', items: [] }, f.request).join(), /not-applicable/);
  assert.deepEqual(validateVisualEvidence({ ...value, status: 'unavailable', items: [] }, f.request), []);
  const spoof = structuredClone(value); spoof.items[1].baseline = 'new'; spoof.items[1].baselineReason = 'Forged new view';
  assert.match(validateVisualEvidence(spoof, f.request).join(), /baseline/);
});

test('admission reads only bounded configuration at the pinned revision', async () => {
  const expected = plan();
  const api = async (path, method, _body, optional) => {
    assert.equal(path, 'contents/.lighthouse/visual-evidence.json?ref=source'); assert.equal(method, 'GET'); assert.equal(optional, true);
    return { type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify({ schemaVersion: 1, issues: { 18: expected } })).toString('base64') };
  };
  assert.deepEqual(await loadVisualRequirements(api, 'source', 18), expected);
  assert.equal(await loadVisualRequirements(async () => null, 'source', 18), null);
  for (const mutate of [p => { p.required = []; }, p => { p.server.port = 80; }, p => { p.required[0].route = '//external/'; }, p => { p.required[0].assertions = []; }, p => { p.required[0].steps = [{ action: 'evaluate', selector: 'main' }]; }, p => { p.required.push(p.required[0]); }]) {
    const bad = plan(); mutate(bad); assert.throws(() => validateVisualRequirements(bad));
  }
});

test('source identity covers styles, scripts, assets, configuration and planning; only enumerated host metadata is inert', () => {
  const files = inputFiles(), original = visualInputIdentity(files);
  assert.equal(original, visualInputIdentity(tree(files)));
  for (const path of ['src/app.css', 'src/main.js', 'assets/logo.svg', 'package.json', 'openspec/changes/issue-18-proposal/design.md']) {
    const changed = new Map(files); changed.set(path, { mode: '100644', content: Buffer.from('changed') });
    assert.notEqual(visualInputIdentity(changed), original, path);
  }
  const path = 'openspec/changes/issue-18-proposal/.openspec.yaml', bytes = Buffer.from('schema: spec-driven\ncreated: 2026-12-06\n');
  const inert = { path, blobs: [blob(bytes)] }, changed = new Map(files);
  changed.set(path, { mode: '100644', content: bytes });
  assert.equal(visualInputIdentity(changed, inert), original);
  changed.set(path, { mode: '100644', content: Buffer.from('unreviewed rendering configuration') });
  assert.throws(() => visualInputIdentity(changed, inert), /unexpectedly/);
  assert.throws(() => visualInputIdentity(files, { path: 'src/app.css', blobs: inert.blobs }), /boundary/);
});

test('agent PNGs and booleans cannot replace a completed trusted capture', async t => {
  const f = await fixture(t);
  assert.equal(f.retained.items[1].producer, 'isolated host browser capture');
  assert.equal(f.retained.items[1].capture.inputSha256, visualInputIdentity(f.files));
  assert.deepEqual(await readVisualFile(f.directory, f.retained.items[1].path), await readFile(join(f.directory, f.retained.items[1].path)));
  await assert.rejects(retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { ...f.options, capture: undefined }), /unavailable/);
  for (const capture of [async () => ({ completed: true }), async () => { throw Error('browser failed'); }, async () => { f.files.get('src/app.css').content = Buffer.from('changed after capture'); return {}; }]) {
    await assert.rejects(retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { ...f.options, capture }));
  }
});

test('existing path, symlink and bounded PNG protections remain enforced', async t => {
  const f = await fixture(t), path = f.retained.items[0].path;
  await mkdir(join(f.directory, 'unsafe'));
  await symlink(join(f.directory, path), join(f.directory, 'unsafe', 'capture.png'));
  await assert.rejects(readVisualFile(f.directory, 'unsafe/capture.png'));
  await assert.rejects(readVisualFile(f.directory, '../capture.png'), /Unsafe/);
  const old = await readFile(join(f.directory, 'visual-evidence.json'));
  await assert.rejects(retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { ...f.options, capture: async () => { throw Error('browser failure'); } }), /browser failure/);
  assert.deepEqual(await readFile(join(f.directory, 'visual-evidence.json')), old, 'failure preserves the historical receipt');
  await writeFile(join(f.directory, 'too-large.png'), Buffer.alloc(34));
  await assert.rejects(readVisualFile(f.directory, 'too-large.png', 33), /bounds/);
});

test('Docker simulation keeps product source away from the trusted browser and removes every owned resource', async t => {
  const { captureVisualProduct } = await sdk('visual-render');
  const f = await fixture(t), calls = [], config = { resourceOwner: { prefix: 'lighthouse-test' }, uid: 20003, image: 'pinned-image' };
  const run = args => { calls.push(args); return Buffer.from(JSON.stringify({ browser: 'Chrome/156.0.0.0', url: 'http://product:4173/items/', png: Buffer.alloc(33).toString('base64') })); };
  await captureVisualProduct(f.files, plan().required[1], plan().server, { config, directory: f.directory, deadline: Date.now() + 30000, run });
  assert.ok(calls.some(args => args[0] === 'network' && args.includes('--internal')));
  const server = calls.find(args => args.includes('--detach')), browser = calls.find(args => args.includes('capture-browser'));
  assert.ok(server.includes('--read-only')); assert.ok(server.some(arg => arg.endsWith('dst=/workspace,readonly')));
  assert.ok(!browser.some(arg => arg.includes('dst=/workspace'))); assert.ok(browser.some(arg => arg.endsWith('dst=/harness,readonly')));
  assert.ok(!calls.flat().some(arg => /authVolume|docker.sock|--publish|--privileged/.test(arg)));
  assert.equal(calls.filter(args => args[0] === 'rm').length, 2);
  assert.equal(calls.at(-1)[1], 'rm');
  const failureCalls = [];
  await assert.rejects(captureVisualProduct(f.files, plan().required[1], plan().server, { config, directory: f.directory, deadline: Date.now() + 30000, run: args => {
    failureCalls.push(args); if (args.includes('capture-browser')) throw Error('original browser failure'); if (args[0] === 'rm') throw Error('cleanup denied'); return Buffer.from('');
  } }), /original browser failure; Visual resource cleanup failed/);
  assert.equal(failureCalls.filter(args => args[0] === 'rm').length, 2);
  assert.ok(failureCalls.some(args => args[0] === 'network' && args[1] === 'rm'));
});
