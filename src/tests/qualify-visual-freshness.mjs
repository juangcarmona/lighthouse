import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repository = 'juangcarmona/lighthouse', repositoryId = 1427668548;
const workflow = '.github/workflows/lighthouse-visual-freshness-qualification.yml';
const version = '0.31.0', release = '98296632d642fe7587b7d9f61abc1f8090d8ff07';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function assertAuthority(api, env, candidateTree) {
  assert.equal(env.GITHUB_REPOSITORY, repository);
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.match(env.GITHUB_RUN_ID, /^[1-9][0-9]*$/);
  assert.match(env.GITHUB_RUN_ATTEMPT, /^[1-9][0-9]*$/);
  assert.match(env.GITHUB_SHA, /^[a-f0-9]{40}$/);
  assert.match(candidateTree, /^[a-f0-9]{40}$/);
  const repo = await api(''), run = await api(`actions/runs/${env.GITHUB_RUN_ID}/attempts/${env.GITHUB_RUN_ATTEMPT}`);
  assert.equal(repo.id, repositoryId); assert.equal(repo.full_name, repository);
  assert.equal(env.GITHUB_REF, `refs/heads/${repo.default_branch}`);
  assert.equal(run.repository.id, repositoryId); assert.equal(run.repository.full_name, repository);
  assert.equal(run.actor.id, repo.owner.id); assert.equal(run.triggering_actor.id, repo.owner.id);
  assert.equal(run.path, workflow); assert.equal(run.event, 'workflow_dispatch');
  assert.equal(run.status, 'in_progress'); assert.equal(run.head_sha, env.GITHUB_SHA);
  assert.equal(String(run.id), env.GITHUB_RUN_ID); assert.equal(String(run.run_attempt), env.GITHUB_RUN_ATTEMPT);
  assert.equal((await api(`commits/${repo.default_branch}`)).sha, env.GITHUB_SHA);
  assert.equal((await api(`git/commits/${env.GITHUB_SHA}`)).tree.sha, candidateTree);
}

export function capturePlan() {
  const required = [];
  for (const [appearance, viewport] of [['light', { width: 1440, height: 1000 }], ['dark', { width: 390, height: 844 }]]) {
    for (const kind of ['before', 'candidate']) required.push({
      id: `${kind}-${appearance}`, kind, view: '/gallery/', state: 'review dialog open with title focused',
      route: '/gallery/', appearance, themeSelector: 'html', viewport,
      steps: [{ action: 'select', selector: '#theme', value: appearance }, { action: 'click', selector: '#new-item' }],
      assertions: [{ selector: 'html', attribute: 'data-lh-theme', value: appearance }, { selector: '#item-dialog[open]' }, { selector: '#item-title:focus' }],
    });
  }
  return { server: { command: ['node', 'src/gallery/serve.mjs', '--host', '0.0.0.0', '--port', '4173'], port: 4173 }, required };
}

function assessment(plan, sourceRevision) {
  return { schemaVersion: 1, status: 'provided', reason: 'Fresh qualification of the current gallery through the published SDK; no delivery or visual acceptance is asserted.',
    items: plan.required.map(({ id, kind, view, state, appearance, viewport }) => ({ id, kind, view, state, appearance, viewport,
      ...(kind === 'before' ? { revision: sourceRevision } : { baseline: 'existing' }) })) };
}

export async function sourceFiles() {
  assert.equal(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }), '');
  const entries = execFileSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 }).split('\0').filter(Boolean);
  assert.ok(entries.length > 0 && entries.length <= 10000);
  const files = new Map(); let bytes = 0;
  for (const entry of entries) {
    const [metadata, path] = entry.split('\t'), [mode, expected, stage] = metadata.split(' ');
    assert.ok(['100644', '100755'].includes(mode)); assert.equal(stage, '0');
    assert.ok((await lstat(path)).isFile());
    const content = await readFile(path); bytes += content.length;
    assert.ok(bytes <= 64 * 1024 * 1024);
    assert.equal(createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex'), expected);
    files.set(path, { mode, content });
  }
  return files;
}

