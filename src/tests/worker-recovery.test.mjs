import test from 'node:test';
import assert from 'node:assert/strict';
import { digest } from '../packages/sdlc/src/host-contract.mjs';
import { dispatchId, dispatchReceiptBody, readDispatchReceipt, loadDispatch, sendDispatch } from '../packages/sdlc/src/stage-dispatch.mjs';
import { recoveryDecision, prepareRecovery, observeRecovery, observeDispatch, reconcileAbandonedReservation, reconcileUnattendedStop, verifyRecoveryOrigin, classifyTechnicalFailure, readFailureEvidence, retryDelayMs, recoveryId, maintenancePath } from '../packages/sdlc/src/worker-recovery.mjs';
import { ownerIssues } from '../packages/sdlc/src/worker-maintenance.mjs';
import { loadProductApplyDispatch, reportProductApplyStop } from '../packages/sdlc/src/issue-actions.mjs';

const repository = 'owner/repo', owner = 'owner', sha = 'a'.repeat(40);
function fixture() {
  const issue = { number: 7, title: 'Task', body: 'Bounded work', state: 'open', user: { login: owner }, labels: [] };
  const request = { schemaVersion: 1, id: dispatchId(repository, '100'), repository, issue: 7, stage: 'implement', routerRunId: '100', routerAttempt: 1, workflowRevision: sha, sourceRevision: sha, ref: 'main', eventName: 'workflow_dispatch', event: { inputs: { issue: '7', stage: 'implement' } }, handoff: false, taskDigest: digest(JSON.stringify({ title: issue.title, body: issue.body, comments: [] })) };
  const actor = { login: owner }, bot = { login: 'github-actions[bot]', type: 'Bot' };
  const parent = { id: 100, run_attempt: 1, path: '.github/workflows/lighthouse-sdlc-router.yml', event: 'workflow_dispatch', actor, triggering_actor: actor, head_sha: sha, head_branch: 'main', repository: { full_name: repository } };
  const maintenance = { ...parent, id: 300, path: maintenancePath, event: 'schedule' };
  const run = { ...parent, id: 200, path: '.github/workflows/lighthouse-sdlc-implement.lock.yml', status: 'completed', conclusion: 'failure', updated_at: new Date(Date.now() - retryDelayMs - 60000).toISOString(), actor: bot, triggering_actor: bot };
  const receipt = { schemaVersion: 1, stage: request.stage, id: request.id, digest: digest(JSON.stringify(request)), routerRunId: '100', routerAttempt: 1, workerRunId: '200', status: 'failed' };
  const comment = { id: 30, user: bot, issue_url: `https://api.github.com/repos/${repository}/issues/7`, body: dispatchReceiptBody(repository, receipt) };
  const jobs = [{ name: 'Authorize and reserve issue', conclusion: 'success' }, { name: 'agent', conclusion: 'failure', started_at: '2020-01-01T00:00:00Z', completed_at: '2020-01-01T00:02:00Z' }, { name: 'Validate, publish and release', conclusion: 'failure', steps: [{ name: 'Recheck authority and publish the validated result', conclusion: 'skipped' }] }];
  const comments = [comment], calls = [], artifacts = new Map([['100', request]]), runs = new Map([['100', parent], ['200', run], ['300', maintenance]]);
  const api = async (path, method = 'GET', body) => {
    calls.push({ path, method, body });
    if (path === '') return { default_branch: 'main' };
    if (path === 'commits/main') return { sha };
    if (path === 'issues/7') return issue;
    if (path.startsWith('contents/.lighthouse/reconciliation/labels.json?')) return null;
    if (path.startsWith('issues/7/comments?')) return comments;
    if (path === 'issues/7/comments' && method === 'POST') { const next = { ...comment, id: 30 + comments.length, body: body.body }; comments.push(next); return next; }
    if (path.startsWith('issues/comments/')) { const c = comments.find(c => c.id === Number(path.split('/')[2])); if (method === 'PATCH') c.body = body.body; return c; }
    if (path.endsWith('/jobs?per_page=100')) return { total_count: jobs.length, jobs };
    if (path.startsWith('actions/runs/')) return runs.get(path.split('/')[2]);
    if (path.includes('/runs?')) return { total_count: 0, workflow_runs: [] };
    if (path.endsWith('/dispatches')) return null;
    if (path.startsWith('issues/7/events?')) return [];
    if (path === 'issues/7/labels' && method === 'POST') return [];
    throw Error(`Unexpected ${method} ${path}`);
  };
  const readArtifact = async (_api, _repo, id) => artifacts.get(String(id));
  return { issue, request, parent, maintenance, run, receipt, comment, jobs, comments, calls, api, readArtifact, artifacts, runs };
}
const decide = (f, overrides = {}) => recoveryDecision({ ...f, owner, revision: sha, workflowRevision: sha, ...overrides });

test('read-only observation reports a stalled worker without waiting for or changing its execution', async () => {
  const f = fixture();
  f.run.status = 'in_progress'; f.run.updated_at = '2020-01-01T00:00:00Z';
  const observations = await observeRecovery(f.api, repository, owner, 7, Date.now(), f.readArtifact);
  assert.equal(observations[0].state, 'stalled');
  assert.equal(observations[0].code, 'worker-stalled');
  assert.equal(f.calls.every(call => call.method === 'GET'), true);
  assert.equal(observations[0].dispatch, undefined);
});

test('read-only observation preserves an unconfirmed dispatch for operator inspection', async () => {
  const f = fixture();
  f.receipt.workerRunId = null;
  f.comment.body = dispatchReceiptBody(repository, f.receipt);
  const observations = await observeRecovery(f.api, repository, owner, 7, Date.now(), f.readArtifact);
  assert.equal(observations[0].code, 'dispatch-unconfirmed');
  assert.equal(f.calls.every(call => call.method === 'GET'), true);
});

test('invalid historical receipt stays uncertain alongside valid observations and cannot authenticate recovery', async () => {
  const f = fixture();
  f.comments.push({ ...f.comment, id: 31 });
  f.comment.body = dispatchReceiptBody('owner/old-name', { ...f.receipt, id: dispatchId('owner/old-name', '100') });
  const rows = await observeRecovery(f.api, repository, owner, 7, Date.now(), f.readArtifact);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].state, 'uncertain'); assert.equal(rows[0].code, 'receipt-invalid');
  assert.equal(rows[0].requestCommentId, 30); assert.equal(rows[0].observedRunId, '200');
  assert.equal(rows[1].runId, '200');
  await assert.rejects(prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact), /Invalid dispatch receipt/);
  assert.equal(f.calls.every(c => c.method === 'GET'), true);
});

test('recovery rejects an incomplete job inventory before it can infer a safe retry', async () => {
  const f = fixture();
  const incomplete = async (path, ...rest) => path.endsWith('/jobs?per_page=100') ? { total_count: f.jobs.length + 1, jobs: f.jobs } : f.api(path, ...rest);
  await assert.rejects(prepareRecovery(incomplete, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact), /job inventory is incomplete/);
  assert.equal(f.calls.some(call => call.method !== 'GET'), false);
});

function deletedWorkflowFixture(status = 422) {
  const f = fixture();
  f.request.ref = f.parent.head_branch = f.run.head_branch = 'feature/retired';
  f.receipt.digest = digest(JSON.stringify(f.request));
  f.comment.body = dispatchReceiptBody(repository, f.receipt);
  const missing = Object.assign(Error('Commit ref unavailable'), { status });
  const api = async (path, ...args) => {
    if (path === 'commits/feature%2Fretired') { f.calls.push({ path, method: args[0] ?? 'GET' }); throw missing; }
    if (/^git\/matching-refs\/(heads|tags)\/feature%2Fretired/.test(path)) { f.calls.push({ path, method: args[0] ?? 'GET' }); return []; }
    return f.api(path, ...args);
  };
  return { ...f, api, missing };
}

test('a deleted workflow ref preserves authenticated history and blocks every recovery effect', async () => {
  for (const status of [404, 422]) {
    const f = deletedWorkflowFixture(status);
    const historical = await loadDispatch(f.api, repository, owner, 7, 30, f.run, f.readArtifact);
    assert.equal(historical.request.workflowRevision, sha);
    const [observation] = await observeRecovery(f.api, repository, owner, 7, Date.now(), f.readArtifact);
    assert.equal(observation.state, 'blocked');
    assert.equal(observation.code, 'workflow-ref-missing');
    assert.equal(observation.runId, '200');
    assert.equal(observation.rootId, f.request.id);
    assert.equal(observation.workflowRef, 'feature/retired');
    assert.equal(observation.expectedWorkflowRevision, sha);
    assert.equal(observation.requestDigest, f.receipt.digest);
    assert.equal(observation.requestCommentId, 30);
    assert.equal(observation.refLookupStatus, status);
    assert.match(observation.nextAction, /Maintainer:.*fresh owner request/);
    assert.equal(observation.dispatch, undefined);
    const before = JSON.stringify(f.comments);
    for (let duplicate = 0; duplicate < 2; duplicate++) {
      const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
      assert.equal(result.request, undefined);
      assert.equal(result.observations[0].code, 'workflow-ref-missing');
    }
    assert.equal(JSON.stringify(f.comments), before);
    assert.equal(f.calls.every(c => c.method === 'GET'), true);
  }
});

