import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { seedProductModel } from './fixtures/product-model.mjs';

const harness = process.env.LIGHTHOUSE_TEST_PACKED_SDLC ? pathToFileURL(join(process.env.LIGHTHOUSE_TEST_PACKED_SDLC, 'src/')) : new URL('../packages/sdlc/src/', import.meta.url);
const { sourceFiles } = await import(new URL('implementation.mjs', harness));
const { sourceDigest, verificationPreflight, verificationIntegrity } = await import(new URL('verification-integrity.mjs', harness));
const { prepareImplementationPrerequisites } = await import(new URL('opencode-execute.mjs', harness));
const { loadProductCore } = await import(new URL('product-change.mjs', harness));

const policy = () => ({ scope: 'Repair the declared implementation', paths: ['src/', 'tests/'], checks: [['node', '--test']], reviewRequired: false, verification: { paths: ['src/check.mjs', 'tests/'], corrections: {} } });
const file = content => ({ mode: '100644', content: Buffer.from(content) });

test('preflight permits only scoped explicit creations and leaves candidate integrity mandatory', () => {
  const baseline = new Map(), admitted = policy();
  assert.throws(() => verificationPreflight(baseline, admitted, 766), /absent before model execution: src\/check.mjs.*correction reason and write scope/);
  admitted.verification.corrections['src/check.mjs'] = 'Create the required checker as part of this implementation.';
  assert.equal(verificationPreflight(baseline, admitted, 766).status, 'passed');
  assert.throws(() => verificationIntegrity(baseline, baseline, admitted, 766), /Required verification input is absent/);
  const created = new Map([['src/check.mjs', file('required check')]]);
  const checked = verificationIntegrity(baseline, created, admitted, 766);
  assert.equal(checked.policyDigest, verificationPreflight(baseline, admitted, 766).policyDigest);
  assert.equal(checked.corrections.length, 1);
  const unscoped = { ...admitted, paths: ['tests/'] };
  assert.throws(() => verificationPreflight(baseline, unscoped, 766), /absent before model execution/);
  assert.equal(verificationPreflight(created, unscoped, 766).status, 'passed');
  assert.throws(() => verificationIntegrity(created, new Map([['src/check.mjs', file('weakened')]]), policy(), 766), /without an admitted correction reason/);
  assert.equal(verificationPreflight(created, { ...admitted, verification: undefined }, 766).status, 'unconfigured');
});

for (const mode of ['current', 'legacy', 'missing-version', 'conflicting-version', 'missing-config', 'invalid-model', 'provider-unavailable', 'historical', 'cancelled']) {
  test(`implementation prerequisite inspection uses the pinned provider: ${mode}`, async t => {
    const root = await mkdtemp(join(tmpdir(), 'lighthouse-preflight-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const source = join(root, 'source'), runDir = join(root, 'run');
    await mkdir(source); await mkdir(runDir);
    if (mode !== 'historical') {
      await writeFile(join(source, 'lighthouse.json'), '{}');
      await seedProductModel(source, mode === 'legacy' ? 'v1alpha1' : 'v1alpha2');
    }
    if (mode === 'missing-config') await rm(join(source, '.product/config.yaml'));
    if (mode === 'missing-version') await writeFile(join(source, '.product/config.yaml'), 'product-root: docs/product\n');
    if (mode === 'conflicting-version') await writeFile(join(source, '.product/config.yaml'), 'version: v1alpha2\nversion: v1alpha1\n');
    if (mode === 'invalid-model') await writeFile(join(source, 'docs/product/model/actors/act-reader.md'), '---\nid: invalid\n---\n');
    const baseline = await sourceFiles(source);
    const request = { sourceRevision: 'b'.repeat(40), issue: 766, implementation: { policy: { ...policy(), verification: undefined } } };
    const core = await loadProductCore(), controller = new AbortController();
    let installations = 0;
    const install = async () => { installations++; throw Error('Registry unavailable'); };
    if (mode === 'cancelled') controller.abort();
    const options = { core, signal: controller.signal, install };
    if (mode === 'provider-unavailable') delete options.core;
    const inspect = () => prepareImplementationPrerequisites(source, baseline, runDir, request, options);
    if (['current', 'historical'].includes(mode)) {
      const receipt = await inspect();
      assert.equal(receipt.sourceRevision, request.sourceRevision);
      assert.equal(receipt.sourceDigest, sourceDigest(baseline));
      assert.equal(receipt.verification.status, 'unconfigured');
      assert.deepEqual(receipt.product, mode === 'historical' ? { status: 'unconfigured' } : { status: 'passed', provider: '@prodshape/core', version: '0.25.0', serializationVersion: 'v1alpha2' });
    } else {
      const expected = mode === 'cancelled' ? { name: 'AbortError' } : mode === 'provider-unavailable' ? /ProductShape provider setup failed: Registry unavailable/ : mode === 'missing-config' ? /Explicit .product\/config.yaml is required/ : mode === 'invalid-model' ? /blocking diagnostic.*before model execution.*prodshape/ : /required PDaC v1alpha2.*migration guide/;
      await assert.rejects(inspect, expected);
    }
    assert.equal(installations, mode === 'provider-unavailable' ? 1 : 0);
    assert.equal(sourceDigest(await sourceFiles(source)), sourceDigest(baseline));
    await assert.rejects(readFile(join(runDir, 'envelope.json')), { code: 'ENOENT' });
  });
}
