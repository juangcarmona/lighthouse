import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
export const sdk = name => import(new URL(name + '.mjs', process.env.LIGHTHOUSE_TEST_PACKED_SDLC ? pathToFileURL(join(process.env.LIGHTHOUSE_TEST_PACKED_SDLC, 'src/')) : new URL('../../packages/sdlc/src/', import.meta.url)));
const { retainVisualEvidence } = await sdk('visual-evidence');

export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const blob = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
export const source = 'a'.repeat(40), candidate = 'b'.repeat(40);
export const inputFiles = () => new Map([['src/app.css', { mode: '100644', content: Buffer.from('body { color: blue }') }], ['package.json', { mode: '100644', content: Buffer.from('{"private":true}') }]]);
export const tree = files => [...files].map(([path, file]) => ({ path, mode: file.mode, type: 'blob', sha: blob(file.content) }));
export const required = (kind = 'candidate') => ({ id: kind, kind, view: '/items', state: 'empty', route: '/items/', appearance: 'light', themeSelector: 'html', viewport: { width: 320, height: 240 }, steps: [], assertions: [{ selector: 'main' }] });
export const plan = () => ({ server: { command: ['node', 'server.mjs'], port: 4173 }, required: [required('before'), required()] });
export function png(viewport) {
  // Deliberately minimal PNG envelope: deterministic validator fixture, not a browser capture.
  const bytes = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes); bytes.write('IHDR', 12); bytes.writeUInt32BE(viewport.width, 16); bytes.writeUInt32BE(viewport.height, 20); return bytes;
}
export function assessment(requirements) {
  return { schemaVersion: 1, status: 'provided', reason: 'Paired existing view.', items: requirements.required.map(({ id, kind, view, state, viewport, appearance }) => ({ id, kind, view, state, viewport, appearance, path: `visual/${id}.png`, ...(kind === 'before' ? { revision: source } : { baseline: 'existing' }) })) };
}
export async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'lighthouse-visual-test-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const requirements = plan(), request = { repository: 'owner/demo', repositoryId: 7, issue: 18, runId: 'c'.repeat(64), workflowRunId: '700', attempt: 1, stage: 'implement', sourceRevision: source, visualEvidence: { schemaVersion: 2, requirements } };
  const envelope = { result: { output: { visualEvidence: assessment(requirements) } } };
  const before = inputFiles(), files = inputFiles();
  // Docker/browser identity is simulated here; real Chromium is exercised in the gallery.
  const capture = async (_files, item, server) => ({ png: png(item.viewport), browser: 'HeadlessChrome/156.0.0.0', url: `http://product:${server.port}${item.route}` });
  const options = { candidateTree: candidate, sourceFiles: before, candidateFiles: files, capture };
  const retained = await retainVisualEvidence(request, envelope, directory, directory, options);
  const writes = [], state = { tip: 'd'.repeat(40), entries: [], protected: true, available: true, repository: { full_name: request.repository, id: 7, default_branch: 'main' }, finalFiles: files, before };
  const profile = { schemaVersion: 1, profileVersion: 1, repository: request.repository, intake: 'collaborators', requiredChecks: [{ context: 'test', integrationId: 7 }], requiredApprovals: 0, evidenceBranch: 'process/evidence', completion: { publishEvidence: true, postMergeWorkflows: ['verify.yml'] } };
  const api = async (path, method = 'GET', body) => {
    if (method !== 'GET') writes.push({ path, method, body });
    if (!path) return state.repository;
    if (path === `git/commits/${source}`) return { tree: { sha: source } };
    if (path === `git/trees/${source}?recursive=1`) return { tree: tree(state.before) };
    if (path === `git/trees/${candidate}?recursive=1`) return { tree: tree(state.finalFiles) };
    if (path.startsWith('contents/.lighthouse/github.json?')) { if (!state.available) throw Error('Required publication unavailable'); return { content: Buffer.from(JSON.stringify(profile)).toString('base64') }; }
    if (path.startsWith('rules/branches/')) return state.protected ? [{ type: 'deletion', ruleset_source_type: 'Repository', ruleset_id: 1 }, { type: 'non_fast_forward', ruleset_source_type: 'Repository', ruleset_id: 1 }] : [];
    if (path === 'rulesets/1') return { enforcement: 'active', bypass_actors: [] };
    if (path === 'git/ref/heads/process/evidence') return { object: { sha: state.tip } };
    if (path === `git/trees/${state.tip}?recursive=1`) return { sha: state.tip, tree: state.entries };
    if (path === 'git/blobs') return { sha: blob(Buffer.from(body.content, 'base64')) };
    if (path === 'git/trees') { state.next = [...state.entries, ...body.tree]; return { sha: 'e'.repeat(40) }; }
    if (path === 'git/commits') return { sha: 'f'.repeat(40) };
    if (path === 'git/refs/heads/process/evidence') { state.tip = body.sha; state.entries = state.next; return {}; }
    throw Error('Unexpected simulated visual API: ' + path);
  };
  return { directory, request, envelope, before, files, options, retained, api, writes, state };
}