test('missing-ref classification requires positive bounded head and tag inventories', async () => {
  for (const scenario of ['present-head', 'present-tag', 'permission', 'network', 'malformed', 'truncated']) {
    const f = deletedWorkflowFixture();
    const api = async (path, ...rest) => {
      if (path.startsWith('git/matching-refs/')) {
        if (scenario === 'permission') throw Object.assign(Error('Denied'), { status: 403 });
        if (scenario === 'network') throw Error('Network unavailable');
        if (scenario === 'malformed') return { message: 'Not a reference inventory' };
        if (scenario === 'truncated') return Array.from({ length: 100 }, () => ({ ref: 'refs/heads/feature/retired-child' }));
        if (scenario === 'present-head' && path.includes('/heads/')) return [{ ref: 'refs/heads/feature/retired' }];
        if (scenario === 'present-tag' && path.includes('/tags/')) return [{ ref: 'refs/tags/feature/retired' }];
      }
      return f.api(path, ...rest);
    };
    await assert.rejects(observeRecovery(api, repository, owner, 7, Date.now(), f.readArtifact), undefined, scenario);
    assert.equal(f.calls.every(c => c.method === 'GET'), true);
  }
  for (const status of [400, 401, 403, 429, 500, undefined]) {
    const f = deletedWorkflowFixture(); let inventories = 0;
    const error = Object.assign(Error('Lookup failed'), status === undefined ? {} : { status });
    const api = async (path, ...rest) => {
      if (path === 'commits/feature%2Fretired') throw error;
      if (path.startsWith('git/matching-refs/')) inventories++;
      return f.api(path, ...rest);
    };
    await assert.rejects(observeRecovery(api, repository, owner, 7, Date.now(), f.readArtifact), e => e === error);
    assert.equal(inventories, 0);
  }
});

test('a deleted workflow ref leaves a retained retry historical but denies a fresh claim', async () => {
  const f = deletedWorkflowFixture();
  const live = (path, ...args) => path === 'commits/feature%2Fretired' ? { sha } : f.api(path, ...args);
  const retry = await prepareRecovery(live, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.ok(retry.request);
  f.artifacts.set('300', retry.request);
  const worker = { ...f.run, id: 400 };
  const retained = await loadDispatch(f.api, repository, owner, 7, retry.commentId, worker, f.readArtifact);
  const writes = f.calls.filter(c => c.method !== 'GET').length;
  await verifyRecoveryOrigin(f.api, repository, owner, retained, f.maintenance, f.readArtifact, 0, false);
  await assert.rejects(verifyRecoveryOrigin(f.api, repository, owner, retained, f.maintenance, f.readArtifact, 0, true), e => e === f.missing);
  assert.equal(f.calls.filter(c => c.method !== 'GET').length, writes);
});

test('one missing workflow ref does not abort observation of the remaining batch', async () => {
  const retired = deletedWorkflowFixture(), current = fixture();
  current.issue.number = current.request.issue = 8;
  current.request.event.inputs.issue = '8';
  current.comment.issue_url = `https://api.github.com/repos/${repository}/issues/8`;
  current.receipt.digest = digest(JSON.stringify(current.request));
  current.comment.body = dispatchReceiptBody(repository, current.receipt);
  const api = async (path, ...args) => current.api(path.replace(/^issues\/8(?=\/|$)/, 'issues/7'), ...args);
  const results = [];
  for (const [client, number, artifact] of [[retired.api, 7, retired.readArtifact], [api, 8, current.readArtifact]]) {
    results.push(...await observeRecovery(client, repository, owner, number, Date.now(), artifact));
  }
  assert.deepEqual(results.map(o => [o.issue, o.state]), [[7, 'blocked'], [8, 'retryable']]);
  assert.equal([...retired.calls, ...current.calls].every(c => c.method === 'GET'), true);
});

test('abandoned reservation cleanup requires matching execution evidence and an unchanged bot label event', async () => {
  for (const scenario of ['valid', 'human-label', 'newer-dispatch', 'unknown-publication', 'missing-snapshot', 'owner-hold', 'event-changed', 'missing-event-id', 'agent-succeeded', 'existing-notice']) {
    const f = fixture();
    f.issue.labels = [{ name: 'agent-working' }];
    f.run.run_started_at = '2020-01-01T00:00:00Z'; f.run.updated_at = '2020-01-01T00:10:00Z';
    const event = { id: 80, event: 'labeled', label: { name: 'agent-working' }, actor: { login: 'github-actions[bot]', type: 'Bot' }, created_at: '2020-01-01T00:05:00Z' };
    if (scenario === 'human-label') event.actor = { login: owner, type: 'User' };
    if (scenario === 'missing-event-id') delete event.id;
    if (scenario === 'unknown-publication') f.jobs[2].steps[0].conclusion = 'failure';
    if (scenario === 'agent-succeeded') f.jobs[1].conclusion = 'success';
    if (scenario === 'owner-hold') f.issue.labels.push({ name: 'human-working' });
    if (scenario === 'existing-notice') f.comments.push({ ...f.comment, id: 31, body: '<!-- lighthouse-stop:200:1 -->' });
    if (scenario === 'newer-dispatch') {
      const next = { ...f.receipt, id: dispatchId(repository, '101'), routerRunId: '101' };
      f.comments.push({ ...f.comment, id: 31, body: dispatchReceiptBody(repository, next) });
    }
    const snapshot = { runId: digest(`${repository}:7:implement:200:1`), issue: 7, stage: 'implement', workflowRunId: '200', sourceRevision: sha, workflowRevision: sha, taskDigest: f.request.taskDigest, dispatch: { commentId: 30, requestId: f.request.id, digest: f.receipt.digest } };
    // This recovery only handles read-only stages; use the corresponding authenticated triage identity.
    f.request.stage = 'triage'; f.request.id = dispatchId(repository, '100', 'triage'); f.receipt.stage = 'triage'; f.receipt.id = f.request.id; f.receipt.digest = digest(JSON.stringify(f.request));
    f.run.path = '.github/workflows/lighthouse-sdlc-triage.lock.yml'; f.comment.body = dispatchReceiptBody(repository, f.receipt);
    f.jobs[2].steps[0].name = 'Recheck authority and publish';
    snapshot.runId = digest(`${repository}:7:triage:200:1`); snapshot.stage = 'triage'; snapshot.dispatch.requestId = f.request.id; snapshot.dispatch.digest = f.receipt.digest;
    let removed = false, eventReads = 0;
    const api = async (path, method = 'GET', body) => {
      if (path.startsWith('issues/7/events?')) { eventReads++; return scenario === 'event-changed' && eventReads > 1 ? [event, { ...event, id: 81, actor: { login: owner, type: 'User' } }] : [event]; }
      if (path === 'issues/7/labels/agent-working' && method === 'DELETE') { removed = true; return; }
      return f.api(path, method, body);
    };
    const readArtifact = async (apiArg, repoArg, runId, name, file) => name === 'lighthouse-input-7-1' ? scenario === 'missing-snapshot' ? Promise.reject(Error('expired')) : snapshot : f.readArtifact(apiArg, repoArg, runId, name, file);
    const observation = await observeDispatch(api, repository, owner, f.comment, f.issue, f.comments, Date.now(), readArtifact);
    const released = await reconcileAbandonedReservation(api, repository, owner, f.issue, f.comments, observation, readArtifact);
    assert.equal(released, scenario === 'valid', scenario);
    assert.equal(removed, scenario === 'valid', scenario);
  }
});

test('maintenance releases an authenticated abandoned reservation and publishes its failure without retrying', async () => {
  const f = fixture(); f.issue.labels = [{ name: 'agent-working' }];
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine'); f.receipt.stage = 'refine'; f.receipt.id = f.request.id; f.receipt.digest = digest(JSON.stringify(f.request));
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml'; f.comment.body = dispatchReceiptBody(repository, f.receipt);
  f.run.run_started_at = '2020-01-01T00:00:00Z'; f.run.updated_at = '2020-01-01T00:10:00Z';
  const event = { id: 80, event: 'labeled', label: { name: 'agent-working' }, actor: { login: 'github-actions[bot]', type: 'Bot' }, created_at: '2020-01-01T00:05:00Z' };
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', sourceRevision: sha, workflowRevision: sha, taskDigest: f.request.taskDigest, dispatch: { commentId: 30, requestId: f.request.id, digest: f.receipt.digest } };
  const api = async (path, method = 'GET', body) => {
    if (path.startsWith('issues/7/events?')) return [event];
    if (path === 'issues/7/labels/agent-working' && method === 'DELETE') return;
    return f.api(path, method, body);
  };
  const readArtifact = async (apiArg, repoArg, runId, name, file) => name === 'lighthouse-input-7-1' ? snapshot : f.readArtifact(apiArg, repoArg, runId, name, file);
  const result = await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(result.observations[0].code, 'reservation-released');
  assert.equal(result.request, undefined);
  assert.equal(f.issue.labels.some(label => label.name === 'agent-working'), false);
  assert.match(f.comments.at(-1).body, /agent execution failed/);
});

test('maintenance restores the failure notice if publication fails after releasing the reservation', async () => {
  const f = fixture(); f.issue.labels = [{ name: 'agent-working' }];
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine'); f.receipt.stage = 'refine'; f.receipt.id = f.request.id; f.receipt.digest = digest(JSON.stringify(f.request));
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml'; f.comment.body = dispatchReceiptBody(repository, f.receipt);
  f.run.run_started_at = '2020-01-01T00:00:00Z'; f.run.updated_at = '2020-01-01T00:10:00Z';
  const event = { id: 80, event: 'labeled', label: { name: 'agent-working' }, actor: { login: 'github-actions[bot]', type: 'Bot' }, created_at: '2020-01-01T00:05:00Z' };
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', sourceRevision: sha, workflowRevision: sha, taskDigest: f.request.taskDigest, dispatch: { commentId: 30, requestId: f.request.id, digest: f.receipt.digest } };
  let fail = true;
  const api = async (path, method = 'GET', body) => {
    if (path.startsWith('issues/7/events?')) return [event];
    if (path === 'issues/7/labels/agent-working' && method === 'DELETE') return;
    if (path === 'issues/7/comments' && method === 'POST' && fail) { fail = false; throw Error('comment interrupted'); }
    return f.api(path, method, body);
  };
  const readArtifact = async (apiArg, repoArg, runId, name, file) => name === 'lighthouse-input-7-1' ? snapshot : f.readArtifact(apiArg, repoArg, runId, name, file);
  await assert.rejects(prepareRecovery(api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact), /comment interrupted/);
  assert.equal(f.issue.labels.length, 0);
  await prepareRecovery(api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.equal(f.comments.filter(comment => comment.body.includes('<!-- lighthouse-stop:200:1 -->')).length, 1);
});

test('dispatch and reconciliation share the worker lease while reporting remains independent', async () => {
  const { readFile } = await import('node:fs/promises');
  const workflowRoot = new URL('../packages/sdlc/workflows/', import.meta.url);
  const router = await readFile(new URL('lighthouse-sdlc-router.yml', workflowRoot), 'utf8');
  const maintenance = await readFile(new URL('lighthouse-worker-maintenance.yml', workflowRoot), 'utf8');
  const worker = await readFile(new URL('lighthouse-sdlc-refine.lock.yml', workflowRoot), 'utf8');
  assert.match(router, /group: lighthouse-issue-\$\{\{ needs\.route\.outputs\.epic_parent \|\| needs\.route\.outputs\.issue \}\}/);
  assert.match(maintenance, /group: lighthouse-issue-\$\{\{ matrix\.issue \}\}/);
  assert.match(worker, /lighthouse-epic-child-\{0\}.*lighthouse-issue-\{0\}/);
  assert.match(worker, /lighthouse-issue-\{0\}.*lighthouse-prepare-\{0\}/);
  assert.match(worker, /lighthouse-issue-\{0\}.*lighthouse-publish-\{0\}/);
  assert.match(maintenance, /needs: \[scan, observe\]/);
  assert.doesNotMatch(maintenance.slice(maintenance.indexOf('  observe:'), maintenance.indexOf('  reconcile:')), /concurrency:/);
});

test('recovery separates confirmed safe failure from human decisions, effects and cancellation', () => {
  const f = fixture(); assert.equal(decide(f).state, 'retryable');
  for (const [patch, state] of [
    [{ receipt: { ...f.receipt, status: 'waiting' } }, 'waiting-human'],
    [{ receipt: { ...f.receipt, status: 'blocked' } }, 'blocked'],
    [{ receipt: { ...f.receipt, status: 'completed' }, run: { ...f.run, conclusion: 'success' } }, 'succeeded'],
    [{ run: { ...f.run, status: 'in_progress' } }, 'active'],
    [{ run: { ...f.run, status: 'queued', updated_at: '2020-01-01T00:00:00Z' } }, 'stalled'],
    [{ run: { ...f.run, conclusion: 'cancelled' } }, 'uncertain'],
    [{ run: { ...f.run, run_attempt: 2 } }, 'uncertain'],
    [{ jobs: f.jobs.slice(0, 2) }, 'uncertain'],
    [{ jobs: f.jobs.map(j => j.steps ? { ...j, steps: [{ name: j.steps[0].name, conclusion: 'failure' }] } : j) }, 'uncertain'],
    [{ revision: 'b'.repeat(40) }, 'blocked'],
    [{ workflowRevision: 'b'.repeat(40) }, 'blocked'],
    [{ issue: { ...f.issue, body: 'Changed' } }, 'blocked'],
    [{ issue: { ...f.issue, labels: [{ name: 'agent-working' }] } }, 'blocked'],
    [{ issue: { ...f.issue, labels: [{ name: 'future' }] } }, 'blocked'],
    [{ request: { ...f.request, stage: 'integrate' } }, 'uncertain'],
  ]) assert.equal(decide(f, patch).state, state, JSON.stringify(patch));
});

test('maintenance reports an interrupted unattended run without releasing its reservation or duplicating the handoff', async () => {
  const f = fixture(), runId = '402', route = 'ff';
  const marker = digest(JSON.stringify({ repository, issue: 7, route, run: runId }));
  f.issue.labels = [{ name: 'agent-working' }];
  f.comments.splice(0, f.comments.length, { id: 40, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `## Working · ff\n\n[Execution](https://github.com/${repository}/actions/runs/${runId}).\n\n<!-- lighthouse-unattended:${marker} -->` });
  f.runs.set(runId, { ...f.parent, id: Number(runId), path: '.github/workflows/lighthouse-sdlc-unattended.yml', display_title: 'ff #7 · owner', status: 'completed', conclusion: 'cancelled' });
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, f.comments), 'restored');
  assert.match(f.comments.at(-1).body, /^## Cancelled · ff/);
  assert.match(f.comments.at(-1).body, /terminal handoff is missing/);
  assert.match(f.comments.at(-1).body, /Publication and integration effects have not been confirmed/);
  assert.match(f.comments.at(-1).body, /reservation remains/);
  assert.equal(f.issue.labels[0].name, 'agent-working');
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, f.comments), 'not-applicable');
  assert.equal(f.calls.filter(c => c.path === 'issues/7/comments' && c.method === 'POST').length, 1);
});

