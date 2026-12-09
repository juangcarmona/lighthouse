import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { taskDigest } from '../packages/sdlc/src/digests.mjs';

const harness = process.env.LIGHTHOUSE_TEST_PACKED_SDLC ? pathToFileURL(join(process.env.LIGHTHOUSE_TEST_PACKED_SDLC, 'src/')) : new URL('../packages/sdlc/src/', import.meta.url);
const { retainedChangeContext, assertRetainedIntent, validateInstructionReview } = await import(new URL('change-continuity.mjs', harness));
const { validateStageEnvelope } = await import(new URL('host-contract.mjs', harness));
const { stageContext } = await import(new URL('unattended-runtime.mjs', harness));
const { committedSource } = await import(new URL('verification-integrity.mjs', harness));

const issue = { number: 104, title: 'Retain intent', body: 'Criteria, unresolved question and decision references stay here.', updated_at: '2026-11-18T00:00:00Z', ownerAnswers: [] };
const request = { repository: 'owner/project', issue: 104, stage: 'implement', runId: 'a'.repeat(64), sourceRevision: 'b'.repeat(40), taskDigest: taskDigest(issue, []), instructionReview: 1 };
const review = (status = 'current') => ({ schemaVersion: 1, status: 'reviewed', reason: 'Inspect the guidance affected by the delivered behavior.', sources: [{ path: 'AGENTS.md', owner: 'project maintainer', status, evidence: 'Compared the current command and owning source; both preserve the same required check.' }] });

test('context preserves provenance and original input pointers without inventing an approval', () => {
  const context = retainedChangeContext(request, issue);
  assert.equal(context.workItem.revision, issue.updated_at); assert.equal(context.workItem.taskDigest, request.taskDigest);
  assert.equal(context.sourceRevision, request.sourceRevision); assert.equal(context.decisionOwner, 'owner');
  assert.match(context.inputs.intentAndCriteria, /issue.body/); assert.match(context.inputs.questionsAndDecisions, /ownerAnswers/);
  assert.match(context.inputs.interpretation, /requires its authenticated source/);
  assert.deepEqual(stageContext(request, issue).continuity, context);
});

test('changed intent or a revised owner decision rejects continuation under the old grant', () => {
  assert.doesNotThrow(() => assertRetainedIntent(request, issue, []));
  assert.throws(() => assertRetainedIntent(request, { ...issue, body: 'A new criterion' }, []), /Decision owner: owner/);
  assert.throws(() => assertRetainedIntent(request, issue, [{ id: 1, body: 'New owner decision', updated_at: 'now' }]), /request refinement again/);
});

test('conflicting guidance blocks, a supported host difference passes and missing sources cannot be claimed', () => {
  assert.deepEqual(validateInstructionReview(review('host-specific'), new Map([['AGENTS.md', {}]])), []);
  for (const status of ['stale', 'conflict', 'missing']) assert.match(validateInstructionReview(review(status)).join('\n'), /responsible owner: project maintainer/);
  assert.match(validateInstructionReview(review(), new Map()).join('\n'), /absent from the candidate/);
  assert.deepEqual(validateInstructionReview({ schemaVersion: 1, status: 'not-applicable', reason: 'Verification-only correction returns the unchanged source tree.', sources: [] }), []);
  assert.ok(validateInstructionReview({ ...review(), sources: [{ ...review().sources[0], path: '../outside' }] }).length);
});

test('new implementation requests require the instruction assessment and preserve legacy request compatibility', () => {
  const envelope = stageContext(request, issue).contract.envelope;
  assert.match(validateStageEnvelope(envelope, request).join('\n'), /Instruction review/);
  envelope.result.output.instructionReview = review();
  assert.deepEqual(validateStageEnvelope(envelope, request), []);
  envelope.result.output.instructionReview = review('conflict');
  assert.ok(validateStageEnvelope(envelope, request).length);
  const { instructionReview, ...legacy } = request;
  delete envelope.result.output.instructionReview;
  assert.deepEqual(validateStageEnvelope(envelope, legacy), []);
});

