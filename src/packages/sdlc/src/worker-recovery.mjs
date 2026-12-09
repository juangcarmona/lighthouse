import { retryLimit, retryDelayMs } from './recovery-policy.mjs';
export { retryLimit, retryDelayMs } from './recovery-policy.mjs';
import { digest } from './digests.mjs';
import { validateStageEnvelope } from './host-contract.mjs';
import { pauseLabels } from './dispatch-budget.mjs';
import { issueComments, readDispatchReceipt, loadDispatch, workerFor, stagePath, recordDispatch, claimDispatch, checkDispatchClaim, finishDispatch } from './stage-dispatch.mjs';
import { publishObservedStop, handoff, pendingQuestion, resultHandoffState, visibleNextAction, productApplyObservation, workerExecutionObservation, publishStep } from './handoff.mjs';
import { readActionsJson } from './actions-artifact.mjs';
import { reconcileCompletion } from './completion-recovery.mjs';
import { reconcilePublishedCi } from './publication-recovery.mjs';
import { observeAdmissionRejection, reconcileAdmissionRejection, admissionRetryRequest, verifyAdmissionRecovery } from './admission-recovery.mjs';

export const maintenancePath = '.github/workflows/lighthouse-worker-maintenance.yml';
export const shortRunMs = 5 * 60 * 1000;
export const recoveryId = (repository, rootId, attempt) => digest(`${repository}:${rootId}:retry:${attempt}`);
export function recoveryIssues(value) {
  if (value === undefined || value === '') return null;
  const issues = JSON.parse(value);
  if (!Array.isArray(issues) || issues.length > 100 || issues.some(issue => !Number.isSafeInteger(issue) || issue < 1)) throw Error('Maintenance issue scope must be an array of at most 100 positive issue numbers');
  return [...new Set(issues)];
}
const identity = r => ({ issue: r.request.issue, worker: workerFor(r.request), runId: String(r.run.id), rootId: r.request.recovery?.rootId ?? r.request.id, attempt: r.request.recovery?.attempt ?? 0 });
const ownerAnswers = comments => comments.filter(c => c.user?.login === c.owner && !c.body.includes('<!-- lighthouse-run:') && !c.body.includes('<!-- lighthouse-actions:'));
const intent = (issue, comments, owner) => digest(JSON.stringify({ title: issue.title, body: issue.body, comments: ownerAnswers(comments.map(c => ({ ...c, owner }))).map(c => ({ id: c.id, body: c.body, updated_at: c.updated_at })) }));