test('maintenance distinguishes a failed unattended run from an unknown publication', async () => {
  const f = fixture(), runId = '402', route = 'ff';
  const marker = digest(JSON.stringify({ repository, issue: 7, route, run: runId }));
  f.comments.splice(0, f.comments.length, { id: 40, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `## Working · ff\n\n[Execution](https://github.com/${repository}/actions/runs/${runId}).\n\n<!-- lighthouse-unattended:${marker} -->` });
  f.runs.set(runId, { ...f.parent, id: Number(runId), path: '.github/workflows/lighthouse-sdlc-unattended.yml', display_title: 'ff #7 · owner', status: 'completed', conclusion: 'failure' });
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, f.comments), 'restored');
  assert.match(f.comments.at(-1).body, /^## Execution failed · ff/);
  assert.match(f.comments.at(-1).body, /Publication and integration effects have not been confirmed/);
});

test('maintenance reports a successful unattended run with a missing terminal handoff as uncertain', async () => {
  const f = fixture(), runId = '402', route = 'ff';
  const marker = digest(JSON.stringify({ repository, issue: 7, route, run: runId }));
  f.comments.splice(0, f.comments.length, { id: 40, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `## Working · ff\n\n[Execution](https://github.com/${repository}/actions/runs/${runId}).\n\n<!-- lighthouse-unattended:${marker} -->` });
  f.runs.set(runId, { ...f.parent, id: Number(runId), path: '.github/workflows/lighthouse-sdlc-unattended.yml', display_title: 'ff #7 · owner', status: 'completed', conclusion: 'success' });
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, f.comments), 'restored');
  assert.match(f.comments.at(-1).body, /^## Execution status unknown · ff/);
  assert.match(f.comments.at(-1).body, /execution ended success/);
  assert.match(f.comments.at(-1).body, /Publication and integration effects have not been confirmed/);
});

test('unattended recovery rejects spoofed or superseded attempts', async () => {
  const f = fixture(), runId = '402', route = 'ff';
  const marker = digest(JSON.stringify({ repository, issue: 7, route, run: runId }));
  f.comments.splice(0, f.comments.length, { id: 40, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `## Working · ff\n\n[Execution](https://github.com/${repository}/actions/runs/${runId}).\n\n<!-- lighthouse-unattended:${marker} -->` });
  const run = { ...f.parent, id: Number(runId), path: '.github/workflows/lighthouse-sdlc-unattended.yml', display_title: 'ff #7 · owner', status: 'completed', conclusion: 'failure' };
  f.runs.set(runId, { ...run, actor: { login: 'attacker' } });
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, f.comments), 'uncertain');
  f.runs.set(runId, run);
  const snapshot = [...f.comments];
  f.comments.push({ id: 41, user: { login: 'github-actions[bot]', type: 'Bot' }, body: '<!-- lighthouse-dispatch:new -->' });
  assert.equal(await reconcileUnattendedStop(f.api, repository, owner, f.issue, snapshot), 'uncertain');
  assert.equal(f.calls.filter(c => c.path === 'issues/7/comments' && c.method === 'POST').length, 0);
});