export async function runCaptureChecks({ sdk, root, request, envelope, candidateTree, files, image, uid }) {
  const { captureVisualProduct } = await sdk('visual-render');
  const { retainVisualEvidence, visualInputIdentity } = await sdk('visual-evidence');
  const { createExecutionOwner, runOwnedDocker } = await sdk('execution-cleanup');
  await mkdir(join(root, 'capture-work'), { recursive: true });
  const resourceOwner = createExecutionOwner(join(root, 'ownership'), request);
  const config = { image, uid, resourceOwner };
  const run = (args, options) => runOwnedDocker(config, args[0] === 'run' ? ['run', '--memory-swap', '1g', ...args.slice(1)] : args, options);
  const deadline = Date.now() + 6 * 60000;
  const capture = (inputs, item, server) => captureVisualProduct(inputs, item, server, { config, directory: join(root, 'capture-work'), deadline, run });
  let cleanup;
  try {
    await retainVisualEvidence(request, envelope, root, root, { candidateTree, sourceFiles: files, candidateFiles: files, capture });
    const item = request.visualEvidence.requirements.required.find(item => item.kind === 'candidate' && item.appearance === 'light');
    await assert.rejects(capture(files, { ...item, id: 'mismatched-theme', appearance: 'dark' }, capturePlan().server), /appearance|state/);
    await assert.rejects(capture(files, { ...item, id: 'missing-state', assertions: [{ selector: '#absent-required-state' }] }, capturePlan().server), /state/);
    const mutated = new Map(files), mutation = { ...item, id: 'post-capture-mutation' };
    const mutationRequest = { ...request, visualEvidence: { required: true, schemaVersion: 2, requirements: { server: capturePlan().server, required: [mutation] } } };
    const mutationEnvelope = { result: { output: { visualEvidence: { ...assessment(mutationRequest.visualEvidence.requirements, request.sourceRevision), items: [{ ...envelope.result.output.visualEvidence.items.find(item => item.id === 'candidate-light'), id: mutation.id, baseline: 'new', baselineReason: 'Isolated adversarial coverage with a deliberately changed rendering input.' }] } } } };
    const refusalRoot = join(root, 'mutation-refusal');
    await assert.rejects(retainVisualEvidence(mutationRequest, mutationEnvelope, refusalRoot, refusalRoot, { candidateTree, sourceFiles: files, candidateFiles: mutated,
      capture: async (...args) => { const result = await capture(...args); const original = mutated.get('src/gallery/gallery.css');
        assert.ok(original); mutated.set('src/gallery/gallery.css', { ...original, content: Buffer.concat([original.content, Buffer.from('\nbody { background-color: rgb(1,2,3) !important; }\n')]) }); return result; } }), /Rendering inputs changed after visual capture/);
    await writeFile(join(root, 'negative-checks.json'), JSON.stringify({ styleMutation: { path: 'src/gallery/gallery.css', before: visualInputIdentity(files), after: visualInputIdentity(mutated) }, modelInvoked: false }, null, 2));
  } finally {
    cleanup = resourceOwner.cleanup();
    await writeFile(join(root, 'cleanup.json'), JSON.stringify(cleanup, null, 2));
  }
  assert.equal(cleanup.status, 'clean'); assert.deepEqual(cleanup.remaining, []);
  return cleanup;
}

export async function recoverCapture({ sdk, root, request }) {
  const directory = join(root, 'ownership');
  for (const name of await readdir(directory)) {
    assert.match(name, /^[a-f0-9]{64}\.json$/);
    const path = join(directory, name), stat = await lstat(path);
    assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 1024 * 1024);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).identity, request);
  }
  const { recoverExecutionOwners } = await sdk('execution-cleanup');
  const receipts = recoverExecutionOwners(directory);
  await writeFile(join(root, 'cleanup-recovery.json'), JSON.stringify({ receipts }, null, 2));
}

