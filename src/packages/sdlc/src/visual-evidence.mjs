import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, lstat, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validatePublishable } from './process-publication.mjs';

export const visualStages = new Set(['refine', 'propose', 'implement']);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim() && value.length <= 500;
const exact = (value, allowed) => record(value) && Object.keys(value).every(key => allowed.includes(key));
const relative = path => typeof path === 'string' && path.length <= 180 && /^[a-zA-Z0-9][a-zA-Z0-9._/-]*\.png$/.test(path) && path.split('/').every(part => part && !['.', '..', '.git'].includes(part));
const appearances = ['light', 'dark', 'system-light', 'system-dark'];
const identity = item => JSON.stringify([item.kind, item.view, item.state, item.viewport?.width, item.viewport?.height, item.appearance]);

export function validateVisualRequirements(plan) {
  if (!exact(plan, ['server', 'required']) || !exact(plan.server, ['command', 'port']) || !Array.isArray(plan.server.command) || !plan.server.command.length || plan.server.command.length > 30 || plan.server.command.some(arg => typeof arg !== 'string' || !arg || arg.length > 1000 || /[\0\r\n]/.test(arg)) || !Number.isSafeInteger(plan.server.port) || plan.server.port < 1024 || plan.server.port > 65535 || !Array.isArray(plan.required) || !plan.required.length || plan.required.length > 6) throw Error('Invalid admitted visual capture requirements');
  const ids = new Set(), identities = new Set();
  for (const item of plan.required) {
    if (!exact(item, ['id', 'kind', 'view', 'state', 'viewport', 'appearance', 'themeSelector', 'route', 'steps', 'assertions']) || !/^[a-z][a-z0-9-]{0,47}$/.test(item.id ?? '') || ids.has(item.id) || !['before', 'candidate'].includes(item.kind) || !text(item.view) || !text(item.state) || !exact(item.viewport, ['width', 'height']) || ![item.viewport.width, item.viewport.height].every(n => Number.isSafeInteger(n) && n >= 240 && n <= 2560) || !appearances.includes(item.appearance) || !text(item.themeSelector) || typeof item.route !== 'string' || !/^\/(?!\/)[a-zA-Z0-9/_?=&.%~-]*$/.test(item.route) || item.route.length > 500 || !Array.isArray(item.steps) || item.steps.length > 12 || !Array.isArray(item.assertions) || !item.assertions.length || item.assertions.length > 12) throw Error('Invalid required visual view, state, appearance or viewport');
    for (const step of item.steps) if (!exact(step, ['action', 'selector', 'value']) || !['click', 'select', 'fill'].includes(step.action) || !text(step.selector) || step.action !== 'click' && !text(step.value) || step.action === 'click' && step.value !== undefined) throw Error('Invalid bounded visual state step');
    for (const assertion of item.assertions) if (!exact(assertion, ['selector', 'attribute', 'value', 'text']) || !text(assertion.selector) || assertion.attribute !== undefined && (!text(assertion.attribute) || !text(assertion.value)) || assertion.attribute === undefined && assertion.value !== undefined || assertion.text !== undefined && !text(assertion.text)) throw Error('Invalid required visual state assertion');
    if (identities.has(identity(item))) throw Error('Duplicate required visual identity');
    ids.add(item.id); identities.add(identity(item));
  }
  if (!plan.required.some(item => item.kind === 'candidate')) throw Error('Visual requirements need a candidate capture');
  return plan;
}

export async function loadVisualRequirements(api, revision, issue) {
  const file = await api(`contents/.lighthouse/visual-evidence.json?ref=${revision}`, 'GET', undefined, true);
  if (!file) return null;
  if (file.type !== 'file' || file.encoding !== 'base64' || file.size > 32000) throw Error('Invalid visual requirements source');
  const bytes = Buffer.from(file.content, 'base64');
  if (bytes.length > 32000) throw Error('Visual requirements exceed bounds');
  const config = JSON.parse(bytes);
  if (!exact(config, ['schemaVersion', 'defaults', 'issues']) || config.schemaVersion !== 1 || config.issues !== undefined && (!record(config.issues) || Object.keys(config.issues).length > 100 || Object.keys(config.issues).some(key => !/^[1-9]\d*$/.test(key)))) throw Error('Invalid visual requirements configuration');
  const plan = config.issues?.[issue] ?? config.defaults;
  return plan === undefined ? null : validateVisualRequirements(plan);
}