test('a newer unattended attempt prevents retrying an older failed worker', async () => {
  const f = fixture(), runId = '402', route = 'ff';
  const marker = digest(JSON.stringify({ repository, issue: 7, route, run: runId }));
  f.comments.push({ id: 40, user: { login: 'github-actions[bot]', type: 'Bot' }, body: `## Working · ff\n\n[Execution](https://github.com/${repository}/actions/runs/${runId}).\n\n<!-- lighthouse-unattended:${marker} -->` });
  f.runs.set(runId, { ...f.parent, id: Number(runId), path: '.github/workflows/lighthouse-sdlc-unattended.yml', display_title: 'ff #7 · owner', status: 'completed', conclusion: 'failure' });
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(result.request, undefined);
  assert.deepEqual(result.observations, []);
  assert.equal(f.comments.filter(c => c.body.includes('<!-- lighthouse-dispatch:')).length, 1);
});

test('retry delay and finite budget are enforced with an explicit next decision', () => {
  const f = fixture(), ended = Date.parse(f.run.updated_at);
  assert.equal(decide(f, { now: ended + retryDelayMs - 1 }).state, 'delayed');
  assert.equal(decide(f, { now: ended + retryDelayMs }).state, 'retryable');
  const exhausted = decide(f, { request: { ...f.request, recovery: { rootId: f.request.id, attempt: 2 } } });
  assert.equal(exhausted.state, 'exhausted'); assert.match(exhausted.nextAction, /owner decision/);
});

test('maintenance records one retry before sending and never resends a lost response', async () => {
  const f = fixture();
  assert.equal((await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact)).request, undefined);
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(result.request.id, recoveryId(repository, f.request.id, 1));
  assert.equal(result.request.recovery.previousComment, 30);
  assert.equal(f.calls.filter(c => c.path.endsWith('/dispatches')).length, 0);
  await assert.rejects(sendDispatch(async (...args) => { const r = await f.api(...args); if (args[0].endsWith('/dispatches')) throw Error('Response lost'); return r; }, repository, result.request, result.commentId), /Response lost/);
  const repeat = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(repeat.request, undefined); assert.equal(repeat.observations.at(-1).state, 'uncertain');
  assert.equal(f.calls.filter(c => c.path.endsWith('/dispatches')).length, 1);
});

test('retry admission authenticates original authority and rechecks freshness before claiming', async () => {
  const f = fixture();
  const retry = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  f.artifacts.set('300', retry.request);
  const worker = { ...f.run, id: 201 };
  const loaded = await loadDispatch(f.api, repository, owner, 7, retry.commentId, worker, f.readArtifact);
  await verifyRecoveryOrigin(f.api, repository, owner, loaded, f.maintenance, f.readArtifact, 0, true);
  f.issue.body = 'Owner changed the task';
  await assert.rejects(verifyRecoveryOrigin(f.api, repository, owner, loaded, f.maintenance, f.readArtifact, 0, true), /authority-changed/);
  // Historical authentication remains possible after the work item changes.
  await loadDispatch(f.api, repository, owner, 7, retry.commentId, worker, f.readArtifact);
  const altered = { ...retry.request, autoImplement: true };
  f.artifacts.set('300', altered);
  const c = f.comments.at(-1), receipt = readDispatchReceipt(c, repository, 7);
  c.body = dispatchReceiptBody(repository, { ...receipt, digest: digest(JSON.stringify(altered)) });
  await assert.rejects(loadDispatch(f.api, repository, owner, 7, retry.commentId, worker, f.readArtifact), /original authorization/);
});

test('missing original artifacts and spoofed receipts fail closed', async () => {
  const f = fixture(); f.comment.user = { login: 'outsider', type: 'User' };
  await assert.rejects(loadDispatch(f.api, repository, owner, 7, 30, f.run, f.readArtifact), /Untrusted/);
  f.comment.user = { login: 'github-actions[bot]', type: 'Bot' };
  const expired = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), async () => { throw Error('Expired artifact'); });
  assert.equal(expired.observations[0].code, 'dispatch-origin-unavailable');
  assert.equal(expired.request, undefined);
});

async function failedRetries(f, count) {
  const results = [];
  for (let attempt = 1; attempt <= count; attempt++) {
    const parent = { ...f.maintenance, id: 299 + attempt };
    f.runs.set(String(parent.id), parent);
    const result = await prepareRecovery(f.api, repository, owner, 7, parent, true, Date.now(), f.readArtifact);
    results.push(result);
    if (!result.request) break;
    f.artifacts.set(String(parent.id), result.request);
    const run = { ...f.run, id: 200 + attempt };
    f.runs.set(String(run.id), run);
    const comment = f.comments.at(-1), receipt = readDispatchReceipt(comment, repository, 7);
    comment.body = dispatchReceiptBody(repository, { ...receipt, workerRunId: String(run.id), status: 'failed' });
  }
  return results;
}

test('the default consecutive-failure budget stops recovery after one failed retry', async () => {
  const f = fixture();
  const [first, second] = await failedRetries(f, 2);
  assert.equal(first.request.recovery.attempt, 1);
  assert.equal(second.request, undefined);
  assert.ok(f.calls.some(call => call.path === 'issues/7/labels' && call.body.labels.includes('lighthouse:budget-exceeded')));
});

test('a newer request supersedes older failures and two linked retries exhaust the budget', async t => {
  // Isolate recovery's own two-retry limit from the dispatch cost budget.
  const previous = process.env.LIGHTHOUSE_CONSECUTIVE_FAILURES;
  process.env.LIGHTHOUSE_CONSECUTIVE_FAILURES = '3';
  t.after(() => { if (previous === undefined) delete process.env.LIGHTHOUSE_CONSECUTIVE_FAILURES; else process.env.LIGHTHOUSE_CONSECUTIVE_FAILURES = previous; });
  const f = fixture();
  for (let attempt = 1; attempt <= 2; attempt++) {
    const parent = { ...f.maintenance, id: 299 + attempt };
    f.runs.set(String(parent.id), parent);
    const result = await prepareRecovery(f.api, repository, owner, 7, parent, true, Date.now(), f.readArtifact);
    assert.equal(result.request.recovery.attempt, attempt);
    f.artifacts.set(String(parent.id), result.request);
    const run = { ...f.run, id: 200 + attempt };
    f.runs.set(String(run.id), run);
    const comment = f.comments.at(-1), receipt = readDispatchReceipt(comment, repository, 7);
    comment.body = dispatchReceiptBody(repository, { ...receipt, workerRunId: String(run.id), status: 'failed' });
    await loadDispatch(f.api, repository, owner, 7, comment.id, run, f.readArtifact);
  }
  const exhausted = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(exhausted.request, undefined); assert.equal(exhausted.observations.at(-1).state, 'exhausted');
  const current = fixture();
  const fresh = { ...current.request, id: dispatchId(repository, '101'), routerRunId: '101' };
  current.artifacts.set('101', fresh); current.runs.set('101', { ...current.parent, id: 101 });
  current.runs.set('201', { ...current.run, id: 201, conclusion: 'success' });
  current.comments.push({ ...current.comment, id: 31, body: dispatchReceiptBody(repository, { ...current.receipt, id: fresh.id, routerRunId: '101', digest: digest(JSON.stringify(fresh)), workerRunId: '201', status: 'completed' }) });
  assert.equal((await prepareRecovery(current.api, repository, owner, 7, current.maintenance, true, Date.now(), current.readArtifact)).request, undefined);
});

test('maintenance scan selects bounded owner issues and excludes bot reports and PRs', async () => {
  assert.deepEqual(await ownerIssues(async () => [{ number: 1, user: { login: owner } }, { number: 2, user: { login: 'github-actions[bot]' } }, { number: 3, user: { login: owner }, pull_request: {} }], owner), [1]);
  await assert.rejects(ownerIssues(async () => Array.from({ length: 100 }, (_, i) => ({ number: i + 1, user: { login: owner } })), owner), /bounds/);
});

test('maintenance reconciles a missing terminal handoff before any authorized retry', async () => {
  const f = fixture();
  const first = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
  assert.equal(first.request, undefined);
  assert.match(f.comments.at(-1).body, /Execution failed · implement/);
  assert.match(f.comments.at(-1).body, /label is not adopted or available/);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
  assert.equal(f.comments.length, count);
});

test('maintenance restores a missing authenticated refinement handoff only while its state remains current', async () => {
  const f = fixture();
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml'; f.run.conclusion = 'success';
  f.jobs[1].conclusion = 'success'; f.jobs[2].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'success';
  f.issue.labels = [{ name: 'ready' }];
  const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'completed' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'passed', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.match(f.comments.at(-1).body, /Stage completed · refine/);
  assert.match(f.comments.at(-1).body, /Owner: review the refinement/);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.equal(f.comments.length, count);
  f.comments.pop();
  receipt.status = 'waiting'; f.comment.body = dispatchReceiptBody(repository, receipt);
  envelope.result.status = 'blocked'; envelope.result.output = { handoff: { question: 'May the fixture be used?' } };
  envelope.effect.body = 'The refinement needs an answer.';
  f.issue.labels = [{ name: 'needs-info' }];
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.match(f.comments.at(-1).body, /Owner: May the fixture be used\? Reply here/);
  f.comments.pop(); f.issue.labels = [];
  const changed = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.equal(f.comments.length, 1);
  assert.equal(changed.observations[0].code, 'handoff-unconfirmed');
});

test('maintenance reports failed preparation without claiming the agent started', async () => {
  const f = fixture();
  f.jobs[0].conclusion = 'failure';
  f.jobs[1].conclusion = 'skipped';
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
  assert.match(f.comments.at(-1).body, /Preparation failed before the agent started/);
});

