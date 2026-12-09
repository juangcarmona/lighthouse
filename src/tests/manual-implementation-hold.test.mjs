import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const adapter = process.env.LIGHTHOUSE_TEST_PACKED_SDLC ? join(process.env.LIGHTHOUSE_TEST_PACKED_SDLC, 'src/issue-actions.mjs') : new URL('../packages/sdlc/src/issue-actions.mjs', import.meta.url).pathname;

test('manual implementation publishes one held handoff and requires explicit continuation after future', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lighthouse-manual-hold-'));
  const statePath = join(dir, 'state.json'), output = join(dir, 'output'), summary = join(dir, 'summary');
  const event = { inputs: { issue: '18', stage: 'implement', workflow: 'stage' } };
  const issue = { number: 18, title: 'Held request', body: 'Preserve the hold.', state: 'open', user: { login: 'owner', type: 'User' }, labels: [{ name: 'future' }] };
  try {
    await writeFile(statePath, JSON.stringify({ issue, comments: [], calls: [] }));
    await writeFile(join(dir, 'mock.mjs'), `
      import { readFileSync, writeFileSync } from 'node:fs';
      const statePath = ${JSON.stringify(statePath)};
      globalThis.fetch = async (url, options = {}) => {
        const path = new URL(url).pathname.replace('/repos/owner/repo', '').slice(1);
        const state = JSON.parse(readFileSync(statePath));
        const method = options.method ?? 'GET';
        state.calls.push({ path, method });
        writeFileSync(statePath, JSON.stringify(state));
        if (state.failure === path && (!state.failureMethod || state.failureMethod === method)) return Response.json({ message: 'Fixture unavailable' }, { status: 503 });
        if (path === 'issues/18/comments') {
          if (method === 'GET') return Response.json(state.comments);
          if (method === 'POST') {
            const comment = { id: state.comments.length + 20, user: { login: 'github-actions[bot]', type: 'Bot' }, issue_url: 'https://api.github.com/repos/owner/repo/issues/18', html_url: 'https://github.com/owner/repo/issues/18#issuecomment-20', ...JSON.parse(options.body) };
            state.comments.push(comment);
            writeFileSync(statePath, JSON.stringify(state));
            return Response.json(comment);
          }
        }
        if (method === 'GET') {
          if (path === 'issues/18') return Response.json(state.issue);
          if (path === '') return Response.json({ default_branch: 'main' });
          if (path === 'commits/main') return Response.json({ sha: 'a'.repeat(40) });
          if (path === 'actions/runs/123/attempts/1') return Response.json({ head_sha: 'a'.repeat(40), head_branch: 'main' });
          if (path === 'actions/runs') return Response.json({ total_count: 0, workflow_runs: [] });
          if (path === 'pulls') return Response.json([]);
        }
        throw Error('Unexpected API effect: ' + method + ' ' + path);
      };
    `);
    const state = async () => JSON.parse(await readFile(statePath, 'utf8'));
    const run = async (command, options = {}) => {
      await writeFile(join(dir, 'event.json'), JSON.stringify(options.event ?? event));
      await writeFile(output, ''); await writeFile(summary, '');
      return spawnSync(process.execPath, ['--import', join(dir, 'mock.mjs'), adapter, command], {
        encoding: 'utf8', timeout: 20000, env: { ...process.env, GITHUB_REPOSITORY: 'owner/repo', GITHUB_REPOSITORY_OWNER: 'owner', GITHUB_ACTOR: 'owner', GITHUB_TRIGGERING_ACTOR: 'owner', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_EVENT_PATH: join(dir, 'event.json'), GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary, LIGHTHOUSE_RUN_DIR: join(dir, 'request'), LIGHTHOUSE_ENABLED_STAGES: 'implement', LIGHTHOUSE_PRODUCT_CHANGE_ENABLED: 'false', LIGHTHOUSE_EPIC_ENABLED: 'false', RUNNER_TEMP: dir, GH_TOKEN: 'fixture', ...options.env }
      });
    };
    assert.equal((await run('route')).status, 0);
    assert.match(await readFile(output, 'utf8'), /^run=true$/m);
    for (const attempt of ['1', '2']) {
      const result = await run('dispatch-prepare', { env: { GITHUB_RUN_ATTEMPT: attempt } });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(await readFile(output, 'utf8'), 'send=false\n');
      assert.match(await readFile(summary, 'utf8'), /Implementation paused by future label.*No worker dispatched/);
    }
    const held = await state();
    assert.equal(held.comments.length, 1);
    assert.match(held.comments[0].body, /Blocked · implement/);
    assert.match(held.comments[0].body, /future/);
    assert.match(held.comments[0].body, /remove.*future.*request implement again/i);
    assert.match(held.comments[0].body, /does not authorize merge/);
    assert.match(held.comments[0].body, /actions\/runs\/123/);
    assert.equal(held.calls.filter(call => call.method !== 'GET').length, 1);
    assert.ok(!JSON.stringify(held).includes('lighthouse-dispatch:'));
    assert.deepEqual((await readdir(dir)).filter(name => name === 'request'), []);
    assert.deepEqual(held.issue, issue);

    for (const [change, env, error] of [
      [{}, { GITHUB_TRIGGERING_ACTOR: 'outsider' }, /Dispatch actor is not authorized/],
      [{}, { GITHUB_ACTOR: 'outsider' }, /Dispatch actor is not authorized/],
      [{ labels: [{ name: 'future' }, { name: 'human-working' }] }, {}, /Issue not eligible/],
      [{ labels: [{ name: 'future' }, { name: 'agent-working' }] }, {}, /Issue not eligible/],
      [{ user: { login: 'outsider', type: 'User' } }, {}, /Issue not eligible/],
      [{ state: 'closed' }, {}, /Issue not eligible/],
      [{}, { LIGHTHOUSE_STAGE: 'refine' }, /Stage dispatch is not authorized/]
    ]) {
      await writeFile(statePath, JSON.stringify({ ...held, issue: { ...issue, ...change }, calls: [] }));
      const result = await run('dispatch-prepare', { env });
      assert.equal(result.status, 1);
      assert.match(result.stderr, error);
      assert.ok((await state()).calls.every(call => call.method === 'GET'));
    }
    for (const failureMethod of ['GET', 'POST']) {
      await writeFile(statePath, JSON.stringify({ ...held, comments: [], failure: 'issues/18/comments', failureMethod, calls: [] }));
      const unavailable = await run('dispatch-prepare');
      assert.equal(unavailable.status, 1);
      assert.match(unavailable.stderr, /503/);
      assert.equal(await readFile(output, 'utf8'), '');
      assert.equal((await state()).comments.length, 0);
    }

    await writeFile(statePath, JSON.stringify({ ...held, issue: { ...issue, labels: [] }, calls: [] }));
    const removed = { action: 'unlabeled', label: { name: 'future' }, issue: { ...issue, labels: [] } };
    assert.equal((await run('route', { event: removed, env: { GITHUB_EVENT_NAME: 'issues' } })).status, 0);
    assert.match(await readFile(output, 'utf8'), /^run=false$/m);
    assert.equal((await state()).comments.length, 1);
    const resumed = await run('dispatch-prepare');
    assert.equal(resumed.status, 0, resumed.stderr);
    assert.match(await readFile(output, 'utf8'), /^send=true$/m);
    const continued = await state();
    assert.equal(continued.comments.length, 2);
    assert.match(continued.comments[1].body, /lighthouse-dispatch:/);
    assert.ok(continued.calls.filter(call => call.method !== 'GET').every(call => call.path === 'issues/18/comments'));
    const request = JSON.parse(await readFile(join(dir, 'request/dispatch.json'), 'utf8'));
    assert.equal(request.stage, 'implement');
    assert.equal(request.eventName, 'workflow_dispatch');
    assert.deepEqual(request.event, event);
    assert.equal(request.handoff, false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