export function classifyTechnicalFailure({ run, jobs, evidence = {} }) {
  const agent = jobs.find(job => job.name === 'agent');
  if (run.conclusion === 'cancelled' || agent?.conclusion === 'cancelled') return 'cancelled';
  if (!['failure', 'timed_out'].includes(run.conclusion)) return 'none';
  if (evidence.result === 'present' || evidence.result === 'invalid') return 'substantive-failure';
  if (evidence.result === 'unknown' || evidence.runtime === 'unknown') return 'evidence-unavailable';
  if (evidence.failure?.phase === 'preflight' && evidence.failure.code === 'adopter-prerequisite') return 'substantive-failure';
  if (['out-of-memory', 'process-limit', 'aborted', 'cancelled', 'token-limit'].includes(evidence.execution?.status)) return 'substantive-failure';
  const failed = agent?.conclusion === 'skipped' ? jobs.find(job => ['pre_activation', 'activation'].includes(job.name) && ['failure', 'timed_out'].includes(job.conclusion)) : agent;
  const started = Date.parse(failed?.started_at), ended = Date.parse(failed?.completed_at);
  if (!Number.isFinite(started) || !Number.isFinite(ended) || ended < started) return 'duration-unknown';
  if (!['failure', 'timed_out'].includes(failed?.conclusion)) return 'substantive-failure';
  if (evidence.annotations?.some(message => /^(?:Process completed with exit code 143\.?|The runner has received a shutdown signal\.?|Lost communication with the server\.?|The runner .+ (?:was|has been) (?:deleted|terminated)\.?)$/i.test(message.trim()))) return 'runner-shutdown';
  // The adapter prefixes every model/tool line; quoted diagnostics cannot impersonate its engine error.
  const lines = (evidence.log ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').map(line => line.replace(/^\S+Z /, ''));
  const last = lines.filter(line => /^\[(?:Engine error|OpenCode|Tool|Tool error)\] /.test(line)).at(-1);
  if (/^\[Engine error\] (?:stream (?:closed|disconnected|terminated)(?: before (?:completion|response))?|socket hang up|connection reset|ECONNRESET)\.?$/i.test(last ?? '')) return 'cut-off';
  return ended - started < shortRunMs ? 'short-run' : 'substantive-failure';
}

export async function readFailureEvidence(api, repository, request, run, jobs, readArtifact = readActionsJson) {
  const evidence = {};
  const prefix = request.stage === 'implement' ? 'lighthouse-implement-result' : 'lighthouse-result';
  try {
    const value = await readArtifact(api, repository, run.id, `${prefix}-${request.issue}-${run.run_attempt}`, 'envelope.json', true);
    evidence.result = value == null ? 'absent' : 'present';
  } catch { evidence.result = 'unknown'; }
  try {
    const runtime = await readArtifact(api, repository, run.id, `${prefix}-${request.issue}-${run.run_attempt}`, 'runtime.json', true);
    evidence.execution = runtime?.execution;
    evidence.failure = runtime?.failure;
  } catch { evidence.runtime = 'unknown'; }
  const agent = jobs.find(job => job.name === 'agent');
  if (!agent?.id) return evidence;
  const prefixUrl = `https://api.github.com/repos/${repository}/check-runs/`;
  const check = agent.check_run_url?.startsWith(prefixUrl) ? agent.check_run_url.slice(prefixUrl.length) : null;
  try {
    if (/^[1-9][0-9]*$/.test(check ?? '')) {
      const annotations = await api(`check-runs/${check}/annotations?per_page=100`);
      if (Array.isArray(annotations) && annotations.length < 100) evidence.annotations = annotations.map(a => a.message).filter(m => typeof m === 'string');
    }
  } catch { /* Missing diagnostics never establish an infrastructure cause. */ }
  try {
    const log = await api(`actions/jobs/${agent.id}/logs`);
    if (typeof log === 'string' && Buffer.byteLength(log) <= 4 * 1024 * 1024) evidence.log = log;
  } catch {}
  return evidence;
}

export function recoveryDecision({ request, receipt, run, jobs, issue, comments, owner, revision, workflowRevision, evidence, execution, now = Date.now() }) {
  const base = { ...identity({ request, run }), outcome: (execution ?? workerExecutionObservation({ run, jobs, receipt, worker: workerFor(request) })).outcome, ...(request.completionAuthorization ? { pr: request.completionAuthorization.pr, head: request.completionAuthorization.head } : {}) };
  const cause = classifyTechnicalFailure({ run, jobs, evidence });
  const result = (state, code, nextAction, extra = {}) => ({ ...base, state, code, cause, nextAction, ...extra });
  if (run.status !== 'completed') {
    const updated = Date.parse(run.updated_at);
    if (Number.isFinite(updated) && now - updated >= 2 * 60 * 60 * 1000) return result('stalled', 'worker-stalled', 'Inspect the runner and current execution; maintenance never cancels or duplicates active work.');
    return result('active', 'worker-active', 'Inspect the current Actions execution; do not start another.');
  }
  if (run.run_attempt !== 1) return result('uncertain', 'execution-rerun', 'Inspect all attempts; a rerun does not reclaim the original request.');
  if (String(receipt.workerRunId) !== String(run.id)) return result('uncertain', 'dispatch-unconfirmed', 'Reconcile the request with the observed execution.');
  if (receipt.status === 'waiting') return result('waiting-human', 'human-decision', 'Answer the recorded question; no automatic retry.');
  if (receipt.status === 'blocked') return result('blocked', 'stage-blocked', 'Resolve the recorded blocker before requesting an authorized continuation.');
  if (receipt.status === 'completed' && run.conclusion === 'success') return result('succeeded', 'worker-completed', 'No recovery needed.');
  if (issue.state !== 'open' || issue.user?.login !== owner || issue.pull_request || issue.labels.some(l => ['future', 'needs-info', 'waiting-review', 'human-working', 'agent-working', ...pauseLabels].includes(l.name))) return result('blocked', 'issue-paused', 'Inspect the issue decision or reservation before requesting work.');
  if (request.sourceRevision !== revision || request.workflowRevision !== workflowRevision || request.taskDigest !== intent(issue, comments, owner)) return result('blocked', 'authority-changed', 'Request fresh work against the current source and owner intent.');
  if (!['refine', 'propose', 'implement'].includes(request.stage) || !['failure', 'timed_out'].includes(run.conclusion)) return result('uncertain', 'manual-recovery', 'Inspect the outcome and request a new authorized execution if needed.');
  const preparation = jobs.find(j => j.name === 'Authorize and reserve issue');
  const publication = jobs.find(j => j.name === 'Validate, publish and release');
  const publish = publishStep(publication);
  const failedExecution = jobs.some(j => ['pre_activation', 'activation', 'agent'].includes(j.name) && ['failure', 'timed_out'].includes(j.conclusion));
  if (preparation?.conclusion !== 'success' || !failedExecution || publish?.conclusion !== 'skipped') return result('uncertain', 'publication-uncertain', 'Inspect publication and remote effects before creating another request.');
  if (!['short-run', 'runner-shutdown', 'cut-off'].includes(cause)) return result(cause === 'substantive-failure' ? 'blocked' : 'uncertain', cause, 'Inspect the retained failure; no confirmed recoverable technical interruption was established.');
  if (base.attempt >= retryLimit) return result('exhausted', 'worker-technical-failure', 'Retry budget exhausted. Inspect the failure and make a new owner decision.');
  const ended = Date.parse(run.updated_at);
  if (!Number.isFinite(ended) || !Number.isFinite(now)) return result('uncertain', 'execution-time-unknown', 'Inspect the execution timestamps.');
  const retryAt = new Date(ended + retryDelayMs).toISOString();
  if (now < ended + retryDelayMs) return result('delayed', 'worker-technical-failure', 'Wait until the recovery delay has elapsed.', { retryAt });
  return result('retryable', 'worker-technical-failure', 'Record one linked retry under the adopted policy.', { retryAt });
}

async function workflowRefMissing(api, ref, error) {
  if (![404, 422].includes(error.status)) return false;
  // A lookup failure alone cannot prove absence; require successful, bounded inventories.
  for (const kind of ['heads', 'tags']) {
    const prefix = `refs/${kind}/${ref}`;
    const refs = await api(`git/matching-refs/${kind}/${encodeURIComponent(ref)}?per_page=100`);
    if (!Array.isArray(refs) || refs.length >= 100 || refs.some(item => typeof item?.ref !== 'string' || !item.ref.startsWith(prefix) || item.ref === prefix)) return false;
  }
  return true;
}

export async function observeDispatch(api, repository, owner, comment, issue, comments, now = Date.now(), readArtifact = readActionsJson) {
  const receipt = readDispatchReceipt(comment, repository, issue.number);
  const missingOrigin = () => ({ issue: issue.number, worker: workerFor(receipt), outcome: 'unknown', rootId: receipt.recovery?.rootId ?? receipt.id, attempt: receipt.recovery?.attempt ?? 0, state: 'uncertain', code: 'dispatch-origin-unavailable', nextAction: `Inspect original router https://github.com/${repository}/actions/runs/${receipt.routerRunId}/attempts/${receipt.routerAttempt} and request digest ${receipt.digest}. Restore only retained authenticated bytes with that digest and origin; otherwise preserve the candidate and reconcile effects before a new owner request. Never resend the unconfirmed dispatch.` });
  if (!receipt.workerRunId) {
    // A visible matching run helps the operator reconcile; absence is never permission to resend.
    const found = await api(`actions/workflows/${stagePath(workerFor(receipt)).split('/').at(-1)}/runs?event=workflow_dispatch&per_page=100`);
    const matches = found.workflow_runs.filter(r => r.display_title === `${workerFor(receipt)} #${issue.number} · request ${comment.id}`);
    let observedRunId;
    if (matches.length === 1 && found.total_count <= 100) {
      const run = await api(`actions/runs/${matches[0].id}`);
      try { await loadDispatch(api, repository, owner, issue.number, comment.id, run, readArtifact); } catch (error) { if (error.rejection) return observeAdmissionRejection(api, repository, owner, error.rejection, issue, comments); return { ...missingOrigin(), observedRunId: String(run.id) }; }
      observedRunId = String(run.id);
    }
    return { issue: issue.number, worker: workerFor(receipt), outcome: 'requested', rootId: receipt.recovery?.rootId ?? receipt.id, attempt: receipt.recovery?.attempt ?? 0, state: 'uncertain', code: 'dispatch-unconfirmed', nextAction: 'Inspect the request and matching Actions execution; never resend an unconfirmed dispatch.', ...(observedRunId ? { observedRunId } : {}) };
  }
  const run = await api(`actions/runs/${receipt.workerRunId}`);
  let dispatch;
  try { dispatch = await loadDispatch(api, repository, owner, issue.number, comment.id, run, readArtifact); } catch (error) { if (error.rejection) return observeAdmissionRejection(api, repository, owner, error.rejection, issue, comments); return { ...missingOrigin(), observedRunId: String(run.id) }; }
  const jobs = await api(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
  if (!Array.isArray(jobs.jobs) || !Number.isSafeInteger(jobs.total_count) || jobs.total_count !== jobs.jobs.length || jobs.total_count > 100) throw Error('Execution job inventory is incomplete or exceeds recovery bounds');
  const repo = await api('');
  const revision = (await api(`commits/${encodeURIComponent(repo.default_branch)}`)).sha;
  const execution = workerExecutionObservation({ run, jobs: jobs.jobs, receipt, worker: workerFor(dispatch.request) });
  let workflowRevision;
  try { workflowRevision = (await api(`commits/${encodeURIComponent(dispatch.request.ref)}`)).sha; }
  catch (error) {
    if (!await workflowRefMissing(api, dispatch.request.ref, error)) throw error;
    return { ...identity({ request: dispatch.request, run }), outcome: execution.outcome, state: 'blocked', code: 'workflow-ref-missing', workflowRef: dispatch.request.ref, expectedWorkflowRevision: dispatch.request.workflowRevision, requestDigest: receipt.digest, requestCommentId: comment.id, refLookupStatus: error.status, nextAction: `Maintainer: reconcile the retained execution https://github.com/${repository}/actions/runs/${run.id} and select an existing workflow ref under a fresh owner request. Historical provenance remains authenticated; never resend this request or recreate its ref automatically.` };
  }
  const observation = workerFor(dispatch.request) === 'apply-product-change'
    ? ['completed', 'waiting', 'blocked'].includes(receipt.status) ? null : productApplyObservation({ prepare: jobs.jobs.find(job => job.name === 'Recheck product approval')?.conclusion, apply: jobs.jobs.find(job => job.name === 'Apply with the pinned ProductShape provider')?.conclusion, publish: jobs.jobs.find(job => job.name === 'Recheck and publish provider output')?.conclusion })
    : execution.observation;
  const evidence = run.status === 'completed' && ['failure', 'timed_out'].includes(run.conclusion) ? await readFailureEvidence(api, repository, dispatch.request, run, jobs.jobs, readArtifact) : undefined;
  const event = dispatch.request.event;
  const answered = dispatch.request.eventName === 'issue_comment' && event?.action === 'created' && event.issue?.number === issue.number && !event.issue.pull_request && event.comment?.user?.login === owner && event.comment.user.type === 'User' && typeof event.comment.body === 'string' && !!event.comment.body.trim() && !dispatch.request.feedbackKey;
  const stop = run.status === 'completed' && observation ? { run: String(run.id), attempt: String(run.run_attempt), observation, answerRetained: answered } : null;
  return { ...recoveryDecision({ ...dispatch, run, jobs: jobs.jobs, issue, comments, owner, revision, workflowRevision, evidence, execution, now }), dispatch, stop, run, jobs: jobs.jobs, revision, workflowRevision };
}

// Reporting is read-only so it can observe an active worker without acquiring its lease.
export async function observeRecovery(api, repository, owner, issueNumber, now = Date.now(), readArtifact = readActionsJson) {
  const issue = await api(`issues/${issueNumber}`), comments = await issueComments(api, issueNumber);
  const entries = [], invalid = [];
  for (const comment of comments.filter(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes('<!-- lighthouse-dispatch:'))) {
    try { entries.push({ comment, receipt: readDispatchReceipt(comment, repository, issueNumber) }); }
    catch {
      let receipt;
      try { const matches = [...comment.body.matchAll(/<!-- lighthouse-dispatch:(\{[^\n]*\}) -->/g)]; if (matches.length === 1) receipt = JSON.parse(matches[0][1]); } catch {}
      let worker = 'unknown';
      try { stagePath(workerFor(receipt)); worker = workerFor(receipt); } catch {}
      invalid.push({ issue: issueNumber, worker, outcome: 'unknown', state: 'uncertain', code: 'receipt-invalid', requestCommentId: comment.id, ...(receipt ? { rootId: receipt.recovery?.rootId ?? receipt.id, observedRunId: String(receipt.workerRunId) } : {}), nextAction: `Maintainer: inspect historical receipt https://github.com/${repository}/issues/${issueNumber}#issuecomment-${comment.id}. It cannot authenticate recovery; preserve its original bytes and reconcile its repository identity and effects.` });
    }
  }
  const unattended = comments.filter(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes('<!-- lighthouse-unattended:')).at(-1);
  if (!invalid.length && unattended && (!entries.length || unattended.id > entries.at(-1).comment.id)) return [];
  const latest = new Map();
  for (const entry of entries) latest.set(entry.receipt.recovery?.rootId ?? entry.receipt.id, entry);
  const observations = [...invalid];
  for (const { comment } of latest.values()) {
    const { dispatch, stop, run, jobs, revision, workflowRevision, ...observation } = await observeDispatch(api, repository, owner, comment, issue, comments, now, readArtifact);
    observations.push(observation);
  }
  return observations;
}

async function reservationEvent(api, issue) {
  let latest;
  for (let page = 1; page <= 10; page++) {
    const events = await api(`issues/${issue}/events?per_page=100&page=${page}`);
    if (!Array.isArray(events)) throw Error('Issue event inventory unavailable');
    for (const event of events) if (['labeled', 'unlabeled'].includes(event.event) && event.label?.name === 'agent-working') latest = event;
    if (events.length < 100) return latest;
  }
  throw Error('Issue event history exceeds recovery bounds');
}

// Release only a retained reservation from a completed, unpublished read-only worker.
export async function reconcileAbandonedReservation(api, repository, owner, issue, comments, observation, readArtifact = readActionsJson) {
  const { dispatch, run, jobs, revision, workflowRevision } = observation;
  if (!dispatch || !run || !['triage', 'refine'].includes(dispatch.request.stage) || workerFor(dispatch.request) !== dispatch.request.stage || run.status !== 'completed' || run.run_attempt !== 1 || !['failure', 'cancelled', 'timed_out'].includes(run.conclusion)) return false;
  if (issue.state !== 'open' || issue.pull_request || issue.user?.login !== owner || !issue.labels.some(l => l.name === 'agent-working') || issue.labels.some(l => ['human-working', 'future'].includes(l.name)) || dispatch.request.sourceRevision !== revision || dispatch.request.workflowRevision !== workflowRevision || dispatch.request.taskDigest !== intent(issue, comments, owner)) return false;
  if (comments.some(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes(`<!-- lighthouse-stop:${run.id}:${run.run_attempt} -->`))) return false;
  const prepare = jobs.find(job => job.name === 'Authorize and reserve issue');
  const agent = jobs.find(job => job.name === 'agent');
  const publish = jobs.find(job => job.name === 'Validate, publish and release');
  const step = publishStep(publish);
  if (prepare?.conclusion !== 'success' || !['failure', 'timed_out', 'cancelled', 'skipped'].includes(agent?.conclusion) || !(publish?.conclusion === 'skipped' || step?.conclusion === 'skipped')) return false;
  let snapshot;
  try { snapshot = await readArtifact(api, repository, run.id, `lighthouse-input-${issue.number}-${run.run_attempt}`, 'request.json'); } catch { return false; }
  if (snapshot?.runId !== digest(`${repository}:${issue.number}:${dispatch.request.stage}:${run.id}:${run.run_attempt}`) || snapshot.issue !== issue.number || snapshot.stage !== dispatch.request.stage || String(snapshot.workflowRunId) !== String(run.id) || snapshot.sourceRevision !== revision || snapshot.workflowRevision !== workflowRevision || snapshot.taskDigest !== dispatch.request.taskDigest || snapshot.dispatch?.commentId !== dispatch.commentId || snapshot.dispatch?.requestId !== dispatch.request.id || snapshot.dispatch?.digest !== dispatch.receipt.digest) return false;
  const event = await reservationEvent(api, issue.number);
  const start = Date.parse(run.run_started_at), end = Date.parse(run.updated_at), at = Date.parse(event?.created_at);
  if (!Number.isSafeInteger(event?.id) || event.id < 1 || !Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(at) || at < start || at > end || event.event !== 'labeled' || event.actor?.login !== 'github-actions[bot]' || event.actor.type !== 'Bot') return false;
  const claim = { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest };
  await checkDispatchClaim(api, repository, issue.number, claim, run.id);
  const fresh = await api(`issues/${issue.number}`), current = await issueComments(api, issue.number), repo = await api('');
  if (fresh.state !== 'open' || fresh.pull_request || fresh.user?.login !== owner || !fresh.labels.some(l => l.name === 'agent-working') || fresh.labels.some(l => ['human-working', 'future'].includes(l.name)) || intent(fresh, current, owner) !== dispatch.request.taskDigest || (await api(`commits/${encodeURIComponent(repo.default_branch)}`)).sha !== revision || (await api(`commits/${encodeURIComponent(dispatch.request.ref)}`)).sha !== workflowRevision) return false;
  if (current.some(c => Number(c.id) > Number(dispatch.commentId) && c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes('<!-- lighthouse-dispatch:'))) return false;
  if (current.some(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes(`<!-- lighthouse-stop:${run.id}:${run.run_attempt} -->`))) return false;
  if ((await reservationEvent(api, issue.number))?.id !== event.id) return false;
  await checkDispatchClaim(api, repository, issue.number, claim, run.id);
  await api(`issues/${issue.number}/labels/agent-working`, 'DELETE');
  issue.labels = fresh.labels.filter(l => l.name !== 'agent-working');
  return true;
}

// A uniquely authenticated preparation failure can be recorded as failed only
// when the agent and publisher were skipped. It never authorizes a new dispatch.
export async function reconcilePreparationFailure(api, repository, owner, issueNumber, commentId, runId, readArtifact = readActionsJson) {
  const run = await api(`actions/runs/${runId}`);
  if (run.status !== 'completed' || !['failure', 'timed_out'].includes(run.conclusion) || run.run_attempt !== 1) return false;
  const dispatch = await loadDispatch(api, repository, owner, issueNumber, commentId, run, readArtifact);
  if (dispatch.receipt.workerRunId && String(dispatch.receipt.workerRunId) !== String(run.id) || !['requested', 'running', 'unknown', 'failed'].includes(dispatch.receipt.status) || dispatch.request.worker || !['triage', 'refine'].includes(dispatch.request.stage)) return false;
  const inventory = await api(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
  if (!Array.isArray(inventory.jobs) || inventory.total_count !== inventory.jobs.length || inventory.total_count > 100) return false;
  const prepare = inventory.jobs.find(job => job.name === 'Authorize and reserve issue');
  const agent = inventory.jobs.find(job => job.name === 'agent');
  const publish = inventory.jobs.find(job => job.name === 'Validate, publish and release');
  if (!['failure', 'timed_out'].includes(prepare?.conclusion) || agent?.conclusion !== 'skipped' || publish?.conclusion !== 'skipped') return false;
  const issue = await api(`issues/${issueNumber}`), comments = await issueComments(api, issueNumber), repo = await api('');
  const revision = (await api(`commits/${encodeURIComponent(repo.default_branch)}`)).sha;
  const workflowRevision = (await api(`commits/${encodeURIComponent(dispatch.request.ref)}`)).sha;
  if (issue.state !== 'open' || issue.pull_request || issue.user?.login !== owner || issue.labels.some(label => ['agent-working', 'human-working', 'future', 'needs-info', 'waiting-review'].includes(label.name)) || dispatch.request.sourceRevision !== revision || dispatch.request.workflowRevision !== workflowRevision || intent(issue, comments, owner) !== dispatch.request.taskDigest || comments.some(comment => Number(comment.id) > Number(commentId) && comment.user?.login === 'github-actions[bot]' && comment.user.type === 'Bot' && comment.body?.includes('<!-- lighthouse-dispatch:'))) return false;
  if (!dispatch.receipt.workerRunId && !await claimDispatch(api, repository, dispatch, run.id)) return false;
  await finishDispatch(api, repository, issueNumber, commentId, run.id, 'failed');
  await publishObservedStop(api, { repository, issue: issueNumber, stage: dispatch.request.stage, run: String(run.id), attempt: String(run.run_attempt), sourceRevision: dispatch.request.sourceRevision, dispatch: { commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest }, observation: 'preparation-failure' });
  return true;
}

// Restore only a completed, read-only stage whose authority and label still match.
export async function reconcilePublishedStage(api, repository, owner, issue, comments, observation, readArtifact = readActionsJson) {
  const { dispatch, run, jobs = [], revision, workflowRevision } = observation;
  if (!dispatch || !run) return 'not-applicable';
  const publication = jobs.find(j => j.name === 'Validate, publish and release');
  const publish = publishStep(publication);
  const publicationObserved = ['failure', 'timed_out', 'cancelled', 'success'].includes(run.conclusion) && jobs.find(j => j.name === 'agent')?.conclusion === 'success' && ['failure', 'timed_out', 'cancelled', 'success'].includes(publish?.conclusion);
  const interrupted = publicationObserved && ['running', 'unknown'].includes(dispatch.receipt.status);
  const completed = (run.conclusion === 'success' || publicationObserved) && ['completed', 'waiting', 'blocked'].includes(dispatch.receipt.status);
  if (run.status !== 'completed' || (!completed && !interrupted) || run.run_attempt !== 1 || !['triage', 'refine'].includes(dispatch.request.stage) || dispatch.request.worker) return 'not-applicable';
  const id = digest(`${repository}:${issue.number}:${dispatch.request.stage}:${run.id}:${run.run_attempt}`);
  const marker = `<!-- lighthouse-actions:${id} -->`;
  if (!interrupted && comments.some(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes(marker))) return 'present';
  const incompatibleStage = l => ['triage', 'refine', 'propose', 'implement'].includes(l.name) && (!interrupted || l.name !== dispatch.request.stage);
  if (issue.state !== 'open' || issue.pull_request || issue.user?.login !== owner || issue.labels.some(l => ['agent-working', 'human-working'].includes(l.name) || incompatibleStage(l)) || dispatch.request.sourceRevision !== revision || dispatch.request.workflowRevision !== workflowRevision || dispatch.request.taskDigest !== intent(issue, comments, owner)) return 'uncertain';
  let snapshot, envelope;
  try {
    snapshot = await readArtifact(api, repository, run.id, `lighthouse-input-${issue.number}-${run.run_attempt}`, 'request.json');
    envelope = await readArtifact(api, repository, run.id, `lighthouse-result-${issue.number}-${run.run_attempt}`, 'envelope.json');
  } catch { return 'uncertain'; }
  if (snapshot?.runId !== id || snapshot.issue !== issue.number || snapshot.stage !== dispatch.request.stage || String(snapshot.workflowRunId) !== String(run.id) || snapshot.sourceRevision !== revision || snapshot.workflowRevision !== workflowRevision || snapshot.taskDigest !== dispatch.request.taskDigest || snapshot.autoImplement !== (dispatch.request.autoImplement === true) || snapshot.dispatch?.requestId !== dispatch.request.id || snapshot.dispatch?.digest !== dispatch.receipt.digest || snapshot.dispatch?.commentId !== dispatch.commentId || validateStageEnvelope(envelope, snapshot).length) return 'uncertain';
  const result = envelope.result;
  if (!['passed', 'blocked'].includes(result.status)) return 'uncertain';
  const question = result.status === 'blocked' ? pendingQuestion(result.output?.handoff?.question) : null;
  const expectedStatus = result.status === 'passed' ? 'completed' : question ? 'waiting' : 'blocked';
  if (!interrupted && dispatch.receipt.status !== expectedStatus) return 'uncertain';
  const projection = resultHandoffState({ status: result.status, stage: snapshot.stage, question });
  if ((projection.label && !issue.labels.some(l => l.name === projection.label) && !(interrupted && issue.labels.some(l => l.name === snapshot.stage))) || issue.labels.some(l => ['ready', 'triaged', 'needs-info', 'waiting-review', 'execution-failed', 'pr-draft', 'pr-ready'].includes(l.name) && l.name !== projection.label)) return 'uncertain';
  let action = question ? `Owner: ${question} Reply here.` : 'None.';
  let next = question ? `The answer will be checked against this question before ${snapshot.stage} continues.` : 'Any continuation follows the configured authorization.';
  if (snapshot.stage === 'refine' && result.status === 'passed') {
    const paused = issue.labels.some(l => l.name === 'future');
    action = !snapshot.autoImplement ? 'Owner: review the refinement and request the next authorized stage through the configured workflow.' : paused ? 'Owner: remove the future label when implementation may resume.' : 'None.';
    next = !snapshot.autoImplement ? 'No automatic continuation is configured for this refinement.' : paused ? 'The workflow will recheck the authorized implementation request.' : 'The workflow will request implementation under the configured continuation policy; the owner can pause it with the future label.';
  } else if (result.status === 'blocked' && !question) action = visibleNextAction(result.nextAction);
  if (interrupted && snapshot.autoImplement && result.status === 'passed') { action = 'Owner: inspect the restored result and request the next authorized stage.'; next = 'The interrupted execution did not confirm an automatic continuation.'; }
  const body = handoff({ status: projection.status, stage: snapshot.stage, happened: `A previous handoff was restored from retained execution evidence.\n\n${envelope.effect.body}`, action, next, details: `Outcome: ${result.status}\n\n[Workflow run](https://github.com/${repository}/actions/runs/${run.id}) · source \`${snapshot.sourceRevision}\`\n\n${marker}\n<!-- lighthouse-result:${digest(JSON.stringify(envelope))} -->\n<!-- lighthouse-handoff:v1 -->\n<!-- lighthouse-stage:${snapshot.stage}:${result.status} -->${question ? '\n<!-- lighthouse-question -->' : ''}` });
  await checkDispatchClaim(api, repository, issue.number, { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest }, run.id);
  const fresh = await api(`issues/${issue.number}`), freshComments = await issueComments(api, issue.number);
  const currentRepo = await api(''), currentRevision = (await api(`commits/${encodeURIComponent(currentRepo.default_branch)}`)).sha;
  if (currentRevision !== revision || (await api(`commits/${encodeURIComponent(dispatch.request.ref)}`)).sha !== workflowRevision || fresh.state !== 'open' || fresh.user?.login !== owner || fresh.pull_request || fresh.labels.some(l => ['agent-working', 'human-working'].includes(l.name) || incompatibleStage(l)) || (projection.label && !fresh.labels.some(l => l.name === projection.label) && !(interrupted && fresh.labels.some(l => l.name === snapshot.stage))) || fresh.labels.some(l => ['ready', 'triaged', 'needs-info', 'waiting-review', 'execution-failed', 'pr-draft', 'pr-ready'].includes(l.name) && l.name !== projection.label) || intent(fresh, freshComments, owner) !== dispatch.request.taskDigest) return 'uncertain';
  if (freshComments.some(c => c.user?.login === 'github-actions[bot]' && Number(c.id) > Number(dispatch.commentId) && c.body?.includes('<!-- lighthouse-dispatch:'))) return 'uncertain';
  if (interrupted && fresh.labels.some(l => l.name === snapshot.stage)) {
    if (projection.label && !fresh.labels.some(l => l.name === projection.label)) {
      await checkDispatchClaim(api, repository, issue.number, { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest }, run.id);
      await api(`issues/${issue.number}/labels`, 'POST', { labels: [projection.label] });
    }
    await checkDispatchClaim(api, repository, issue.number, { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest }, run.id);
    await api(`issues/${issue.number}/labels/${snapshot.stage}`, 'DELETE');
  }
  if (freshComments.some(c => c.user?.login === 'github-actions[bot]' && c.body?.includes(marker))) {
    if (interrupted) await finishDispatch(api, repository, issue.number, dispatch.commentId, run.id, question ? 'question' : result.status);
    return 'present';
  }
  await checkDispatchClaim(api, repository, issue.number, { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest }, run.id);
  await api(`issues/${issue.number}/comments`, 'POST', { body });
  if (interrupted) await finishDispatch(api, repository, issue.number, dispatch.commentId, run.id, question ? 'question' : result.status);
  return 'restored';
}

// Restore an uncertain handoff only for the latest authenticated unattended attempt.
export async function reconcileUnattendedStop(api, repository, owner, issue, comments) {
  if (issue.state !== 'open' || issue.pull_request || issue.user?.login !== owner) return 'not-applicable';
  const relevant = comments.filter(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && /<!-- lighthouse-(?:unattended:|unattended-recovery:|dispatch:|actions:|stop:)/.test(c.body ?? ''));
  const last = relevant.at(-1);
  const heading = last?.body?.match(/^(?:## )?(?:Working|Requested|Queued) · (ff|hotfix)\b/);
  const runMatch = last?.body?.match(/\[Execution\]\(https:\/\/github\.com\/[^/]+\/[^/]+\/actions\/runs\/([1-9][0-9]*)\)/);
  if (!heading || !runMatch || !last.body.includes(`https://github.com/${repository}/actions/runs/${runMatch[1]}`)) return 'not-applicable';
  const route = heading[1], runId = runMatch[1];
  const marker = `<!-- lighthouse-unattended:${digest(JSON.stringify({ repository, issue: issue.number, route, run: runId }))} -->`;
  if (!last.body.includes(marker)) return 'uncertain';
  const run = await api(`actions/runs/${runId}`);
  if (run?.repository?.full_name !== repository || run.path !== '.github/workflows/lighthouse-sdlc-unattended.yml' || run.event !== 'workflow_dispatch' || run.actor?.login !== owner || run.triggering_actor?.login !== owner || run.display_title !== `${route} #${issue.number} · ${owner}` || run.run_attempt !== 1) return 'uncertain';
  if (run.status !== 'completed' || !['success', 'failure', 'timed_out', 'cancelled'].includes(run.conclusion)) return 'not-applicable';
  const fresh = await api(`issues/${issue.number}`), latest = await issueComments(api, issue.number);
  const current = latest.filter(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && /<!-- lighthouse-(?:unattended:|unattended-recovery:|dispatch:|actions:|stop:)/.test(c.body ?? '')).at(-1);
  if (fresh.state !== 'open' || fresh.user?.login !== owner || current?.id !== last.id) return 'uncertain';
  const reservation = fresh.labels.some(l => l.name === 'agent-working') ? ' The agent-working reservation remains; verify ownership before releasing it.' : '';
  const body = handoff({ status: run.conclusion === 'success' ? 'unknown' : run.conclusion === 'cancelled' ? 'cancelled' : 'failed', stage: route, happened: `The unattended execution ended ${run.conclusion}, but its terminal handoff is missing. Publication and integration effects have not been confirmed.`, action: `Workflow maintainer: inspect the execution, artifacts, issue and any candidate PR before resuming.${reservation}`, next: 'Do not retry or release a reservation until the observed effects and current ownership are reconciled.', link: `[Execution](https://github.com/${repository}/actions/runs/${runId})`, details: `<!-- lighthouse-unattended-recovery:${runId}:1 -->` });
  await api(`issues/${issue.number}/comments`, 'POST', { body });
  return 'restored';
}

// Called again by the worker, before claiming a maintenance-created retry.
export async function verifyRecoveryOrigin(api, repository, owner, dispatch, parent, readArtifact, depth, revalidate = false) {
  const r = dispatch.request, retry = r.recovery;
  if (retry?.kind === 'before-admission') return verifyAdmissionRecovery(api, repository, owner, dispatch, parent, readArtifact, revalidate);
  if (parent.path !== maintenancePath || !retry || !Number.isSafeInteger(retry.attempt) || retry.attempt < 1 || retry.attempt > retryLimit || !/^[1-9][0-9]*$/.test(String(retry.previousComment))) throw Error('Invalid recovery origin');
  const comment = await api(`issues/comments/${retry.previousComment}`);
  const receipt = readDispatchReceipt(comment, repository, r.issue);
  if (!receipt.workerRunId) throw Error('Cannot recover unconfirmed dispatch');
  const priorRun = await api(`actions/runs/${receipt.workerRunId}`);
  const prior = await loadDispatch(api, repository, owner, r.issue, comment.id, priorRun, readArtifact, depth + 1);
  if (retry.rootId !== (prior.request.recovery?.rootId ?? prior.request.id) || retry.attempt !== (prior.request.recovery?.attempt ?? 0) + 1) throw Error('Recovery chain or budget changed');
  const originalFields = value => Object.fromEntries(Object.entries(value).filter(([key]) => !['id', 'routerRunId', 'routerAttempt', 'routerRevision', 'routerRef', 'routerEventName', 'recovery'].includes(key)).sort(([a], [b]) => a.localeCompare(b)));
  if (JSON.stringify(originalFields(r)) !== JSON.stringify(originalFields(prior.request))) throw Error('Recovery changed the original authorization');
  if (!revalidate) return;
  const jobs = await api(`actions/runs/${priorRun.id}/attempts/${priorRun.run_attempt}/jobs?per_page=100`);
  if (!Array.isArray(jobs.jobs) || !Number.isSafeInteger(jobs.total_count) || jobs.total_count !== jobs.jobs.length || jobs.total_count > 100) throw Error('Execution job inventory is incomplete or exceeds recovery bounds');
  const issue = await api(`issues/${r.issue}`), comments = await issueComments(api, r.issue), repo = await api('');
  const revision = (await api(`commits/${encodeURIComponent(repo.default_branch)}`)).sha;
  const workflowRevision = (await api(`commits/${encodeURIComponent(r.ref)}`)).sha;
  const evidence = await readFailureEvidence(api, repository, prior.request, priorRun, jobs.jobs, readArtifact);
  const decision = recoveryDecision({ ...prior, run: priorRun, jobs: jobs.jobs, issue, comments, owner, revision, workflowRevision, evidence });
  if (decision.state !== 'retryable') throw Error(`Recovery no longer authorized: ${decision.code}`);
}

export async function prepareRecovery(api, repository, owner, issueNumber, parent, enabled, now = Date.now(), readArtifact = readActionsJson, { saveCiRecovery, saveCompletionRecovery, ciTrigger = null, admissionWake } = {}) {
  const completionWake = parent.event === 'workflow_run' || parent.actor?.login === 'github-actions[bot]' || !!admissionWake;
  if (completionWake && admissionWake?.issue !== issueNumber) return { observations: [] };
  const issue = await api(`issues/${issueNumber}`), comments = await issueComments(api, issueNumber);
  if (!completionWake) await reconcileUnattendedStop(api, repository, owner, issue, comments);
  const entries = comments.filter(c => c.user?.login === 'github-actions[bot]' && c.body.includes('<!-- lighthouse-dispatch:')).map(comment => ({ comment, receipt: readDispatchReceipt(comment, repository, issueNumber) }));
  const unattended = comments.filter(c => c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes('<!-- lighthouse-unattended:')).at(-1);
  if (unattended && (!entries.length || unattended.id > entries.at(-1).comment.id)) return { observations: [] };
  const latest = new Map();
  for (const entry of entries) latest.set(entry.receipt.recovery?.rootId ?? entry.receipt.id, entry);
  const observations = [];
  const currentRoot = entries.at(-1)?.receipt.recovery?.rootId ?? entries.at(-1)?.receipt.id;
  for (const { comment } of latest.values()) {
    const observation = await observeDispatch(api, repository, owner, comment, issue, comments, now, readArtifact);
    const { dispatch, stop, run, jobs, revision, workflowRevision, ...publicObservation } = observation;
    if (completionWake && (!observation.admissionRejected || admissionWake.runId !== String(run.id) || admissionWake.attempt !== run.run_attempt || admissionWake.revision !== run.head_sha || admissionWake.commentId !== comment.id)) continue;
    if (observation.admissionRejected) {
      const { admissionRejected, confirmed, ...visible } = publicObservation;
      observations.push(visible);
      if (observation.rootId !== currentRoot || enabled !== true) continue;
      await reconcileAdmissionRejection(api, repository, observation);
      if (observation.state !== 'retryable') continue;
      const freshIssue = await api(`issues/${issueNumber}`), freshComments = await issueComments(api, issueNumber);
      const fresh = await observeDispatch(api, repository, owner, await api(`issues/comments/${comment.id}`), freshIssue, freshComments, now, readArtifact);
      if (fresh.state !== 'retryable') continue;
      const request = admissionRetryRequest({ ...fresh, ...(completionWake ? { wake: admissionWake } : {}) }, parent);
      const recorded = await recordDispatch(api, repository, request);
      return { observations, ...(recorded.send ? { request, commentId: recorded.comment.id } : {}) };
    }
    if (observation.rootId === currentRoot) {
      const completion = await reconcileCompletion(api, repository, owner, issue, observation, parent, enabled, { readArtifact, save: saveCompletionRecovery });
      if (completion) Object.assign(publicObservation, completion);
      if (completion?.state === 'reconciled' && observation.stop?.observation !== 'cleanup-failure') observation.stop = null;
      const ci = await reconcilePublishedCi(api, repository, owner, issue, comments, observation, parent, enabled, now, { readArtifact, save: saveCiRecovery, ciTrigger });
      if (ci) Object.assign(publicObservation, ci);
      if (await reconcileAbandonedReservation(api, repository, owner, issue, comments, observation, readArtifact)) Object.assign(publicObservation, { state: 'reconciled', code: 'reservation-released', nextAction: 'Follow the retained outcome before requesting further work.' });
      const preparationRun = observation.observedRunId ?? run?.id;
      if (preparationRun && observation.code !== 'dispatch-origin-unavailable' && await reconcilePreparationFailure(api, repository, owner, issueNumber, comment.id, preparationRun, readArtifact)) { observation.stop = null; Object.assign(publicObservation, { state: 'reconciled', code: 'preparation-failed', nextAction: 'Inspect the confirmed failed execution before requesting new work.' }); }
      const reconciliation = await reconcilePublishedStage(api, repository, owner, issue, comments, observation, readArtifact);
      if (reconciliation === 'restored' || reconciliation === 'present') {
        if (observation.stop?.observation !== 'cleanup-failure') observation.stop = null;
        if (run?.conclusion === 'failure') Object.assign(publicObservation, { state: 'reconciled', code: 'handoff-restored', nextAction: 'Follow the restored handoff.' });
      }
      if (reconciliation === 'uncertain') Object.assign(publicObservation, { state: 'uncertain', code: 'handoff-unconfirmed', nextAction: 'Inspect the retained result and current issue state before restoring its handoff.' });
    }
    observations.push(publicObservation);
    if (observation.stop && observation.rootId === currentRoot) await publishObservedStop(api, { repository, issue: issueNumber, stage: dispatch.request.stage, ...observation.stop, recovery: publicObservation, sourceRevision: dispatch.request.sourceRevision, dispatch: { commentId: dispatch.commentId, requestId: dispatch.request.id, digest: dispatch.receipt.digest } });
    if (publicObservation.state !== 'retryable' || enabled !== true || observation.rootId !== currentRoot) continue;
    const freshIssue = await api(`issues/${issueNumber}`), freshComments = await issueComments(api, issueNumber);
    if (freshComments.some(c => Number(c.id) > Number(comment.id) && c.user?.login === 'github-actions[bot]' && c.user.type === 'Bot' && c.body?.includes('<!-- lighthouse-dispatch:'))) continue;
    const freshObservation = await observeDispatch(api, repository, owner, comment, freshIssue, freshComments, now, readArtifact);
    if (freshObservation.state !== 'retryable') continue;
    const attempt = observation.attempt + 1;
    const request = { ...dispatch.request, id: recoveryId(repository, observation.rootId, attempt), routerRunId: String(parent.id), routerAttempt: parent.run_attempt, routerRevision: parent.head_sha, routerRef: parent.head_branch, routerEventName: parent.event, recovery: { rootId: observation.rootId, previousComment: comment.id, attempt } };
    const recorded = await recordDispatch(api, repository, request);
    // One new retry per issue per maintenance execution, even if several historical roots failed.
    return { observations, ...(recorded.send ? { request, commentId: recorded.comment.id } : {}) };
  }
  return { observations };
}