test('maintenance distinguishes timeouts and cancellation before and during publication', async () => {
  for (const scenario of ['agent-timeout', 'activation-timeout', 'pre-agent-cancelled', 'agent-cancelled-no-publication', 'publication-cancelled', 'publication-skipped', 'publication-missing']) {
    const f = fixture();
    if (scenario === 'agent-timeout') f.jobs[1].conclusion = 'timed_out';
    if (scenario === 'activation-timeout') { f.jobs.splice(1, 0, { name: 'activation', conclusion: 'timed_out' }); f.jobs[2].conclusion = 'skipped'; }
    if (scenario === 'pre-agent-cancelled') { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'skipped'; }
    if (scenario === 'agent-cancelled-no-publication') { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'cancelled'; f.jobs.splice(2, 1); }
    if (scenario === 'publication-cancelled') { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'cancelled'; }
    if (scenario === 'publication-skipped') { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'success'; f.jobs[2].conclusion = 'skipped'; f.jobs[2].steps = []; }
    if (scenario === 'publication-missing') { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'success'; f.jobs.splice(2, 1); }
    await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
    const body = f.comments.at(-1).body;
    if (scenario === 'agent-timeout') assert.match(body, /agent execution failed/);
    if (scenario === 'activation-timeout') assert.match(body, /environment failed before the agent started/);
    if (scenario === 'pre-agent-cancelled') assert.match(body, /cancelled before the agent started/);
    if (scenario === 'agent-cancelled-no-publication') assert.match(body, /execution was cancelled before a validated result/);
    if (['publication-cancelled', 'publication-skipped', 'publication-missing'].includes(scenario)) assert.match(body, /effects and final result are not confirmed/);
  }
});

test('product worker recovery observes its own publication job', async () => {
  for (const scenario of ['cancelled-before-publication', 'cancelled-during-publication', 'published', 'cleanup-failed']) {
    const f = fixture();
    f.request.stage = 'propose'; f.request.worker = 'product-change'; f.request.id = dispatchId(repository, '100', 'propose');
    f.request.event.inputs = { issue: '7', stage: 'propose', workflow: 'product-change' };
    f.run.path = '.github/workflows/lighthouse-sdlc-product-change.lock.yml';
    f.run.conclusion = 'cancelled';
    f.receipt = { ...f.receipt, stage: 'propose', worker: 'product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'running' };
    f.comment.body = dispatchReceiptBody(repository, f.receipt);
    f.jobs.splice(0, f.jobs.length, { name: 'Authenticate and checkpoint the idea', conclusion: 'success' }, { name: 'agent', conclusion: scenario === 'cancelled-before-publication' ? 'cancelled' : 'success' });
    if (scenario !== 'cancelled-before-publication') f.jobs.push({ name: 'Validate and publish the product candidate', conclusion: scenario === 'published' ? 'success' : 'cancelled', steps: [{ name: 'Recheck authority and publish the candidate', conclusion: scenario === 'cancelled-during-publication' ? 'cancelled' : 'success' }, ...(scenario === 'cleanup-failed' ? [{ name: 'Release the execution reservation', conclusion: 'failure' }] : [])] });
    const observed = await observeDispatch(f.api, repository, owner, f.comment, f.issue, f.comments, Date.now(), f.readArtifact);
    assert.equal(observed.stop?.observation ?? null, scenario === 'cancelled-before-publication' ? 'cancelled' : scenario === 'cancelled-during-publication' ? 'publication-unknown' : scenario === 'cleanup-failed' ? 'cleanup-failure' : null, scenario);
  }
});

test('maintenance retains an authenticated issue answer in the recovered failure notice', async () => {
  const f = fixture();
  f.request.eventName = 'issue_comment';
  f.request.event = { action: 'created', issue: { number: 7 }, comment: { body: 'Yes', user: { login: owner, type: 'User' } } };
  f.parent.event = 'issue_comment';
  f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, digest: digest(JSON.stringify(f.request)) });
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
  assert.match(f.comments.at(-1).body, /recorded answer remains available/);
});

test('maintenance reports uncertain publication without retrying or duplicating the notice', async () => {
  const f = fixture();
  f.jobs[1].conclusion = 'success';
  f.jobs[2].steps[0].conclusion = 'failure';
  const first = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(first.request, undefined);
  assert.match(f.comments.at(-1).body, /effects and final result are not confirmed/);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(f.comments.length, count);
});

test('maintenance reports failed cleanup without changing a published stage result', async () => {
  const f = fixture();
  f.receipt.status = 'completed';
  f.comment.body = dispatchReceiptBody(repository, f.receipt);
  f.issue.labels = [{ name: 'agent-working' }];
  f.jobs[1].conclusion = 'success';
  f.jobs[2].steps = [
    { name: 'Recheck authority and publish the validated result', conclusion: 'success' },
    { name: 'Release the issue reservation', conclusion: 'failure' },
  ];
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(result.request, undefined);
  assert.match(f.comments.at(-1).body, /validated result was published, but reservation cleanup did not complete/);
  assert.match(f.comments.at(-1).body, /inspect the remaining agent-working reservation/);
  assert.equal(f.issue.labels[0].name, 'agent-working');
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(f.comments.filter(c => c.body.includes('<!-- lighthouse-stop:200:1 -->')).length, 1);
});

test('maintenance recognizes triage publication and reservation cleanup step names', async () => {
  const f = fixture();
  f.request.stage = 'triage'; f.request.id = dispatchId(repository, '100', 'triage');
  f.run.path = '.github/workflows/lighthouse-sdlc-triage.lock.yml';
  f.receipt = { ...f.receipt, stage: 'triage', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'completed' };
  f.comment.body = dispatchReceiptBody(repository, f.receipt);
  f.issue.labels = [{ name: 'agent-working' }];
  f.jobs[1].conclusion = 'success';
  f.jobs[2].steps = [{ name: 'Recheck authority and publish', conclusion: 'success' }, { name: 'Release reservation', conclusion: 'failure' }];
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), f.readArtifact);
  assert.match(f.comments.at(-1).body, /validated result was published, but reservation cleanup did not complete/);
});

test('maintenance records only a uniquely authenticated pre-admission failure without retrying', async () => {
  for (const mode of ['safe', 'receipt-interrupted', 'agent-started', 'jobs-incomplete', 'active', 'ambiguous', 'reserved', 'paused']) {
    const f = fixture();
    f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
    f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
    if (mode === 'active') f.run.status = 'in_progress';
    f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'requested', workerRunId: null });
    f.jobs.splice(0, f.jobs.length, { name: 'Authorize and reserve issue', conclusion: 'failure' }, { name: 'agent', conclusion: mode === 'agent-started' ? 'success' : 'skipped' }, { name: 'Validate, publish and release', conclusion: 'skipped' });
    if (mode === 'reserved') f.issue.labels = [{ name: 'agent-working' }];
    if (mode === 'paused') f.issue.labels = [{ name: 'future' }];
    let patches = 0;
    const api = async (path, method, body) => {
      if (path.includes('/runs?event=workflow_dispatch')) return { total_count: mode === 'ambiguous' ? 101 : 1, workflow_runs: [{ id: 200, display_title: 'refine #7 · request 30' }] };
      if (mode === 'jobs-incomplete' && path.endsWith('/jobs?per_page=100')) return { total_count: 4, jobs: f.jobs };
      if (mode === 'receipt-interrupted' && path === 'issues/comments/30' && method === 'PATCH' && ++patches === 2) throw Error('receipt update interrupted');
      return f.api(path, method, body);
    };
    if (mode === 'receipt-interrupted') await assert.rejects(prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact), /receipt update interrupted/);
    const result = await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
    const receipt = readDispatchReceipt(f.comment, repository, 7);
    assert.equal(result.request, undefined);
    assert.equal(f.calls.some(call => call.path.endsWith('/dispatches')), false);
    if (mode === 'safe' || mode === 'receipt-interrupted') {
      assert.equal(receipt.workerRunId, '200');
      assert.equal(receipt.status, 'failed');
      assert.equal(result.observations[0].code, 'preparation-failed');
      assert.match(f.comments.at(-1).body, /Preparation failed before the agent started/);
      const count = f.comments.length;
      await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
      assert.equal(f.comments.length, count);
    } else {
      assert.equal(receipt.workerRunId, null, mode);
      assert.equal(result.observations[0].code, 'dispatch-unconfirmed', mode);
    }
  }
});

test('maintenance reports failed product apply without authorizing a retry', async () => {
  const f = fixture();
  f.request.stage = 'propose'; f.request.worker = 'apply-product-change';
  f.request.id = dispatchId(repository, '100', 'propose');
  f.request.productApproval = { kind: 'approval', reviewKey: 'b'.repeat(64) };
  f.run.path = '.github/workflows/lighthouse-sdlc-apply-product-change.lock.yml';
  f.jobs.splice(0, f.jobs.length, { name: 'Recheck product approval', conclusion: 'success' }, { name: 'Apply with the pinned ProductShape provider', conclusion: 'failure' }, { name: 'Recheck and publish provider output', conclusion: 'failure' });
  f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'propose', worker: 'apply-product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)) });
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(result.request, undefined);
  assert.match(f.comments.at(-1).body, /Product Change provider failed before publication/);
  assert.doesNotMatch(f.comments.at(-1).body, /agent execution failed/);
  for (const status of ['completed', 'waiting', 'blocked']) {
    const receipt = readDispatchReceipt(f.comment, repository, 7);
    f.comment.body = dispatchReceiptBody(repository, { ...receipt, status });
    const observed = await observeDispatch(f.api, repository, owner, f.comment, f.issue, f.comments, Date.now(), f.readArtifact);
    assert.equal(observed.stop, null, status);
  }
});