async function main(mode, env) {
  assert.ok(['capture', 'publish', 'cleanup'].includes(mode));
  const root = resolve(env.RUNNER_TEMP, 'lighthouse-visual-freshness-qualification');
  const sdkRoot = resolve(env.LIGHTHOUSE_TEST_PACKED_SDLC), sdk = name => import(pathToFileURL(join(sdkRoot, 'src', name + '.mjs')));
  const metadata = JSON.parse(await readFile(join(sdkRoot, 'package.json'), 'utf8'));
  const published = JSON.parse(await readFile(join(root, 'published-metadata.json'), 'utf8'));
  const lock = JSON.parse(await readFile(join(sdkRoot, '../../..', 'package-lock.json'), 'utf8'));
  assert.equal(metadata.name, '@juangcarmona/lighthouse-sdlc'); assert.equal(metadata.version, version);
  assert.equal(published.version, version); assert.equal(published.gitHead, release);
  assert.equal(lock.packages['node_modules/@juangcarmona/lighthouse-sdlc'].integrity, published['dist.integrity'] ?? published.dist?.integrity);
  const candidateTree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
  const request = { repository, repositoryId, issue: 781, runId: hash(`${repository}:visual-qualification:${env.GITHUB_RUN_ID}:${env.GITHUB_RUN_ATTEMPT}`),
    workflowRunId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT), stage: 'implement', sourceRevision: env.GITHUB_SHA,
    baseRevision: env.GITHUB_SHA, visualEvidence: { required: true, schemaVersion: 2, requirements: capturePlan() } };
  const envelope = { result: { output: { visualEvidence: assessment(request.visualEvidence.requirements, request.sourceRevision) } } };
  if (mode === 'cleanup') { await recoverCapture({ sdk, root, request }); return; }
  const { createIssueApi } = await sdk('github-rest');
  const api = createIssueApi(repository, env);
  const authority = () => assertAuthority(api, env, candidateTree);
  await authority();
  if (mode === 'publish') {
    const { publishVisualEvidence } = await sdk('visual-publication');
    assert.deepEqual(JSON.parse(await readFile(join(root, 'request.json'), 'utf8')), request);
    assert.deepEqual(JSON.parse(await readFile(join(root, 'envelope.json'), 'utf8')), envelope);
    const qualification = JSON.parse(await readFile(join(root, 'qualification.json'), 'utf8'));
    assert.equal(qualification.candidateTree, candidateTree); assert.equal(qualification.sourceRevision, env.GITHUB_SHA);
    assert.deepEqual(qualification.negativeChecks, { themeMismatchRejected: true, missingStateRejected: true, postCaptureStyleMutationRejected: true });
    assert.equal(qualification.cleanup.status, 'clean'); assert.deepEqual(qualification.cleanup.remaining, []);
    const publication = await publishVisualEvidence(api, request, envelope, root, { candidateTree, beforeWrite: authority });
    assert.ok(publication?.commit);
    await writeFile(join(root, 'publication.json'), JSON.stringify(publication, null, 2));
    console.log(JSON.stringify({ publication: publication.url, modelInvoked: false, nativeWorkerQualified: false }));
    return;
  }
  const { visualInputIdentity, validateVisualRequirements } = await sdk('visual-evidence');
  const files = await sourceFiles(), tree = await api(`git/trees/${candidateTree}?recursive=1`);
  assert.equal(tree.truncated, false); assert.ok(tree.tree.length <= 10000);
  assert.equal(visualInputIdentity(files), visualInputIdentity(tree.tree));
  validateVisualRequirements(request.visualEvidence.requirements);
  const engine = JSON.parse(await readFile(env.LIGHTHOUSE_ENGINE_CONFIG, 'utf8'));
  const image = engine.implementationImage ?? engine.image;
  assert.match(image, /^sha256:[a-f0-9]{64}$/); assert.ok(Number.isSafeInteger(engine.uid) && engine.uid > 0);
  const inspected = JSON.parse(execFileSync('docker', ['image', 'inspect', image], { encoding: 'utf8', maxBuffer: 1024 * 1024 }))[0];
  assert.equal(inspected.Id, image);
  execFileSync('chmod', ['-R', 'a+rX', sdkRoot]);
  const cleanup = await runCaptureChecks({ sdk, root, request, envelope, candidateTree, files, image, uid: engine.uid });
  await authority();
  await writeFile(join(root, 'request.json'), JSON.stringify(request));
  await writeFile(join(root, 'envelope.json'), JSON.stringify(envelope));
  const qualification = { schemaVersion: 1, kind: 'Native Actions qualification of the published isolated capture and publication pipeline',
    repository, repositoryId, sourceRevision: env.GITHUB_SHA, candidateTree, workflowRunId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT),
    packageVersion: version, packageRelease: release, packageIntegrity: published['dist.integrity'] ?? published.dist?.integrity, image,
    sourceFiles: files.size, renderingInputSha256: visualInputIdentity(files), captures: capturePlan().required.length,
    negativeChecks: { themeMismatchRejected: true, missingStateRejected: true, postCaptureStyleMutationRejected: true }, cleanup,
    modelInvoked: false, nativeWorkerQualified: false, deliveryAcceptanceProduced: false, historicalEpicReconciled: false };
  await writeFile(join(root, 'qualification.json'), JSON.stringify(qualification, null, 2));
  console.log(JSON.stringify(qualification));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv[2], process.env).catch(error => { console.error(error.message); process.exitCode = 1; });
