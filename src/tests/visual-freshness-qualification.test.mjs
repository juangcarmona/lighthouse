import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { assertAuthority, capturePlan, recoverCapture } from './qualify-visual-freshness.mjs';
import { validateVisualRequirements } from '../packages/sdlc/src/visual-evidence.mjs';

const revision = 'a'.repeat(40), candidate = 'b'.repeat(40);
function fixture() {
  const env = { GITHUB_REPOSITORY: 'juangcarmona/lighthouse', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main',
    GITHUB_SHA: revision, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' };
  const repo = { id: 1427668548, full_name: env.GITHUB_REPOSITORY, owner: { id: 7 }, default_branch: 'main' };
  const run = { id: 123, run_attempt: 1, repository: { id: repo.id, full_name: repo.full_name }, actor: { id: 7 }, triggering_actor: { id: 7 },
    path: '.github/workflows/lighthouse-visual-freshness-qualification.yml', event: 'workflow_dispatch', status: 'in_progress', head_sha: revision };
  const observations = new Map([['', repo], ['actions/runs/123/attempts/1', run], ['commits/main', { sha: revision }], [`git/commits/${revision}`, { tree: { sha: candidate } }]]);
  const api = async (path, method = 'GET') => { assert.equal(method, 'GET'); assert.ok(observations.has(path)); return observations.get(path); };
  return { env, repo, run, observations, api };
}

test('qualification authenticates its exact live workflow and source without mutation', async () => {
  const f = fixture();
  await assertAuthority(f.api, f.env, candidate);
});

test('wrong repository, actors, origin, attempt, source and moved default branch refuse qualification', async () => {
  for (const mutate of [
    f => { f.repo.id++; }, f => { f.run.repository.id++; }, f => { f.run.repository.full_name = 'other/repository'; },
    f => { f.run.actor.id++; }, f => { f.run.triggering_actor.id++; }, f => { f.run.path = '.github/workflows/ci.yml'; },
    f => { f.run.event = 'push'; }, f => { f.run.status = 'completed'; }, f => { f.run.id++; }, f => { f.run.run_attempt++; },
    f => { f.run.head_sha = candidate; }, f => { f.observations.get('commits/main').sha = candidate; },
    f => { f.observations.get(`git/commits/${revision}`).tree.sha = revision; }, f => { f.env.GITHUB_REF = 'refs/heads/other'; },
  ]) { const f = fixture(); mutate(f); await assert.rejects(assertAuthority(f.api, f.env, candidate)); }
});

test('the qualification declares real paired light/wide and dark/narrow routes, dialog and focus states', () => {
  const plan = validateVisualRequirements(capturePlan());
  assert.equal(plan.required.length, 4);
  for (const appearance of ['light', 'dark']) {
    const items = plan.required.filter(item => item.appearance === appearance);
    assert.deepEqual(items.map(item => item.kind), ['before', 'candidate']);
    for (const item of items) {
      assert.equal(item.route, '/gallery/');
      assert.ok(item.assertions.some(assertion => assertion.selector === '#item-title:focus'));
    }
  }
});

test('only explicit main-branch owner dispatch captures; publishing is isolated and waits for capture', async () => {
  const content = await readFile(new URL('../../.github/workflows/lighthouse-visual-freshness-qualification.yml', import.meta.url), 'utf8');
  const workflow = parse(content);
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(workflow.permissions, {});
  assert.equal(workflow.jobs.capture.permissions.contents, 'read');
  assert.equal(workflow.jobs.publish.permissions.contents, 'write');
  assert.equal(workflow.jobs.publish['runs-on'], 'ubuntu-24.04');
  assert.equal(workflow.jobs.publish.needs, 'capture');
  assert.ok(workflow.jobs.capture.if.includes('github.triggering_actor == github.repository_owner'));
  assert.ok(workflow.jobs.capture.if.includes('github.event.repository.default_branch'));
  assert.equal(workflow.jobs.capture['timeout-minutes'], 10);
  assert.doesNotMatch(content, /authVolume|auth-volume|secrets\.|opencode run|--privileged/);
  assert.match(content, /@juangcarmona\/lighthouse-sdlc@0\.31\.0/);
});

test('interruption recovery inspects only this exact attempt and refuses foreign or symlinked journals', async t => {
  for (const kind of ['owned', 'foreign', 'symlink']) {
    const root = await mkdtemp(join(tmpdir(), 'visual-qualification-recovery-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, 'ownership'));
    const request = { repository: 'owner/repo', workflowRunId: '123', attempt: 1 };
    const path = join(root, 'ownership', 'a'.repeat(64) + '.json');
    const identity = kind === 'foreign' ? { ...request, workflowRunId: '124' } : request;
    if (kind === 'symlink') {
      await writeFile(join(root, 'elsewhere.json'), JSON.stringify({ identity }));
      await symlink(join(root, 'elsewhere.json'), path);
    } else await writeFile(path, JSON.stringify({ identity }));
    let recoveries = 0;
    const sdk = async name => {
      assert.equal(name, 'execution-cleanup');
      return { recoverExecutionOwners: directory => { assert.equal(directory, join(root, 'ownership')); recoveries++; return []; } };
    };
    if (kind === 'owned') { await recoverCapture({ sdk, root, request }); assert.equal(recoveries, 1); }
    else { await assert.rejects(recoverCapture({ sdk, root, request })); assert.equal(recoveries, 0); }
  }
});