test('both generated implementation contexts explain candidate paths and required installed-guide inspection', async t => {
  const root = await mkdtemp(join(tmpdir(), 'lighthouse-instruction-context-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'request.json'), JSON.stringify(request));
  await writeFile(join(root, 'issue.json'), JSON.stringify(issue));
  const generated = spawnSync(process.execPath, [fileURLToPath(new URL('host-contract.mjs', harness)), 'context', join(root, 'request.json'), join(root, 'issue.json')], { encoding: 'utf8' });
  assert.equal(generated.status, 0, generated.stderr);
  const direct = JSON.parse(generated.stdout), unattended = stageContext(request, issue);
  assert.deepEqual(direct.contract.instructionReview, unattended.contract.instructionReview);
  const contract = direct.contract.instructionReview;
  assert.match(contract.sources[0].path, /authenticated candidate inventory/);
  assert.match(contract.sources[0].path, /node_modules.*outside this inventory/);
  assert.match(contract.reason, /Inspect required installed guides, workflow prompts and skills/);
  assert.match(contract.reason, /pinned package version or revision.*source evidence/);
  assert.match(contract.sources[0].evidence, /exact inspected.*pinned package version or revision/);
});

test('an inspected ignored guide supports a tracked pointer but cannot become a candidate source', async t => {
  const root = await mkdtemp(join(tmpdir(), 'lighthouse-instruction-inventory-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const guide = 'node_modules/@juangcarmona/lighthouse-sdlc/README.md';
  await mkdir(join(root, 'node_modules/@juangcarmona/lighthouse-sdlc'), { recursive: true });
  await writeFile(join(root, '.gitignore'), 'node_modules/\n');
  await writeFile(join(root, 'AGENTS.md'), 'For delivery instructions read LIGHTHOUSE.md.\n');
  await writeFile(join(root, 'LIGHTHOUSE.md'), `Read ${guide} before delivery.\n`);
  await writeFile(join(root, 'package.json'), JSON.stringify({ private: true, devDependencies: { '@juangcarmona/lighthouse-sdlc': '0.30.1' } }));
  await writeFile(join(root, 'node_modules/@juangcarmona/lighthouse-sdlc/package.json'), JSON.stringify({ name: '@juangcarmona/lighthouse-sdlc', version: '0.30.1' }));
  await writeFile(join(root, guide), await readFile(new URL('../README.md', harness)));
  const git = args => execFileSync('git', ['-C', root, '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost', ...args], { encoding: 'utf8' });
  git(['init', '--template=', '--initial-branch=main', '-q']); git(['add', '.']); git(['commit', '-qm', 'Fixture instruction inventory']);
  const files = await committedSource(root, git(['rev-parse', 'HEAD']).trim());
  assert.equal(files.has(guide), false);
  assert.match(await readFile(join(root, guide), 'utf8'), /Required installed guides, workflow prompts and skills must still be inspected/);
  const documentation = await readFile(new URL('../change-continuity.md', harness), 'utf8');
  const example = JSON.parse(documentation.match(/```json\n([\s\S]*?)\n```/)[1]);
  const installed = JSON.parse(await readFile(join(root, 'node_modules/@juangcarmona/lighthouse-sdlc/package.json')));
  assert.ok(example.sources[0].evidence.includes(`${installed.name}@${installed.version}`));
  assert.ok(example.sources[0].evidence.includes(guide));
  assert.deepEqual(validateInstructionReview(example, files), []);
  const envelope = stageContext(request, issue).contract.envelope;
  envelope.result.output.instructionReview = example;
  assert.deepEqual(validateStageEnvelope(envelope, request), []);
  for (const path of [guide, '/harness/README.md', 'absent-guidance.md']) {
    const unsupported = { ...example, sources: [{ ...example.sources[0], path }] };
    assert.ok(validateInstructionReview(unsupported, files).length, path);
  }
  const unsupported = { ...example, sources: [{ ...example.sources[0], path: guide }] };
  assert.match(validateInstructionReview(unsupported, files).join('\n'), /Reviewed instruction source is absent from the candidate: node_modules/);
});