test('product apply finalizer authenticates and deduplicates its failure handoff', async () => {
  const f = fixture();
  f.request.stage = 'propose'; f.request.worker = 'apply-product-change';
  f.request.id = dispatchId(repository, '100', 'propose');
  f.request.productApproval = { kind: 'approval', reviewKey: 'b'.repeat(64), pullRequest: 8, head: sha };
  f.run.path = '.github/workflows/lighthouse-sdlc-apply-product-change.lock.yml';
  f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'propose', worker: 'apply-product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'running' });
  const env = { LIGHTHOUSE_ISSUE: '7', GITHUB_RUN_ID: '200', GITHUB_RUN_ATTEMPT: '1', LIGHTHOUSE_PREPARE_RESULT: 'success', LIGHTHOUSE_APPLY_RESULT: 'failure', LIGHTHOUSE_PUBLISH_RESULT: 'failure' };
  const event = { inputs: { 'dispatch-request': '30' } };
  const prComments = [];
  const api = async (path, method = 'GET', body) => {
    if (path === 'pulls/8') return { state: 'open', head: { sha, repo: { full_name: repository } }, base: { repo: { full_name: repository } } };
    if (path.startsWith('issues/8/comments?')) return prComments;
    if (path === 'issues/8/comments' && method === 'POST') { prComments.push({ user: { login: 'github-actions[bot]', type: 'Bot' }, body: body.body }); return; }
    return f.api(path, method, body);
  };
  await reportProductApplyStop(api, repository, owner, env, event, f.readArtifact);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'failed');
  assert.match(f.comments.at(-1).body, /Product Change provider failed before publication/);
  assert.match(prComments[0].body, /approved Product Change apply did not complete/);
  const count = f.comments.length;
  await reportProductApplyStop(api, repository, owner, env, event, f.readArtifact);
  assert.equal(f.comments.length, count);
  assert.equal(prComments.length, 1);
});

test('product apply publication reuses the authenticated claim and rejects a different decision', async () => {
  const f = fixture();
  f.request.stage = 'propose'; f.request.worker = 'apply-product-change';
  f.request.id = dispatchId(repository, '100', 'propose');
  f.request.productApproval = { kind: 'approval', reviewKey: 'b'.repeat(64) };
  f.run.path = '.github/workflows/lighthouse-sdlc-apply-product-change.lock.yml';
  f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'propose', worker: 'apply-product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'running' });
  const env = { LIGHTHOUSE_ISSUE: '7', GITHUB_RUN_ID: '200', GITHUB_RUN_ATTEMPT: '1' }, event = { inputs: { 'dispatch-request': '30' } };
  const input = { approval: { reviewKey: 'b'.repeat(64) } };
  const dispatch = await loadProductApplyDispatch(f.api, repository, owner, env, event, input, f.readArtifact);
  assert.equal(dispatch.request.id, f.request.id);
  assert.equal(f.calls.some(call => call.method === 'PATCH'), false);
  await assert.rejects(loadProductApplyDispatch(f.api, repository, owner, env, event, { approval: { reviewKey: 'c'.repeat(64) } }, f.readArtifact), /dispatch is invalid/);
  await assert.rejects(loadProductApplyDispatch(f.api, repository, owner, { ...env, GITHUB_RUN_ID: '300' }, event, input, f.readArtifact), /worker identity mismatch|receipt revoked/);
});

test('product apply finalizer records an authenticated pre-claim failure without retrying', async () => {
  const f = fixture();
  f.request.stage = 'propose'; f.request.worker = 'apply-product-change';
  f.request.id = dispatchId(repository, '100', 'propose');
  f.request.productApproval = { kind: 'approval', reviewKey: 'b'.repeat(64) };
  f.run.path = '.github/workflows/lighthouse-sdlc-apply-product-change.lock.yml';
  f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'propose', worker: 'apply-product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'requested', workerRunId: null });
  const env = { LIGHTHOUSE_ISSUE: '7', GITHUB_RUN_ID: '200', GITHUB_RUN_ATTEMPT: '1', LIGHTHOUSE_PREPARE_RESULT: 'failure', LIGHTHOUSE_APPLY_RESULT: 'skipped', LIGHTHOUSE_PUBLISH_RESULT: 'skipped' };
  const event = { inputs: { 'dispatch-request': '30' } };
  await reportProductApplyStop(f.api, repository, owner, env, event, f.readArtifact);
  const receipt = readDispatchReceipt(f.comment, repository, 7);
  assert.equal(receipt.workerRunId, '200');
  assert.equal(receipt.status, 'failed');
  assert.match(f.comments.at(-1).body, /Product Change preparation failed before the provider started/);
  const count = f.comments.length;
  await reportProductApplyStop(f.api, repository, owner, env, event, f.readArtifact);
  assert.equal(f.comments.length, count);
});

test('product apply finalizer does not claim an unconfirmed request on a rerun or after a newer dispatch', async () => {
  for (const mode of ['rerun', 'newer']) {
    const f = fixture();
    f.request.stage = 'propose'; f.request.worker = 'apply-product-change';
    f.request.id = dispatchId(repository, '100', 'propose');
    f.request.productApproval = { kind: 'approval', reviewKey: 'b'.repeat(64) };
    f.run.path = '.github/workflows/lighthouse-sdlc-apply-product-change.lock.yml';
    f.comment.body = dispatchReceiptBody(repository, { ...f.receipt, stage: 'propose', worker: 'apply-product-change', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'requested', workerRunId: null });
    if (mode === 'newer') f.comments.push({ id: 31, user: { login: 'github-actions[bot]', type: 'Bot' }, body: '<!-- lighthouse-dispatch:newer -->' });
    const env = { LIGHTHOUSE_ISSUE: '7', GITHUB_RUN_ID: '200', GITHUB_RUN_ATTEMPT: mode === 'rerun' ? '2' : '1', LIGHTHOUSE_PREPARE_RESULT: 'failure', LIGHTHOUSE_APPLY_RESULT: 'skipped', LIGHTHOUSE_PUBLISH_RESULT: 'skipped' };
    const count = f.comments.length;
    await reportProductApplyStop(f.api, repository, owner, env, { inputs: { 'dispatch-request': '30' } }, f.readArtifact);
    assert.equal(readDispatchReceipt(f.comment, repository, 7).workerRunId, null, mode);
    assert.equal(f.comments.length, count, mode);
  }
});

test('maintenance restores a failed read-only publication after its label was written', async () => {
  const f = fixture();
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
  f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'failure';
  f.issue.labels = [{ name: 'ready' }];
  const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'passed', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  const first = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(first.request, undefined);
  assert.match(f.comments.at(-1).body, /previous handoff was restored/);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'completed');
  assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(f.comments.length, count);
});

test('maintenance does not restore a handoff if the workflow revision changes during reconciliation', async () => {
  const f = fixture();
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
  f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'failure';
  f.issue.labels = [{ name: 'ready' }];
  const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'passed', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  let reads = 0;
  const api = async (path, ...args) => path === 'commits/main' && ++reads === 4 ? { sha: 'b'.repeat(40) } : f.api(path, ...args);
  const result = await prepareRecovery(api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.equal(result.observations[0].code, 'handoff-unconfirmed');
  assert.equal(f.comments.some(comment => comment.body.includes('previous handoff was restored')), false);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'unknown');
});

test('maintenance restores a failed read-only publication for a question without claiming completion', async () => {
  const f = fixture();
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
  f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'failure';
  f.issue.labels = [{ name: 'needs-info' }];
  const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'blocked', output: { handoff: { question: 'May this continue?' } }, evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  const first = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(first.request, undefined);
  assert.match(f.comments.at(-1).body, /May this continue/);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'waiting');
  assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(f.comments.length, count);
});

test('maintenance restores an operational blocker without inventing a status label or retry', async () => {
  for (const interrupted of [false, true]) {
    const f = fixture();
    f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
    f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
    f.run.conclusion = interrupted ? 'failure' : 'success';
    f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = interrupted ? 'failure' : 'success';
    f.issue.labels = interrupted ? [{ name: 'refine' }] : [];
    const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: interrupted ? 'unknown' : 'blocked' };
    f.comment.body = dispatchReceiptBody(repository, receipt);
    const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
    const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'blocked', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Workflow maintainer: restore the required tool.' }, effect: { type: 'issue-comment', body: 'The required tool is unavailable.' } };
    const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
    const api = async (path, method, body) => {
      if (path === 'issues/7/labels/refine' && method === 'DELETE') { f.issue.labels = []; return; }
      return f.api(path, method, body);
    };
    await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
    assert.match(f.comments.at(-1).body, /restore the required tool/);
    assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'blocked');
    assert.deepEqual(f.issue.labels, []);
    assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false);
    const count = f.comments.length;
    await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
    assert.equal(f.comments.length, count);
  }
});