// Every admitted source/style/script/config/asset is an input, including planning files.
export function visualInputIdentity(entries, inertMetadata = null) {
  const rows = entries instanceof Map ? [...entries].map(([path, file]) => ({ path, mode: file.mode, type: 'blob', sha: createHash('sha1').update(`blob ${file.content.length}\0`).update(file.content).digest('hex') })) : entries.filter(entry => entry.type !== 'tree');
  if (inertMetadata && (!/^openspec\/changes\/issue-[1-9]\d*-proposal\/\.openspec\.yaml$/.test(inertMetadata.path ?? '') || !Array.isArray(inertMetadata.blobs) || !inertMetadata.blobs.length || inertMetadata.blobs.length > 2 || inertMetadata.blobs.some(sha => !/^[a-f0-9]{40}$/.test(sha)))) throw Error('Invalid host-owned inert metadata boundary');
  const inputs = rows.filter(entry => {
    if (entry.type !== 'blob' || !['100644', '100755'].includes(entry.mode) || !/^[a-f0-9]{40}$/.test(entry.sha)) throw Error('Unsupported visual rendering input');
    if (entry.path !== inertMetadata?.path) return true;
    if (entry.mode !== '100644' || !inertMetadata.blobs.includes(entry.sha)) throw Error('Host-owned visual metadata changed unexpectedly');
    return false;
  }).map(({ path, mode, sha }) => [path, mode, sha]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  if (!inputs.length) throw Error('Visual rendering inputs are empty');
  return sha256(JSON.stringify(inputs));
}

export function validateVisualEvidence(value, request) {
  if (value === undefined && !request.visualEvidence) return [];
  const errors = [];
  if (!exact(value, ['schemaVersion', 'status', 'reason', 'items']) || value.schemaVersion !== 1 || !['provided', 'unavailable', 'not-applicable'].includes(value.status) || !text(value.reason) || !Array.isArray(value.items) || value.items.length > 6) return ['Invalid visual evidence assessment'];
  if (value.status !== 'provided' && value.items.length || value.status === 'provided' && !value.items.length) errors.push('Visual evidence status and items disagree');
  const ids = new Set();
  for (const item of value.items) {
    if (!exact(item, ['id', 'kind', 'view', 'state', 'viewport', 'appearance', 'path', 'html', 'revision', 'baseline', 'baselineReason']) || !/^[a-z][a-z0-9-]{0,47}$/.test(item.id ?? '') || ids.has(item.id) || !['proposal', 'before', 'candidate'].includes(item.kind) || !text(item.view) || !text(item.state) || !exact(item.viewport, ['width', 'height']) || ![item.viewport.width, item.viewport.height].every(n => Number.isSafeInteger(n) && n >= 240 && n <= 2560) || item.appearance !== undefined && !appearances.includes(item.appearance)) {
      errors.push('Invalid visual evidence item, identity or viewport'); continue;
    }
    ids.add(item.id);
    if (item.html !== undefined) {
      if (item.kind !== 'proposal' || item.path !== undefined || typeof item.html !== 'string' || !item.html.trim() || Buffer.byteLength(item.html) > 16000) errors.push('Only a bounded proposed design can use inline HTML');
    } else if (!relative(item.path) && !(item.path === undefined && request.stage === 'implement' && request.visualEvidence?.schemaVersion === 2)) errors.push('Visual captures need a safe relative PNG path');
    if (item.kind === 'candidate' && request.stage !== 'implement') errors.push('Only implementation can produce candidate captures');
    if (item.kind === 'before' && item.revision !== request.sourceRevision || item.kind !== 'before' && item.revision !== undefined) errors.push('Before captures must name the admitted source revision; candidate identity belongs to the host');
    if (item.kind === 'candidate') {
      if (!['existing', 'new'].includes(item.baseline) || item.baseline === 'new' && !text(item.baselineReason)) errors.push('Candidate captures need an existing baseline or a reason for a new view');
      if (item.baseline === 'existing' && !value.items.some(before => before?.kind === 'before' && before.view === item.view && before.state === item.state && before.viewport?.width === item.viewport.width && before.viewport?.height === item.viewport.height && before.appearance === item.appearance)) errors.push('An existing view needs a matching before capture');
    } else if (item.baseline !== undefined || item.baselineReason !== undefined) errors.push('Only candidate captures can declare a baseline');
  }
  if (request.stage === 'implement' && value.status === 'provided' && !value.items.some(item => item?.kind === 'candidate')) errors.push('Visual implementation needs actual candidate captures');
  if (request.stage === 'implement' && request.visualEvidence?.schemaVersion === 2) {
    const plan = request.visualEvidence.requirements;
    let validPlan = false;
    try { if (plan) { validateVisualRequirements(plan); validPlan = true; } else if (value.status === 'provided') throw Error('Admit independent visual capture requirements before claiming complete evidence'); }
    catch (error) { errors.push(error.message); }
    if (plan && value.status === 'not-applicable') errors.push('Required visual captures cannot be marked not-applicable');
    if (validPlan && value.status === 'provided' && (value.items.length !== plan.required.length || plan.required.some(required => !value.items.some(item => item?.id === required.id && identity(item) === identity(required))))) errors.push('Missing or mismatched required visual view, state, appearance or viewport');
    if (validPlan && value.status === 'provided') for (const item of value.items.filter(item => item?.kind === 'candidate')) {
      const paired = plan.required.some(before => before.kind === 'before' && identity({ ...before, kind: 'candidate' }) === identity(item));
      if (item.baseline !== (paired ? 'existing' : 'new')) errors.push('Candidate baseline differs from the admitted coverage');
    }
  }
  if (['refine', 'propose'].includes(request.stage) && value.status === 'provided' && !value.items.some(item => item?.kind === 'proposal')) errors.push('Visual planning needs a concrete proposed example');
  try { validatePublishable({ 'visual-assessment.json': JSON.stringify(value) }); } catch (error) { errors.push(error.message); }
  return errors;
}

export function validatePng(bytes, viewport) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33 || bytes.length > 2 * 1024 * 1024 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(16) !== viewport.width || bytes.readUInt32BE(20) !== viewport.height) throw Error('Visual evidence must be a bounded PNG matching its viewport');
  return bytes;
}

