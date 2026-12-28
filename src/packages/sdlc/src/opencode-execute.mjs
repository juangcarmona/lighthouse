// gh-aw engine adapter: one foreground container and optional host-owned test services.
import { readFile, writeFile, appendFile, mkdir, mkdtemp, readdir, copyFile, chmod, rm, lstat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { closeSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { reviewOutputProtocol, reviewTemplate, reviewEnvelope } from './independent-review.mjs';
import { retainVisualEvidence } from './visual-evidence.mjs';
import { renderVisualProposal, captureVisualProduct } from './visual-render.mjs';
import { createRequire } from 'node:module';
import { synchronizedSource, synchronizationDigest } from './source-sync.mjs';
import { MAX_SOURCE_FILES, sourceFiles, collectChanges, isVerificationOnlyCorrection, materializeCandidate, validateChanges, changesDigest, withinScope } from './implementation.mjs';
import { validateInstructionReview } from './change-continuity.mjs';
import { candidateOrigin, prepareImplementationWorkspace, copyEvidence, runImplementationChecks, restoreWorkspaceOwnership, scratchArgs } from './implementation-runtime.mjs';
import { validateStageEnvelope } from './host-contract.mjs';
import { formatOpenCodeEvent, progressText, boundedEventLines } from './opencode-progress.mjs';
import { selectEnvironment, startEnvironment, environmentArgs, environmentReceipt, redactEnvironmentLog } from './execution-environment.mjs';
import { selectExecutor } from './executor-profile.mjs';
import { resolveModelProfile, modelExecutionReceipt } from './model-profiles.mjs';
import { executionLimits, executionBudget, resourceArgs, imageCommand, executionReceipt, executionFailure, executionTokenLimit, tokenMeter } from './execution-resources.mjs';
import { commandProgress } from './command-progress.mjs';
import { codegraphSelection, startCodegraph, stopCodegraph } from './codegraph-runtime.mjs';
import { createExecutionOwner, recoverExecutionOwners, recoverExecutionWorkspaces, ownedDockerArgs, runOwnedDocker } from './execution-cleanup.mjs';
import { harnessIdentity } from './harness-identity.mjs';
import { verificationIntegrity, verificationPreflight, sourceDigest } from './verification-integrity.mjs';
import { implementationPlanMetadata, prepareImplementationPlanMetadata } from './implementation-plan.mjs';
import { acquireEngineSlot, engineSlotWaitSeconds } from './engine-slot.mjs';
export { acquireEngineSlot } from './engine-slot.mjs';
import { prepareProductEvidence, productEvidenceScopeText, productModelDigest, productModelDirectory, loadProductCore } from './product-change.mjs';
import { createTelemetry, telemetryContext, readTelemetry } from './telemetry.mjs';
import { observeCli, collectNativeFile, usageSummary, tokenUsageSummary } from './telemetry-opencode.mjs';
import { configureProductCompositionWorker } from './product-composition-runtime.mjs';
import { engineResultByteLimit } from './engine-result-limits.mjs';
import { productWorkingContext } from './product-context.mjs';
import { parseCompositionJson } from './product-composition.mjs';

export async function prepareProductWorkingContext(contextPath, auditPath, capability) {
  const raw = await readFile(contextPath, 'utf8');
  if (Buffer.byteLength(raw) > 4 * 1024 * 1024) throw Error('Product audit context exceeds bounds');
  const original = parseCompositionJson(raw), auditSha256 = createHash('sha256').update(raw).digest('hex');
  const working = productWorkingContext(original, auditSha256, capability);
  const serialized = JSON.stringify(working);
  if (Buffer.byteLength(serialized) > 256 * 1024) throw Error('Product working context exceeds bounds');
  await writeFile(auditPath, raw, { flag: 'wx', mode: 0o444 });
  await writeFile(contextPath, serialized);
  // The adapter still adds its execution budget before its existing final chmod.
  return { auditSha256, originalBytes: Buffer.byteLength(raw), workingBytes: Buffer.byteLength(serialized), retained: working.productChange.currentDocuments?.measured ?? null };
}

export function completionOutput(envelope, request) {
  const errors = validateStageEnvelope(envelope, request);
  if (errors.length) throw Error(errors.join('\n'));
  if (!['passed', 'blocked'].includes(envelope.result.status)) throw Error('Stage did not complete');
  return { type: 'noop', message: `Lighthouse ${request.stage} result validated: ${envelope.result.status}. GitHub publication belongs to the separate publisher job.` };
}
export function redactLog(text) {
  return text.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]{15,}/g, '[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED]');
}
export async function snapshotSource(root, destination) {
  const files = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  if (files.length > MAX_SOURCE_FILES) throw Error('Source snapshot exceeds file bound');
  let bytes = 0;
  for (const file of files) {
    if (file.split('/').some(part => part === '..' || part === '.git') || file.startsWith('/')) throw Error('Unsafe source path');
    const source = join(root, file), stat = await lstat(source);
    if (!stat.isFile() || stat.isSymbolicLink()) continue;
    bytes += stat.size;
    if (bytes > 32 * 1024 * 1024) throw Error('Source snapshot exceeds byte bound');
    const target = join(destination, file);
    await mkdir(dirname(target), { recursive: true }); await copyFile(source, target); await chmod(target, stat.mode & 0o111 ? 0o555 : 0o444);
  }
}
export async function installProductEvidence(input, source, expectedBaseline) {
  const stat = await lstat(input);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('ProductShape evidence directory is unavailable or unsafe');
  const names = await readdir(input);
  const inventory = new Set(names);
  if (!inventory.has('index.json') || names.some(name => name !== 'index.json' && !/^[A-Z0-9][A-Z0-9-]{0,159}\.json$/.test(name))) throw Error('ProductShape evidence inventory is invalid');
  const indexStat = await lstat(join(input, 'index.json'));
  if (!indexStat.isFile() || indexStat.isSymbolicLink() || indexStat.size > 512 * 1024) throw Error('ProductShape evidence index is unsafe or exceeds bounds');
  const index = JSON.parse(await readFile(join(input, 'index.json'), 'utf8'));
  if (index.schemaVersion !== 1 || index.source !== '@prodshape/core' || index.version !== '0.25.0' || expectedBaseline && index.baselineDigest !== expectedBaseline || !Array.isArray(index.artifacts) || index.artifacts.length !== names.length - 1 || new Set(index.artifacts.map(item => item.report)).size !== index.artifacts.length || index.artifacts.some(item => !inventory.has(item.report) || item.report !== `${item.id}.json`)) throw Error('ProductShape evidence index is invalid');
  let bytes = 0;
  const destination = join(source, '.lighthouse-product-evidence');
  await mkdir(destination, { mode: 0o755 });
  for (const name of names) {
    const file = join(input, name), item = await lstat(file);
    if (!item.isFile() || item.isSymbolicLink() || item.size > 512 * 1024 || (bytes += item.size) > 17 * 1024 * 1024) throw Error('ProductShape evidence is unsafe or exceeds bounds');
    await copyFile(file, join(destination, name)); await chmod(join(destination, name), 0o444);
  }
}