test('maintenance restores a triage question using the installed workflow step name', async () => {
  const f = fixture();
  f.request.stage = 'triage'; f.request.id = dispatchId(repository, '100', 'triage');
  f.run.path = '.github/workflows/lighthouse-sdlc-triage.lock.yml';
  f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0] = { name: 'Recheck authority and publish', conclusion: 'failure' };
  f.issue.labels = [{ name: 'needs-info' }];
  const receipt = { ...f.receipt, stage: 'triage', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:triage:200:1`), issue: 7, stage: 'triage', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'triage', gate: 'triaged', status: 'blocked', output: { handoff: { question: 'May this continue?' } }, evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'A decision is needed.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, false, Date.now(), readArtifact);
  assert.match(f.comments.at(-1).body, /May this continue/);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'waiting');
});

test('maintenance completes an interrupted read-only label transition before publishing its handoff', async () => {
  for (const alreadyWritten of [false, true, 'competing']) {
    const f = fixture();
    f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
    f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
    f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'failure';
    f.issue.labels = [{ name: 'refine' }, ...(alreadyWritten === true ? [{ name: 'ready' }] : []), ...(alreadyWritten === 'competing' ? [{ name: 'implement' }] : [])];
    const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
    f.comment.body = dispatchReceiptBody(repository, receipt);
    const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
    const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'passed', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
    const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
    const operations = [];
    let failRemove = alreadyWritten === false;
    const api = async (path, method = 'GET', body) => {
      if (path === 'issues/7/labels' && method === 'POST') { operations.push('add'); f.issue.labels.push({ name: body.labels[0] }); return; }
      if (path === 'issues/7/labels/refine' && method === 'DELETE') { if (failRemove) { failRemove = false; throw Error('label removal interrupted'); } operations.push('remove'); f.issue.labels = f.issue.labels.filter(label => label.name !== 'refine'); return; }
      if (path === 'issues/7/comments' && method === 'POST') operations.push('comment');
      return f.api(path, method, body);
    };
    if (alreadyWritten === false) await assert.rejects(prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact), /label removal interrupted/);
    const result = await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
    assert.equal(result.request, undefined);
    if (alreadyWritten === 'competing') {
      assert.equal(operations.includes('add') || operations.includes('remove'), false);
      assert.doesNotMatch(f.comments.at(-1).body, /previous handoff was restored/);
      assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'unknown');
      continue;
    }
    assert.deepEqual(operations, alreadyWritten ? ['remove', 'comment'] : ['add', 'remove', 'comment']);
    assert.deepEqual(f.issue.labels.map(label => label.name), ['ready']);
    assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'completed');
    assert.equal(f.calls.some(call => call.path.endsWith('/dispatches')), false);
  }
});

test('maintenance restores a failed read-only publication idempotently after the final receipt update fails', async () => {
  const f = fixture();
  f.request.stage = 'refine'; f.request.id = dispatchId(repository, '100', 'refine');
  f.run.path = '.github/workflows/lighthouse-sdlc-refine.lock.yml';
  f.jobs[1].conclusion = 'success'; f.jobs[2].steps[0].conclusion = 'failure';
  f.issue.labels = [{ name: 'ready' }];
  const receipt = { ...f.receipt, stage: 'refine', id: f.request.id, digest: digest(JSON.stringify(f.request)), status: 'unknown' };
  f.comment.body = dispatchReceiptBody(repository, receipt);
  const snapshot = { runId: digest(`${repository}:7:refine:200:1`), issue: 7, stage: 'refine', workflowRunId: '200', workflowRevision: sha, sourceRevision: sha, taskDigest: f.request.taskDigest, autoImplement: false, dispatch: { commentId: 30, requestId: f.request.id, digest: receipt.digest } };
  const envelope = { schemaVersion: 1, result: { schemaVersion: 1, runId: snapshot.runId, stage: 'refine', gate: 'ready', status: 'passed', evidence: [], missingEvidence: [], unavailableChecks: [], pendingReview: [], nextAction: 'Owner: review.' }, effect: { type: 'issue-comment', body: 'The refinement is complete.' } };
  const readArtifact = async (...args) => args[4] === 'request.json' ? snapshot : args[4] === 'envelope.json' ? envelope : f.readArtifact(...args);
  let failPatch = true;
  const flaky = async (path, method, body) => { if (failPatch && path === 'issues/comments/30' && method === 'PATCH') { failPatch = false; throw Error('receipt unavailable'); } return f.api(path, method, body); };
  await assert.rejects(prepareRecovery(flaky, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact), /receipt unavailable/);
  const countAfterPost = f.comments.length;
  const first = await prepareRecovery(flaky, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(first.request, undefined);
  assert.equal(f.comments.length, countAfterPost);
  assert.match(f.comments.at(-1).body, /previous handoff was restored/);
  assert.equal(readDispatchReceipt(f.comment, repository, 7).status, 'completed');
  assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false);
  const count = f.comments.length;
  await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(f.comments.length, count);
});


test('cancelled agent and cancelled publisher without recorded steps produce one uncertain terminal notice', async () => {
  const f = fixture();
  f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'cancelled';
  f.jobs[2].conclusion = 'cancelled'; f.jobs[2].steps = [];
  const observed = await observeDispatch(f.api, repository, owner, f.comment, f.issue, f.comments, Date.now(), f.readArtifact);
  assert.equal(observed.stop?.observation, 'publication-unknown');
  for (let replay = 0; replay < 2; replay++) await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
  assert.equal(f.comments.length, 2);
  assert.match(f.comments[1].body, /effects and final result are not confirmed/);
  assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false);
});

test('recovery classifies duration and technical evidence before delay and budget', () => {
  for (const [name, modify, state, cause] of [
    ['short', () => {}, 'retryable', 'short-run'],
    ['long substantive failure', f => { f.jobs[1].completed_at = '2020-01-01T00:20:00Z'; }, 'blocked', 'substantive-failure'],
    ['unknown duration', f => { delete f.jobs[1].started_at; }, 'uncertain', 'duration-unknown'],
    ['cancelled', f => { f.run.conclusion = 'cancelled'; f.jobs[1].conclusion = 'cancelled'; }, 'uncertain', 'cancelled'],
    ['reversed duration', f => { f.jobs[1].completed_at = '2019-01-01T00:00:00Z'; }, 'uncertain', 'duration-unknown'],
  ]) {
    const f = fixture(); modify(f);
    const result = decide(f);
    assert.equal(result.state, state, name);
    assert.equal(result.cause, cause, name);
  }
});


test('technical causes share the existing two-retry budget and exact thirty-minute delay', () => {
  const now = Date.parse('2026-11-02T06:00:00Z');
  for (const [cause, evidence] of [
    ['short-run', { result: 'absent' }],
    ['runner-shutdown', { result: 'absent', annotations: ['Process completed with exit code 143.'] }],
    ['cut-off', { result: 'absent', log: '2026-11-02T05:00:00Z [Engine error] stream disconnected before response' }],
  ]) for (const attempt of [0, 1, 2]) for (const elapsed of [retryDelayMs - 1, retryDelayMs]) {
    const f = fixture();
    if (cause !== 'short-run') f.jobs[1].completed_at = '2020-01-01T00:20:00Z';
    if (attempt) f.request.recovery = { rootId: f.request.id, previousComment: 20, attempt };
    f.run.updated_at = new Date(now - elapsed).toISOString();
    const decision = decide(f, { evidence, now });
    assert.equal(decision.cause, cause);
    assert.equal(decision.state, attempt === 2 ? 'exhausted' : elapsed < retryDelayMs ? 'delayed' : 'retryable');
    if (attempt !== 2) assert.equal(decision.retryAt, new Date(now - elapsed + retryDelayMs).toISOString());
    assert.equal(classifyTechnicalFailure({ ...f, evidence: { ...evidence, result: 'present' } }), 'substantive-failure');
    assert.equal(classifyTechnicalFailure({ ...f, evidence: { ...evidence, result: 'unknown' } }), 'evidence-unavailable');
    delete f.jobs[1].started_at;
    assert.equal(classifyTechnicalFailure({ ...f, evidence }), 'duration-unknown');
  }
});

test('a retained adopter prerequisite failure never enters short-run recovery', async () => {
  const f = fixture();
  const failure = { phase: 'preflight', code: 'adopter-prerequisite', message: 'Repair the declared mandatory verification input.' };
  const readArtifact = async (api, repo, runId, artifact, file) => file === 'runtime.json' ? { sourceRevision: sha, failure } : file === 'envelope.json' ? null : f.readArtifact(api, repo, runId, artifact, file);
  const evidence = await readFailureEvidence(f.api, repository, f.request, f.run, f.jobs, readArtifact);
  assert.deepEqual(evidence.failure, failure);
  assert.equal(decide(f, { evidence }).state, 'blocked');
  assert.equal(decide(f, { evidence }).cause, 'substantive-failure');
  for (const diagnostic of [{ ...failure, code: 'other' }, { ...failure, phase: 'execution' }]) {
    assert.equal(classifyTechnicalFailure({ ...f, evidence: { ...evidence, failure: diagnostic } }), 'short-run');
  }
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
  assert.equal(result.observations[0].state, 'blocked');
  assert.equal(f.calls.some(call => call.path.endsWith('/dispatches')), false);
});

test('unreadable runtime evidence cannot turn a prerequisite stop into a technical retry', async () => {
  for (const error of [Error('Artifact download unavailable'), new SyntaxError('Invalid runtime JSON')]) {
    const f = fixture();
    const readArtifact = async (api, repo, runId, artifact, file) => {
      if (file === 'runtime.json') throw error;
      return file === 'envelope.json' ? null : f.readArtifact(api, repo, runId, artifact, file);
    };
    const evidence = await readFailureEvidence(f.api, repository, f.request, f.run, f.jobs, readArtifact);
    assert.equal(evidence.result, 'absent'); assert.equal(evidence.runtime, 'unknown');
    assert.equal(decide(f, { evidence }).state, 'uncertain');
    assert.equal(decide(f, { evidence }).cause, 'evidence-unavailable');
    const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), readArtifact);
    assert.equal(result.observations[0].code, 'evidence-unavailable');
    assert.equal(f.calls.some(call => call.path.endsWith('/dispatches')), false);
  }
});

test('technical diagnostics authenticate the check URL, distinguish check/job IDs and ignore quoted or resumed errors', async () => {
  const f = fixture();
  Object.assign(f.jobs[1], { id: 900, check_run_url: 'https://api.github.com/repos/owner/repo/check-runs/901', completed_at: '2020-01-01T00:20:00Z' });
  const calls = [];
  const api = async path => {
    calls.push(path);
    if (path === 'check-runs/901/annotations?per_page=100') return [{ message: 'The runner has received a shutdown signal.' }];
    if (path === 'actions/jobs/900/logs') return '[Engine error] stream closed before completion';
    throw Error(path);
  };
  const evidence = await readFailureEvidence(api, repository, f.request, f.run, f.jobs, async () => null);
  assert.deepEqual(calls, ['check-runs/901/annotations?per_page=100', 'actions/jobs/900/logs']);
  assert.equal(classifyTechnicalFailure({ ...f, evidence }), 'runner-shutdown');
  assert.equal(classifyTechnicalFailure({ ...f, evidence: { ...evidence, annotations: [] } }), 'cut-off');
  for (const log of ['[OpenCode] [Engine error] stream closed before completion', '[Tool error] [Engine error] stream closed before completion', '[Engine error] stream closed before completion\n[OpenCode] Work continued.']) assert.equal(classifyTechnicalFailure({ ...f, evidence: { result: 'absent', log } }), 'substantive-failure', log);
  for (const status of ['out-of-memory', 'process-limit', 'aborted', 'cancelled']) assert.equal(classifyTechnicalFailure({ ...f, evidence: { ...evidence, execution: { status } } }), 'substantive-failure', status);
  calls.length = 0;
  f.jobs[1].check_run_url = 'https://api.github.com/repos/other/repo/check-runs/901';
  await readFailureEvidence(api, repository, f.request, f.run, f.jobs, async () => null);
  assert.deepEqual(calls, ['actions/jobs/900/logs']);
});

test('retry recording rechecks authority and later reservations after publishing the failed attempt', async () => {
  for (const change of ['intent', 'human-reservation', 'newer-attempt']) {
    const f = fixture();
    const api = async (path, method, body) => {
      const result = await f.api(path, method, body);
      if (path === 'issues/7/comments' && method === 'POST') {
        if (change === 'intent') f.issue.body = 'Owner changed the scope';
        if (change === 'human-reservation') f.issue.labels.push({ name: 'human-working' });
        if (change === 'newer-attempt') f.comments.push({ ...f.comment, id: 80, body: dispatchReceiptBody(repository, { ...f.receipt, id: dispatchId(repository, '400'), routerRunId: '400' }) });
      }
      return result;
    };
    const result = await prepareRecovery(api, repository, owner, 7, f.maintenance, true, Date.now(), f.readArtifact);
    assert.equal(result.request, undefined, change);
    assert.equal(f.comments.filter(c => c.body.includes('<!-- lighthouse-stop:200:1 -->')).length, 1, change);
    assert.equal(f.calls.some(c => c.path.endsWith('/dispatches')), false, change);
  }
});

test('missing original artifact yields an exact bounded recovery action without a claim or resend', async () => {
  const f = fixture();
  const unavailable = async () => { throw Error('Required artifact unavailable, ambiguous or too large'); };
  const observed = await observeDispatch(f.api, repository, owner, f.comment, f.issue, f.comments, Date.now(), unavailable);
  assert.equal(observed.code, 'dispatch-origin-unavailable');
  assert.match(observed.nextAction, new RegExp(f.receipt.digest));
  assert.match(observed.nextAction, /actions\/runs\/100\/attempts\/1/);
  assert.match(observed.nextAction, /Never resend/);
  assert.equal(f.calls.some(call => call.method !== 'GET'), false);
  const result = await prepareRecovery(f.api, repository, owner, 7, f.maintenance, true, Date.now(), unavailable);
  assert.equal(result.observations[0].state, 'uncertain');
  assert.equal(result.request, undefined);
  assert.equal(f.calls.some(call => call.method !== 'GET'), false);
});

test('explicit maintenance scope can disable every issue and fails closed on invalid configuration', async () => {
  const { recoveryIssues } = await import('../packages/sdlc/src/worker-recovery.mjs');
  assert.equal(recoveryIssues(undefined), null);
  assert.deepEqual(recoveryIssues('[]'), []);
  assert.deepEqual(recoveryIssues('[7,8,7]'), [7, 8]);
  for (const invalid of ['null', '{}', '["7"]', '[0]', '[1.5]', '[true]', 'invalid', JSON.stringify(Array(101).fill(7))]) assert.throws(() => recoveryIssues(invalid));
});

test('maintenance includes closed issues from the bounded native review window without trusting the run title as authority', async () => {
  const { maintenanceIssues } = await import('../packages/sdlc/src/worker-maintenance.mjs');
  const visited = [];
  const api = async path => {
    visited.push(path);
    if (path.startsWith('issues?')) return [{ number: 1, state: 'open', user: { login: owner } }];
    if (path.startsWith('actions/workflows/')) return { workflow_runs: [
      ...[2, 3, 4].map(number => ({ id: 200 + number, path: '.github/workflows/lighthouse-sdlc-review.lock.yml', status: 'completed', conclusion: 'failure', display_title: `review #${number} · request 10` })),
      { path: '.github/workflows/other.yml', status: 'completed', conclusion: 'failure', display_title: 'review #5 · request 10' },
      { path: '.github/workflows/lighthouse-sdlc-review.lock.yml', status: 'completed', conclusion: 'cancelled', display_title: 'review #6 · request 10' },
    ] };
    if (path === 'issues/2') return { number: 2, state: 'closed', user: { login: owner } };
    if (path === 'issues/comments/10') return { user: { login: 'github-actions[bot]', type: 'Bot' }, issue_url: `https://api.github.com/repos/${repository}/issues/2`, body: dispatchReceiptBody(repository, { schemaVersion: 1, stage: 'review', id: dispatchId(repository, '100', 'review'), digest: 'd'.repeat(64), routerRunId: '100', routerAttempt: 1, workerRunId: '202', status: 'unknown' }) };
    if (path === 'issues/3') return { number: 3, state: 'closed', user: { login: 'other' } };
    if (path === 'issues/4') return { number: 4, state: 'closed', user: { login: owner }, pull_request: {} };
    throw Error(`Unexpected API ${path}`);
  };
  assert.deepEqual(await maintenanceIssues(api, owner, repository), [1, 2]);
  assert.equal(visited.includes('issues/5'), false); assert.equal(visited.includes('issues/6'), false);
  assert.deepEqual(await maintenanceIssues(async path => path.startsWith('issues?') ? [{ number: 1, user: { login: owner } }] : null, owner, repository), [1]);
  await assert.rejects(maintenanceIssues(async path => path.startsWith('issues?') ? [] : { workflow_runs: {} }, owner, repository), /inventory/);
});