export async function readVisualFile(root, path, maximum = 2 * 1024 * 1024) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(path) || path.split('/').some(part => !part || ['.', '..', '.git'].includes(part))) throw Error('Unsafe visual evidence path');
  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw Error('Unsafe visual evidence root');
  let parent = root;
  for (const part of path.split('/').slice(0, -1)) {
    parent = join(parent, part);
    const stat = await lstat(parent);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Unsafe visual evidence directory');
  }
  const file = await open(join(root, path), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maximum) throw Error('Visual evidence file exceeds bounds or is not regular');
    const bytes = await file.readFile();
    if (bytes.length !== stat.size) throw Error('Visual evidence changed during collection');
    return bytes;
  } finally { await file.close(); }
}

export async function retainVisualEvidence(request, envelope, output, runDir, { render, candidateTree = null, capture, sourceFiles, candidateFiles, inertMetadata = null } = {}) {
  const value = envelope.result.output?.visualEvidence;
  if (!visualStages.has(request.stage) || request.worker === 'product-change' || value === undefined && !request.visualEvidence) return;
  const errors = validateVisualEvidence(value, request);
  if (errors.length) throw Error(errors.join('\n'));
  const items = [];
  const trusted = request.stage === 'implement' && request.visualEvidence?.schemaVersion === 2 && value.status === 'provided';
  const plan = request.visualEvidence?.requirements;
  if (trusted && (typeof capture !== 'function' || !(candidateFiles instanceof Map) || !(sourceFiles instanceof Map) || !/^[a-f0-9]{40}$/.test(candidateTree ?? ''))) throw Error('Trusted visual capture and rendering inputs are unavailable');
  const capturePolicy = trusted ? { requirementsSha256: sha256(JSON.stringify(plan)), inertMetadata } : undefined;
  await mkdir(join(runDir, 'evidence', 'visual'), { recursive: true });
  for (const item of value.items) {
    let captured, inputSha256;
    if (trusted) {
      const inputs = item.kind === 'before' ? sourceFiles : candidateFiles, inert = item.kind === 'before' ? null : inertMetadata;
      inputSha256 = visualInputIdentity(inputs, inert);
      captured = await capture(inputs, plan.required.find(required => required.id === item.id), plan.server);
      if (inputSha256 !== visualInputIdentity(inputs, inert)) throw Error('Rendering inputs changed after visual capture');
      if (!text(captured?.browser) || captured.url !== `http://product:${plan.server.port}${plan.required.find(required => required.id === item.id).route}`) throw Error('Trusted browser capture did not complete');
    }
    const bytes = validatePng(trusted ? captured.png : item.html === undefined ? await readVisualFile(output, item.path) : await render(item), item.viewport);
    const digest = sha256(bytes), path = `evidence/visual/${digest}.png`;
    await writeFile(join(runDir, path), bytes, { mode: 0o600 });
    const { html, path: originalPath, ...metadata } = item;
    items.push({ ...metadata, path, sha256: digest, bytes: bytes.length, producer: trusted ? 'isolated host browser capture' : html === undefined ? 'agent-declared capture' : 'isolated proposed-design renderer', ...(trusted ? { capture: { inputSha256, browser: captured.browser, url: captured.url } } : {}), ...(html === undefined ? {} : { htmlSha256: sha256(html) }) });
  }
  const receipt = { schemaVersion: 1, repository: request.repository, issue: request.issue, runId: request.runId, workflowRunId: String(request.workflowRunId), attempt: Number(request.attempt), stage: request.stage, sourceRevision: request.sourceRevision, candidateTree, assessmentSha256: sha256(JSON.stringify(value)), ...(capturePolicy ? { capturePolicy } : {}), status: value.status, reason: value.reason, items };
  await writeFile(join(runDir, 'visual-evidence.json'), JSON.stringify(receipt));
  return receipt;
}