async function prepareProductProvider(runDir, { core, install = promisify(execFile), signal } = {}) {
  signal?.throwIfAborted();
  if (!core) {
    const prefix = join(runDir, 'product-provider'), home = join(prefix, 'home');
    await mkdir(home, { recursive: true });
    const userConfig = join(home, 'user.npmrc'), globalConfig = join(home, 'global.npmrc');
    await writeFile(userConfig, '', { flag: 'wx' }); await writeFile(globalConfig, '', { flag: 'wx' });
    try {
      await install('npm', ['install', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=true', '--save-exact', '--registry=https://registry.npmjs.org', '@prodshape/core@0.25.0'], {
        cwd: prefix, timeout: 60000, maxBuffer: 1024 * 1024, signal,
        env: { PATH: process.env.PATH, HOME: home, NPM_CONFIG_USERCONFIG: userConfig, NPM_CONFIG_GLOBALCONFIG: globalConfig, NPM_CONFIG_CACHE: join(home, 'cache'), CI: 'true' },
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw Error('ProductShape provider setup failed: ' + redactLog(String(error.stderr || error.message)).slice(0, 3000));
    }
    core = await loadProductCore({ entry: createRequire(join(prefix, 'package.json')).resolve('@prodshape/core') });
    await mkdir(join(runDir, 'evidence/host'), { recursive: true });
    await copyFile(join(prefix, 'package-lock.json'), join(runDir, 'evidence/host/product-provider-lock.json'));
  }
  signal?.throwIfAborted();
  return core;
}

export async function prepareImplementationPrerequisites(source, baseline, runDir, request, options = {}) {
  options.signal?.throwIfAborted();
  const receipt = { sourceRevision: request.sourceRevision, sourceDigest: sourceDigest(baseline), verification: verificationPreflight(baseline, request.implementation.policy, request.issue), product: { status: 'unconfigured' } };
  // Historical SDLC-only consumers have no declared product adoption.
  if (!baseline.has('lighthouse.json') && ![...baseline.keys()].some(path => path.startsWith('.product/'))) return receipt;
  if (!baseline.has('.product/config.yaml')) throw Error('Explicit .product/config.yaml is required before model execution. Initialize a new model through ProductShape, or restore the existing declaration; then validate PDaC v1alpha2 and request implementation again.');
  const core = await prepareProductProvider(runDir, options);
  const repository = await core.openRepository(source);
  options.signal?.throwIfAborted();
  if (repository.configDiagnostics.length || repository.config.version !== 'v1alpha2') {
    throw Error(`ProductShape configuration does not satisfy required PDaC v1alpha2 before model execution (observed ${repository.config.version}). Review the installed Lighthouse upgrades/pdac-v1alpha2.md migration guide, migrate through ProductShape and validate before requesting implementation again.`);
  }
  const baselineResult = await core.validateBaseline(repository);
  options.signal?.throwIfAborted();
  const blocking = baselineResult.diagnostics.filter(item => item.severity === 'error' || repository.config.validation['warnings-as-errors']);
  if (blocking.length) throw Error(`ProductShape baseline has ${blocking.length} blocking diagnostic(s) before model execution. Run prodshape --serialization-version v1alpha2 validate and repair the accepted model through its owning provider before requesting implementation again.`);
  receipt.product = { status: 'passed', provider: '@prodshape/core', version: core.version, serializationVersion: repository.config.version };
  return receipt;
}

export async function preparePlanningProductEvidence(source, runDir, { core, install, signal } = {}) {
  signal?.throwIfAborted();
  try { await lstat(join(source, '.product/config.yaml')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  core = await prepareProductProvider(runDir, { core, install, signal });
  const baselineDigest = await productModelDigest(source), reports = join(runDir, 'evidence/host/product-context');
  const path = join(runDir, 'context.json'), context = JSON.parse(await readFile(path, 'utf8'));
  const scopeText = context.issue ? productEvidenceScopeText({ issue: context.issue, continuation: context.continuation }) : undefined;
  const result = await prepareProductEvidence(source, reports, core, { baselineDigest, scopeText, appliedChange: context.request?.epicProduct });
  signal?.throwIfAborted();
  await installProductEvidence(reports, source, baselineDigest);
  const evidence = { provider: '@prodshape/core', version: core.version, serializationVersion: result.serializationVersion, baselineDigest, artifacts: result.artifacts, acceptedModelPath: `/workspace/${await productModelDirectory(source)}`, evidenceRoot: '/workspace/.lighthouse-product-evidence' };
  if (result.scope) evidence.scope = result.scope;
  context.productEvidence = evidence;
  context.contract.rules += ' The host prepared a current ProductShape inventory, citations and available inspect/impact reports for this isolated baseline. Read context.productEvidence.evidenceRoot/index.json and the relevant reports for product discovery and current citation payloads. These read-only reports supply context; they grant no product approval, apply or scope expansion. An empty graph supplies no accepted product intent.';
  if (result.scope) context.contract.rules += ' The index inventories the entire model; detailed reports cover issue-referenced IDs and their direct neighbours. Check scope.unresolved, scope.unavailable and each report availability before relying on it. Missing or byte-bounded reports are unavailable evidence, not absent product intent. Read the accepted model at context.productEvidence.acceptedModelPath for further discovery; preserve those limitations in the assessment.';
  context.contract.rules += ' For refinement, proposals, implementation and review, follow /harness/product-verification.md. Lifecycle and structured-behaviour reports include provider-parsed definitions; derive relevant transition, forbidden/terminal and invariant checks, trace behaviours to actual tests and results, and retain source/model revisions and current citations. Report justified non-applicability and model gaps. Model coverage, test existence, execution and acceptance are separate facts.';
  signal?.throwIfAborted();
  await writeFile(path, JSON.stringify(context));
  return evidence;
}
async function main() {
  const env = process.env;
  const config = JSON.parse(await readFile(env.LIGHTHOUSE_ENGINE_CONFIG, 'utf8'));
  if (!/^sha256:[a-f0-9]{64}$/.test(config.image) || !/^[\w-]+$/.test(config.authVolume) || !Number.isInteger(config.uid)) throw Error('Invalid operator engine configuration');
  const runDir = join(env.RUNNER_TEMP, `lighthouse-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`);
  const request = JSON.parse(await readFile(join(runDir, 'request.json'), 'utf8'));
  const telemetry = createTelemetry({ component: 'engine-adapter', context: telemetryContext(env, request) });
  process.once('exit', () => telemetry.close('interrupted'));
  telemetry.emit('execution.admitted', { status: 'admitted', model: config.model, modelSource: 'requested-configuration', image: config.image });
  let outcome = 'failed', nativeCollect = () => {}, nativeTimer;
  // Sequential workers share the runner temp directory; only this stage's outputs may survive.
  for (const file of ['envelope.json', 'runtime.json', 'changes.json', 'checks.json', 'engine-error.json', 'visual-evidence.json']) await rm(join(runDir, file), { force: true });
  const reviewOutput = reviewOutputProtocol(request);
  const implementing = request.stage === 'implement' && request.worker !== 'product-change';
  const repository = request.repository ?? env.GITHUB_REPOSITORY;
  if (implementing) candidateOrigin(repository);
  const limits = executionLimits(config, implementing);
  const tokens = tokenMeter(executionTokenLimit(config, implementing));
  let projectModels = null;
  try {
    const directory = join(env.GITHUB_WORKSPACE, '.lighthouse'), directoryStat = await lstat(directory);
    if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) throw Error('Invalid project model configuration directory');
    const path = join(directory, 'models.json'), stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536) throw Error('Invalid project model configuration file');
    projectModels = JSON.parse(await readFile(path, 'utf8'));
  }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const modelSelection = resolveModelProfile({ project: projectModels, operator: config, worker: env.LIGHTHOUSE_WORKER ?? request.stage, ...(request.modelSelection ? { executionSelection: request.modelSelection } : {}), ...(env.LIGHTHOUSE_MODEL_PROFILE ? { profile: env.LIGHTHOUSE_MODEL_PROFILE } : {}) });
  const selected = implementing ? selectEnvironment(config, request.implementation?.environment) : null;
  const executor = selectExecutor(config, request.implementation?.environment?.executorProfile);
  if (implementing) {
    if (selected) config.implementationImage = selected.image;
    if (!/^sha256:[a-f0-9]{64}$/.test(config.implementationImage ?? '')) throw Error('Operator must provision and pin an implementation image');
    config.image = config.implementationImage;
  }
  if (!/^[a-f0-9]{64}$/.test(request.runId)) throw Error('Invalid execution identity');
  let dir, source, output;
  let name;
  const harness = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const runtimeReceipt = { ...await harnessIdentity(harness), image: config.image, limits, environment: environmentReceipt(selected), model: modelSelection.model, modelExecution: modelExecutionReceipt(modelSelection, request.modelSelection), engine: 'OpenCode 2.1.0', isolation: 'Docker; no AWF egress filtering', skills: await readdir(join(harness, 'skills')), sourceRevision: request.sourceRevision, seed: request.implementation?.policy.seed ?? null, seedDigest: request.seedDigest ?? null, phases: {} };
  let phase = 'preflight', evidenceRetained = false, visualCandidateTree = null, visualFiles = null, visualMetadata = null;
  const phaseStarted = new Map();
  const recordPhase = async status => { runtimeReceipt.phases[phase] = status; if (status === 'running') phaseStarted.set(phase, Date.now()); telemetry.emit('execution.phase', { phase, status, durationMs: phaseStarted.has(phase) ? Date.now() - phaseStarted.get(phase) : null }); await writeFile(join(runDir, 'runtime.json'), JSON.stringify(runtimeReceipt)); };
  const docker = args => runOwnedDocker(config, args, { stdio: 'ignore', timeout: 30000 });
  let child, timer, heartbeat, controllerWatch, commandWatch, progress, slot, baseline, trackedSource, planningBaseline, runtime, codegraph, eventsPath, cancelled = false, stopReason = null;
  const preparation = new AbortController();
  const cancel = (reason = 'cancelled') => { cancelled = true; preparation.abort(); stopReason ??= reason; try { config.resourceOwner?.observe(); } catch {} child?.kill('SIGTERM'); try { if (name) docker(['rm', '-f', name, `${name}-checks`]); } catch {} };
  const onSignal = () => cancel();
  const controllerPid = env.LIGHTHOUSE_ENGINE_CONTROLLER_PID === undefined ? (process.ppid > 1 ? process.ppid : null) : Number(env.LIGHTHOUSE_ENGINE_CONTROLLER_PID);
  const checkController = () => {
    if (controllerPid === null || process.ppid === controllerPid) return true;
    cancel('controller-exited'); return false;
  };
  process.once('SIGTERM', onSignal); process.once('SIGINT', onSignal);
  try {
    if (controllerPid !== null && (!Number.isSafeInteger(controllerPid) || controllerPid < 1)) throw Error('Invalid engine controller identity');
    if (!checkController()) throw Error('Engine controller is no longer active');
    if (controllerPid !== null) controllerWatch = setInterval(checkController, 500).unref();
    console.log('Waiting for the operator host engine slot');
    const waitStarted = Date.now(); telemetry.emit('execution.host-wait.started', { status: 'waiting' });
    const deliveryDeadline = env.LIGHTHOUSE_DELIVERY_DEADLINE === undefined ? undefined : Number(env.LIGHTHOUSE_DELIVERY_DEADLINE);
    slot = await acquireEngineSlot(config.lock, engineSlotWaitSeconds(config, { deadline: deliveryDeadline }), { signal: preparation.signal });
    if (!checkController()) throw Error('Engine controller is no longer active');
    telemetry.emit('execution.host-wait.ended', { status: 'acquired', durationMs: Date.now() - waitStarted });
    const ownershipDirectory = `${config.lock}.resources`;
    runtimeReceipt.recoveredCleanup = recoverExecutionOwners(ownershipDirectory);
    const command = imageCommand(config.image);
    const ensureOwner = () => config.resourceOwner ??= createExecutionOwner(ownershipDirectory, { repository: request.repository ?? env.GITHUB_REPOSITORY, runId: request.runId, workflowRunId: String(env.GITHUB_RUN_ID), attempt: Number(env.GITHUB_RUN_ATTEMPT) });
    await recoverExecutionWorkspaces(ownershipDirectory, { restoreOwnership: root => { ensureOwner(); restoreWorkspaceOwnership(root, config); } });
    ensureOwner();
    dir = await config.resourceOwner.allocateWorkspace();
    source = join(dir, 'source'); output = join(dir, 'output');
    await mkdir(source); await mkdir(output); await chmod(output, 0o777);
    name = `${config.resourceOwner.prefix}-engine`;
    await recordPhase('running');
    runtime = await startEnvironment({ selected, image: config.image, executor, identity: { runId: request.runId, sourceRevision: request.sourceRevision, workflowRunId: String(env.GITHUB_RUN_ID), attempt: Number(env.GITHUB_RUN_ATTEMPT) }, commands: implementing ? [['git'], ['sh'], ...(request.implementation.policy.checks ?? [])] : [], name: `${name}-agent`, uid: config.uid, run: args => runOwnedDocker(config, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }) });
    if (runtime.executor) { runtimeReceipt.executor = runtime.executor; runtimeReceipt.isolation = 'Docker isolated internal network; exact-host HTTP/HTTPS proxy; provider authentication remains in-container'; }
    if (cancelled || !checkController()) throw Error('Execution cancelled before agent startup');
    console.log('Engine slot acquired; preparing isolated source');
    await snapshotSource(env.GITHUB_WORKSPACE, source);
    if (!implementing) await config.resourceOwner.checkpointWorkspace(null, null, undefined);
    if (request.worker === 'product-change') {
      if (!/^[a-f0-9]{64}$/.test(request.baselineDigest ?? '')) throw Error('ProductShape evidence lacks its authenticated baseline');
      await installProductEvidence(join(runDir, 'product-evidence'), source, request.baselineDigest);
    } else if (!implementing) runtimeReceipt.productEvidence = await preparePlanningProductEvidence(source, runDir, { signal: preparation.signal });
    baseline = implementing ? await sourceFiles(source) : null;
    trackedSource = baseline ? new Map(baseline) : null;
    if (implementing) await config.resourceOwner.checkpointWorkspace(baseline, trackedSource, request.implementation.policy);
    if (implementing) {
      if (request.sourceSynchronization) {
        if (!isVerificationOnlyCorrection(request) || request.epic || request.productResume || request.productAlignment || request.seedDigest || request.implementation.policy.verification?.synchronizeBase !== true || request.sourceSynchronization.source !== request.sourceRevision || request.sourceSynchronization.base !== request.baseRevision) throw Error('Unauthorized source synchronization');
        baseline = synchronizedSource(env.GITHUB_WORKSPACE, baseline, request.sourceSynchronization);
        trackedSource = new Map(baseline);
        runtimeReceipt.synchronization = { source: request.sourceRevision, base: request.baseRevision, digest: synchronizationDigest(request.sourceSynchronization) };
        await rm(source, { recursive: true, force: true }); await mkdir(source);
        await materializeCandidate(baseline, [], source);
      }
      try { runtimeReceipt.prerequisites = await prepareImplementationPrerequisites(source, baseline, runDir, request, { signal: preparation.signal }); }
      catch (error) { if (!cancelled && error.name !== 'AbortError') error.code = 'adopter-prerequisite'; throw error; }
      if (request.seedDigest) {
        const seed = validateChanges(JSON.parse(await readFile(join(runDir, 'seed.json'), 'utf8')), request.implementation.policy);
        if (changesDigest(seed) !== request.seedDigest) throw Error('Seed artifact identity mismatch');
        for (const file of seed) if (file.content !== null) trackedSource.set(file.path, {});
        await rm(source, { recursive: true, force: true }); await mkdir(source);
        await materializeCandidate(baseline, seed, source);
      }
      if (request.implementation.proposal && !request.sourceSynchronization) {
        planningBaseline = await sourceFiles(source, trackedSource);
        const metadata = await prepareImplementationPlanMetadata(planningBaseline, request, undefined, preparation.signal);
        if (metadata) {
          if (!withinScope(metadata.path, request.implementation.policy)) throw Error('OpenSpec metadata is outside the authorized implementation scope');
          await mkdir(dirname(join(source, metadata.path)), { recursive: true });
          await writeFile(join(source, metadata.path), metadata.content);
          planningBaseline.set(metadata.path, metadata); trackedSource.set(metadata.path, {});
          runtimeReceipt.planningMetadata = { provider: '@fission-ai/openspec@1.15.0', path: metadata.path, origin: metadata.origin, sha256: createHash('sha256').update(metadata.content).digest('hex') };
        }
      }
      await prepareImplementationWorkspace(source, config, request.issue, repository);
    }
    await recordPhase('passed');
    await config.resourceOwner.checkpointWorkspace(baseline, trackedSource, request.implementation?.policy);
    const context = join(dir, 'context.json');
    await copyFile(join(runDir, 'context.json'), context); await chmod(context, 0o644);
    if (reviewOutput) {
      await writeFile(join(output, 'envelope.json'), JSON.stringify(reviewTemplate(reviewOutput)));
      await chmod(join(output, 'envelope.json'), 0o666);
    } else if (request.worker === 'independent-review') {
      const template = JSON.parse(await readFile(context, 'utf8')).contract?.envelope;
      completionOutput(template, request);
      template.result = { ...template.result, status: 'blocked', evidence: [], missingEvidence: ['Independent reviewer must complete the assessment'], unavailableChecks: [], pendingReview: [], output: {}, nextAction: 'Independent reviewer: complete the supplied review assessment' };
      template.effect.body = 'Independent review has not been completed.';
      await writeFile(join(output, 'envelope.json'), JSON.stringify(template));
      await chmod(join(output, 'envelope.json'), 0o666);
    }
    const prompt = join(dir, 'prompt.txt');
    const completionBoundary = reviewOutput ? '\n\n# Completion in this custom engine adapter\nWrite only /output/envelope.json using contract.review. The host validates the binding, verdict and findings and constructs the stage envelope and terminal noop. Stop after writing the review; safeoutputs is a host duty.\n' : '\n\n# Completion in this custom engine adapter\nThe trusted host, outside this container, records the gh-aw terminal noop after validating /output/envelope.json. The safeoutputs CLI and /tmp/gh-aw/agent instructions describe host duties in this integration. Their absence inside the engine is expected, not an unavailable product check. Read /harness/skills/concise-results/SKILL.md when writing effect.body. Write the envelope and stop; do not install or invoke safeoutputs.\n';
    await writeFile(prompt, await readFile(env.GH_AW_PROMPT, 'utf8') + completionBoundary, { mode: 0o444 });
    codegraph = codegraphSelection(config, implementing);
    if (codegraph.status === 'pending') codegraph = await startCodegraph({ config, source, harness, dir, name, docker });
    runtimeReceipt.codegraph = { status: codegraph.status, ...(codegraph.reason ? { reason: codegraph.reason } : {}), ...(codegraph.tools ? { tools: codegraph.tools } : {}) };
    let workerConfigPath = codegraph.workerConfigPath;
    if (request.worker === 'product-change') {
      let capability;
      try {
        const workerConfig = workerConfigPath ? JSON.parse(await readFile(workerConfigPath, 'utf8')) : JSON.parse(runOwnedDocker(config, ['run', '--rm', '--network', 'none', '--entrypoint', 'cat', config.image, '/etc/opencode/opencode.json'], { encoding: 'utf8', timeout: 30000 }));
        configureProductCompositionWorker(workerConfig);
        workerConfigPath = join(dir, 'product-composition-opencode.json');
        await writeFile(workerConfigPath, JSON.stringify(workerConfig), { mode: 0o444 });
        capability = { status: 'configured', version: 1, tools: ['productcomposition_inspect', 'productcomposition_compose'], instructions: '/harness/skills/product-change/retained-composition.md', qualification: 'Native invocation must be observed separately; configuration is not execution evidence.' };
      } catch {
        capability = { status: 'unavailable', reason: 'Pinned planning image does not support the composition configuration. Workflow maintainer: update the package/workflow pin and qualify local MCP on the pinned image; do not broaden planning permissions.' };
      }
      runtimeReceipt.productContext = await prepareProductWorkingContext(context, join(source, '.lighthouse-product-audit.json'), capability);
      runtimeReceipt.productComposition = capability;
    }
    if (telemetry.health().status !== 'disabled') {
      try {
        const workerConfig = workerConfigPath ? JSON.parse(await readFile(workerConfigPath, 'utf8')) : JSON.parse(runOwnedDocker(config, ['run', '--rm', '--network', 'none', '--entrypoint', 'cat', config.image, '/etc/opencode/opencode.json'], { encoding: 'utf8', timeout: 30000 }));
        if (!Array.isArray(workerConfig.policies)) throw Error('Unsupported engine policy');
        workerConfig.plugins = [...(workerConfig.plugins ?? []), '/harness/src/opencode-telemetry'];
        workerConfig.policies.push({ action: 'integration.use', resource: 'plugin:/harness/src/opencode-telemetry', effect: 'allow' });
        workerConfigPath = join(dir, 'telemetry-opencode.json');
        await writeFile(workerConfigPath, JSON.stringify(workerConfig), { mode: 0o444 });
      } catch { telemetry.emit('collection.capability', { capability: 'opencode-native', status: 'unavailable', reasonCode: 'engine-policy-unavailable' }); }
    }
    const collectEvents = collectNativeFile(join(output, 'execution/native-events.jsonl'), telemetry), collectResources = collectNativeFile(join(output, 'execution/resource-events.jsonl'), telemetry);
    nativeCollect = () => { collectEvents(); collectResources(); };
    nativeTimer = setInterval(nativeCollect, 1000);
    phase = 'execution'; await recordPhase('running');
    runtime.verifyExecutor?.();
    const args = ownedDockerArgs(config, ['run', '--rm', '--init', '--name', name, '--user', `${config.uid}:${config.uid}`, ...resourceArgs(limits), '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--read-only',
      '--tmpfs', '/tmp:rw,exec,size=2g,mode=1777', '--tmpfs', `/home/engine/.cache:rw,size=1g,uid=${config.uid},gid=${config.uid}`, '--tmpfs', `/home/engine/.config:rw,size=16m,uid=${config.uid},gid=${config.uid}`, '--tmpfs', `/home/engine/.local/state:rw,size=64m,uid=${config.uid},gid=${config.uid}`,
      '--mount', `type=bind,src=${source},dst=/workspace${implementing ? '' : ',readonly'}`, '--mount', `type=bind,src=${output},dst=/output`, '--mount', `type=bind,src=${context},dst=/input/context.json,readonly`, '--mount', `type=bind,src=${prompt},dst=/input/prompt.txt,readonly`, '--mount', `type=bind,src=${harness},dst=/harness,readonly`,
      ...(codegraph.status === 'available' ? ['--mount', `type=bind,src=${codegraph.state},dst=/codegraph,readonly`] : []),
      ...(workerConfigPath ? ['--mount', `type=bind,src=${workerConfigPath},dst=/etc/opencode/opencode.json,readonly`, '--env', 'LIGHTHOUSE_NATIVE_TELEMETRY_FILE=/output/execution/native-events.jsonl'] : []),
      '--mount', `type=volume,src=${config.authVolume},dst=/home/engine/.local/share/opencode`, ...(telemetry.health().status !== 'disabled' ? ['--env', 'LIGHTHOUSE_RESOURCE_TELEMETRY_FILE=/output/execution/resource-events.jsonl'] : []), ...(config.compactOutput === true ? ['--env', 'LIGHTHOUSE_COMPACT_OUTPUT=rtk'] : []), '--env', 'LIGHTHOUSE_COMMAND_PROGRESS_ROOT=/output/evidence/commands', '--env', `ENGINE_SESSION=ses_${request.runId}`, '--env', `ENGINE_MODEL=${modelSelection.engineModel}`, '--env', `ENGINE_STAGE=${request.stage}`, ...scratchArgs, '--env', 'PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright', ...environmentArgs(runtime), '--entrypoint', 'node', config.image, '/harness/src/managed-command.mjs', 'run', '/output/execution', 'engine', '--', ...command]);
    eventsPath = join(env.RUNNER_TEMP, 'gh-aw', `opencode-events-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}.jsonl`);
    await mkdir(dirname(eventsPath), { recursive: true });
    await writeFile(eventsPath, '', { mode: 0o600 });
    const budget = executionBudget(implementing, { deadline: deliveryDeadline });
    runtimeReceipt.budget = budget;
    const executionContext = JSON.parse(await readFile(context, 'utf8'));
    executionContext.executionBudget = budget;
    if (request.worker === 'product-change') {
      const bytes = Buffer.byteLength(JSON.stringify(executionContext));
      if (bytes > 256 * 1024) throw Error('Product working context exceeds bounds after host metadata');
      runtimeReceipt.productContext.workingBytes = bytes;
    }
    await writeFile(context, JSON.stringify(executionContext)); await chmod(context, 0o444);
    await writeFile(join(runDir, 'runtime.json'), JSON.stringify(runtimeReceipt));
    const started = budget.startedAt;
    let lastVisible = started, engineError = false;
    const redact = text => redactLog(redactEnvironmentLog(runtime, text));
    const report = text => { lastVisible = Date.now(); console.log(redact(text)); };
    progress = commandProgress(output, report);
    commandWatch = setInterval(() => progress.poll(), 1000);
    const eventLine = line => {
      let normalized = line;
      try { normalized = JSON.stringify(JSON.parse(line)); } catch {}
      const redacted = redact(normalized);
      try { observeCli(telemetry, JSON.parse(redacted)); } catch { /* Non-event engine logs have no telemetry payload. */ }
      try { if (JSON.parse(redacted).type === 'error') engineError = true; } catch {}
      try {
        if (tokens.observe(JSON.parse(redacted)) && !stopReason) {
          report(progressText('Budget', `Token limit of ${tokens.limit} reached; stopping the engine.`));
          cancel('token-limit');
        }
      } catch { /* Non-event lines carry no usage. */ }
      appendFileSync(eventsPath, redacted + '\n');
      const visible = formatOpenCodeEvent(redacted);
      if (visible) report(visible);
    };
    report(progressText('Run', `${request.stage} for issue #${request.issue}. OpenCode budget: ${Math.ceil(budget.timeoutMs / 60000)} minutes; deadline ${new Date(budget.deadline).toISOString()}. Public progress, managed command output and diagnostic artifacts are available.`));
    let warned = false;
    heartbeat = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((budget.deadline - Date.now()) / 1000));
      if (!warned && remaining <= 300) { warned = true; report(progressText('Budget', `${remaining}s remain. Finish the active command and return the result before the execution deadline.`)); }
      if (Date.now() - lastVisible >= 30000) report(progressText('Run', `OpenCode is still running (${Math.floor((Date.now() - started) / 1000)}s elapsed; ${remaining}s remaining). ${progress.last?.state === 'running' ? `Active managed command: ${progress.last.id} (${Math.floor((Date.now() - progress.last.startedAt) / 1000)}s elapsed).` : 'Waiting for the next public event.'}`));
    }, 10000);
    const exit = await new Promise((ok, no) => {
      if (cancelled) throw Error('Execution cancelled before agent startup');
      child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let ownershipObserved = false;
      const consume = line => {
        try {
          if (!ownershipObserved) ownershipObserved = config.resourceOwner.observe();
          eventLine(line);
        } catch (error) { no(error); cancel(); }
      };
      // Keep line boundaries across chunks so credential shapes cannot bypass redaction.
      for (const stream of [child.stdout, child.stderr]) {
        const lines = boundedEventLines(consume, () => {
          eventLine(JSON.stringify({ type: 'diagnostic_omitted', reason: 'Event exceeded the 8 MiB character limit' }));
          report(progressText('Run', 'One oversized diagnostic event was omitted. Execution continues; candidate files are collected separately.'));
        });
        stream.setEncoding('utf8');
        stream.on('data', chunk => { if (!cancelled) lines.write(chunk); });
        stream.on('end', () => { if (!cancelled) lines.end(); });
      }
      child.on('error', () => ok({ code: 127, signal: null })); child.on('close', (code, signal) => { if (Number.isInteger(code) && ![125, 126, 127].includes(code)) config.resourceOwner?.completed(args); ok({ code, signal }); });
      timer = setTimeout(() => cancel('timeout'), budget.timeoutMs);
    });
    runtimeReceipt.execution = await executionReceipt(join(output, 'execution/engine.json'), exit, stopReason);
    runtimeReceipt.tokens = tokens.receipt();
    await recordPhase(runtimeReceipt.execution.status);
    if (exit.code !== 0 || cancelled || runtimeReceipt.execution.status !== 'passed') throw Error(executionFailure(runtimeReceipt.execution));
    if (engineError) throw Error('OpenCode reported an execution error; no model fallback attempted');
    phase = 'evidence'; await recordPhase('running');
    // The worker has exited. Reclaim only this run's tree before reading private output.
    restoreWorkspaceOwnership(dir, config);
    runtimeReceipt.execution = await executionReceipt(join(output, 'execution/engine.json'), exit, stopReason);
    if (runtimeReceipt.execution.status !== 'passed') { phase = 'execution'; throw Error(executionFailure(runtimeReceipt.execution)); }
    const result = join(output, 'envelope.json'), stat = await lstat(result);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > engineResultByteLimit(request)) throw Error('Invalid engine result file');
    const rawEnvelope = await readFile(result, 'utf8');
    let envelope;
    try { envelope = reviewOutput ? reviewEnvelope(JSON.parse(rawEnvelope), request) : JSON.parse(rawEnvelope); completionOutput(envelope, request); }
    catch (error) {
      await mkdir(join(runDir, 'evidence/host'), { recursive: true });
      await writeFile(join(runDir, reviewOutput ? 'evidence/host/rejected-review.txt' : 'evidence/host/rejected-envelope.txt'), redact(rawEnvelope).slice(0, 128000));
      throw error;
    }
    if (reviewOutput) {
      await mkdir(join(runDir, 'evidence/host'), { recursive: true });
      await writeFile(join(runDir, 'evidence/host/review-payload.json'), rawEnvelope);
      runtimeReceipt.independentReview = { ...reviewOutput, sha256: createHash('sha256').update(rawEnvelope).digest('hex') };
    }
    clearTimeout(timer);
    if (implementing) {
      const candidateFiles = await sourceFiles(source, trackedSource);
      const modelChanges = collectChanges(baseline, candidateFiles, request.implementation.policy, request.epicProduct);
      if (request.instructionReview === 1 && envelope.result.status === 'passed') {
        const findings = validateInstructionReview(envelope.result.output?.instructionReview, candidateFiles);
        if (findings.length) throw Error(findings.join('; '));
      }
      const metadata = request.sourceSynchronization ? null : await implementationPlanMetadata(candidateFiles, planningBaseline ?? baseline, request, undefined, preparation.signal);
      if (metadata) {
        candidateFiles.set(metadata.path, { content: metadata.content, mode: metadata.mode });
        runtimeReceipt.planningMetadata = { provider: '@fission-ai/openspec@1.15.0', path: metadata.path, origin: metadata.origin, sha256: createHash('sha256').update(metadata.content).digest('hex') };
        // Only exact provider-scaffold bytes, never the planning directory, are inert.
        if (metadata.origin === 'provider-scaffold') visualMetadata = { path: metadata.path, blobs: [createHash('sha1').update(`blob ${metadata.content.length}\0`).update(metadata.content).digest('hex')] };
      }
      visualFiles = candidateFiles;
      const changes = metadata ? collectChanges(baseline, candidateFiles, request.implementation.policy, request.epicProduct) : modelChanges;
      if (request.sourceSynchronization && changes.length) throw Error('Synchronized verification cannot include model file changes');
      const verification = verificationIntegrity(baseline, candidateFiles, request.implementation.policy, request.issue);
      await writeFile(join(runDir, 'changes.json'), JSON.stringify(changes));
      await mkdir(join(runDir, 'evidence'), { recursive: true });
      await writeFile(join(runDir, 'evidence', 'candidate-envelope.json'), JSON.stringify(envelope));
      await copyEvidence(join(output, 'evidence'), join(runDir, 'evidence', 'agent'));
      evidenceRetained = true;
      await recordPhase('passed'); phase = 'verification'; await recordPhase('running');
      const candidate = join(dir, 'candidate'); await mkdir(candidate);
      await materializeCandidate(baseline, changes, candidate);
      if (runtime.cleanup() === false) throw Error('Agent test service cleanup failed; operator action required');
      const receipt = await runImplementationChecks({ config, request, changes, workspace: candidate, output: join(runDir, 'evidence', 'host'), name, redact: redactLog, cancelled: () => cancelled, selected, repository, telemetry });
      visualCandidateTree = receipt.candidateTree;
      receipt.verification = verification;
      await writeFile(join(runDir, 'checks.json'), JSON.stringify(receipt));
      await recordPhase(receipt.checks.every(c => c.exitCode === 0) ? 'passed' : 'failed');
      // Native epic acceptance separately authenticates the current-head owner review.
      // Blocking a verified implementation here prevents it from reaching that review.
      if (request.implementation.policy.reviewRequired && !request.epic) {
        envelope.result.status = 'blocked';
        envelope.result.pendingReview.push('Repository policy requires owner acceptance of this candidate; engine assertions cannot grant it.');
      }
      if (!changes.length && !isVerificationOnlyCorrection(request) && envelope.result.status === 'passed') { envelope.result.status = 'blocked'; envelope.result.missingEvidence.push('No implementation changes were returned'); }
      if (receipt.checks.some(c => c.exitCode !== 0)) {
        envelope.result.status = 'blocked';
        envelope.result.missingEvidence.push('The independent host checks did not all pass; inspect checks.json and host logs.');
        envelope.effect.body += '\n\nIndependent host checks failed. This candidate requires corrections before completion.';
      }
      if (cancelled) throw Error('Implementation cancelled before publication');
    }
    if (!reviewOutput && request.worker !== 'independent-review') {
      try {
        await retainVisualEvidence(request, envelope, join(output, 'evidence'), runDir, { candidateTree: visualCandidateTree, sourceFiles: baseline, candidateFiles: visualFiles, inertMetadata: visualMetadata, capture: (files, item, server) => captureVisualProduct(files, item, server, { config, directory: dir, deadline: budget.deadline }), render: item => renderVisualProposal(item, { config, directory: dir, deadline: budget.deadline }) });
      } catch (error) {
        const reason = redactLog(`Visual evidence could not be retained: ${error.message}`).slice(0, 500);
        envelope.result.output.visualEvidence = { schemaVersion: 1, status: 'unavailable', reason, items: [] };
        envelope.result.status = 'blocked';
        envelope.result.missingEvidence.push(reason);
        envelope.result.nextAction = 'Workflow maintainer: resolve the visual capture or renderer failure and request an authorized correction on the same issue or PR.';
        envelope.effect.body += `\n\n${reason}`;
      }
    }
    if (cancelled) throw Error('Execution cancelled before completion');
    if (!implementing) await recordPhase('passed');
    phase = 'completion'; await recordPhase('running');
    const completion = completionOutput(envelope, request);
    report(progressText('Result', redactLog(envelope.effect.body)));
    report(progressText('Run', `Validated outcome: ${envelope.result.status}. The publisher will recheck authority before updating the issue.`));
    await writeFile(join(runDir, 'envelope.json'), JSON.stringify(envelope));
    // gh-aw requires a terminal safe output even when a separate job owns publication.
    await mkdir(dirname(env.GH_AW_SAFE_OUTPUTS), { recursive: true });
    await writeFile(env.GH_AW_SAFE_OUTPUTS, JSON.stringify(completion) + '\n');
    await recordPhase('passed');
    outcome = envelope.result.status;
    telemetry.emit('execution.result', { status: outcome, reasonCode: outcome === 'blocked' ? envelope.result.pendingReview.length ? 'pending-review' : 'missing-evidence' : 'validated-result' });
  } catch (error) {
    if (error.executorReceipt) runtimeReceipt.executor = error.executorReceipt;
    progress?.poll();
    runtimeReceipt.lastCommand = progress?.last ?? null;
    error.phase = phase;
    runtimeReceipt.failure = { phase, message: redactLog(error.message).slice(0, 3000), ...(error.code === 'adopter-prerequisite' ? { code: error.code } : {}) };
    console.error(progressText('Failure', runtimeReceipt.failure.message));
    await recordPhase('failed');
    if (implementing && baseline) {
      try {
        try { if (name) docker(['rm', '-f', name, `${name}-checks`]); } catch {}
        restoreWorkspaceOwnership(dir, config);
        const changes = collectChanges(baseline, await sourceFiles(source, trackedSource), request.implementation.policy, request.epicProduct);
        await writeFile(join(runDir, 'changes.json'), JSON.stringify(changes));
        console.error(progressText('Recovery', 'Retained bounded candidate changes. This failed run cannot publish a PR.'));
      } catch (recoveryError) { console.error(progressText('Recovery', redactLog(`Candidate could not be retained: ${recoveryError.message}`))); }
      if (!evidenceRetained && phase !== 'evidence') {
        try { await copyEvidence(join(output, 'evidence'), join(runDir, 'evidence', 'agent')); }
        catch { console.error(progressText('Recovery', 'Additional evidence could not be collected; inspect the retained candidate and failed phase.')); }
      }
    }
    throw error;
  } finally {
    clearInterval(commandWatch); progress?.poll();
    runtimeReceipt.lastCommand = progress?.last ?? null;
    clearInterval(nativeTimer); nativeCollect();
    if (eventsPath) {
      try { await mkdir(join(runDir, 'evidence/host'), { recursive: true }); await copyFile(eventsPath, join(runDir, 'evidence/host/engine-events.jsonl')); }
      catch { console.error('Engine events could not be retained; inspect the runner diagnostics.'); }
    }
    clearTimeout(timer); clearInterval(heartbeat); clearInterval(controllerWatch); process.removeListener('SIGTERM', onSignal); process.removeListener('SIGINT', onSignal);
    try { if (name) docker(['rm', '-f', name, `${name}-checks`]); } catch {}
    stopCodegraph(codegraph?.sidecar, config);
    runtime?.cleanup();
    try { if (config.resourceOwner) docker(['run', '--rm', '--network', 'none', '--user', `${config.uid}:${config.uid}`, '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--mount', `type=volume,src=${config.authVolume},dst=/home/engine/.local/share/opencode`, config.image, 'cleanup-session', `ses_${request.runId}`]); } catch { console.error('Session cleanup failed; operator inspection required'); }
    // Read-only stages also create engine-owned command receipt directories.
    try { if (config.resourceOwner && dir) restoreWorkspaceOwnership(dir, config); } catch { console.error('Workspace ownership cleanup failed; operator inspection required'); }
    try {
      if (config.resourceOwner) { runtimeReceipt.cleanup = config.resourceOwner.cleanup(); await writeFile(join(runDir, 'runtime.json'), JSON.stringify(runtimeReceipt)); }
      try { await mkdir(join(runDir, 'evidence/host'), { recursive: true }); await copyFile(join(output, 'execution/native-events.jsonl'), join(runDir, 'evidence/host/native-events.jsonl')); } catch { telemetry.emit('collection.capability', { capability: 'opencode-native', status: 'unavailable', reasonCode: 'native-file-unavailable' }); }
      let workspaceCleanupError;
      if (config.resourceOwner) {
        try { runtimeReceipt.workspaceCleanup = await config.resourceOwner.cleanupWorkspace(); }
        catch (error) {
          runtimeReceipt.workspaceCleanup = { status: 'failed', action: 'Retain the workspace and reconcile local evidence and candidate recovery before retrying.' };
          workspaceCleanupError = Object.assign(Error(`Workspace cleanup is not verified: ${error.message}`), { phase: 'cleanup' });
        }
        await writeFile(join(runDir, 'runtime.json'), JSON.stringify(runtimeReceipt));
      }
      if (runtimeReceipt.execution?.resourceSamplesDropped) telemetry.emit('collection.gap', { reasonCode: 'resource-sample-capacity', omittedEvents: runtimeReceipt.execution.resourceSamplesDropped });
      telemetry.emit('execution.resources', { ...runtimeReceipt.execution?.resources });
      telemetry.emit('execution.cleanup', { status: workspaceCleanupError ? 'failed' : runtimeReceipt.cleanup?.status ?? 'unknown' });
      telemetry.emit('execution.ended', { status: workspaceCleanupError ? 'cleanup-failed' : stopReason ?? (runtimeReceipt.cleanup && runtimeReceipt.cleanup.status !== 'clean' ? 'cleanup-failed' : outcome), exitCode: runtimeReceipt.execution?.exitCode, signal: runtimeReceipt.execution?.signal });
      telemetry.close(outcome);
      try {
        const events = readTelemetry(telemetry.directory, { stream: telemetry.stream });
        await mkdir(join(runDir, 'evidence/host'), { recursive: true });
        await writeFile(join(runDir, 'evidence/host/telemetry.jsonl'), events.map(e => JSON.stringify(e)).join('\n') + '\n');
        const usage = usageSummary(events, { health: [telemetry.health()] });
        await writeFile(join(runDir, 'evidence/host/telemetry-usage.json'), JSON.stringify(usage));
        if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, tokenUsageSummary(usage, tokens.receipt()));
        runtimeReceipt.telemetry = telemetry.health(); await writeFile(join(runDir, 'runtime.json'), JSON.stringify(runtimeReceipt));
      } catch { console.error('Telemetry retention incomplete; inspect collector health.'); }
      if (workspaceCleanupError) {
        console.error(progressText('Cleanup', redactLog(workspaceCleanupError.message)));
        if (!runtimeReceipt.failure) throw workspaceCleanupError;
      }
    } finally { if (slot !== undefined) closeSync(slot); }
    if (runtimeReceipt.cleanup && runtimeReceipt.cleanup.status !== 'clean') {
      const cleanupError = Object.assign(Error('Execution cleanup is not verified; inspect runtime.json and the operator ownership journal before retrying'), { phase: 'cleanup' });
      console.error(progressText('Cleanup', cleanupError.message));
      if (!runtimeReceipt.failure) throw cleanupError;
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(async error => {
  const message = redactLog(error.message);
  console.error(progressText('Engine error', message));
  try { await writeFile(join(process.env.RUNNER_TEMP, `lighthouse-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`, 'engine-error.json'), JSON.stringify({ schemaVersion: 1, phase: error.phase ?? 'preparation', message: message.slice(0, 3000) })); } catch {}
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n### Execution failed\n\n${message.replaceAll('<', '&lt;').replaceAll('>', '&gt;')}\n\nInspect runtime.json and the retained engine events before retrying.\n`); } catch {}
  }
  process.exitCode = 1;
});