test('completed closed review inventory survives a repository rename without authenticating legacy dispatches', async () => {
  const { maintenanceIssues } = await import('../packages/sdlc/src/worker-maintenance.mjs');
  const comment = { user: { login: 'github-actions[bot]', type: 'Bot' }, issue_url: `https://api.github.com/repos/${repository}/issues/2`, body: dispatchReceiptBody('owner/previous-name', { schemaVersion: 1, stage: 'review', id: dispatchId('owner/previous-name', '100', 'review'), digest: 'd'.repeat(64), routerRunId: '100', routerAttempt: 1, workerRunId: '202', status: 'completed' }) };
  const run = { id: 202, path: '.github/workflows/lighthouse-sdlc-review.lock.yml', status: 'completed', conclusion: 'success', display_title: 'review #2 · request 10' };
  const api = async path => path.startsWith('issues?') ? [{ number: 1, state: 'open', user: { login: owner } }] : path.startsWith('actions/workflows/') ? { workflow_runs: [run] } : path === 'issues/2' ? { number: 2, state: 'closed', user: { login: owner } } : comment;
  assert.deepEqual(await maintenanceIssues(api, owner, repository), [1]);
  run.conclusion = 'failure';
  await assert.rejects(maintenanceIssues(api, owner, repository), /Invalid dispatch receipt/);
  run.conclusion = 'success'; comment.user.login = 'other';
  await assert.rejects(maintenanceIssues(api, owner, repository), /Untrusted dispatch receipt/);
});
