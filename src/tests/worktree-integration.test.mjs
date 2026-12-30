import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyWorktreeIntegration } from '../packages/sdlc/src/worktree-integration.mjs';

const head = 'a'.repeat(40), merge = 'b'.repeat(40);
const expected = { repository: 'owner/repo', repositoryId: 123, pullNumber: 7, base: 'main', head };
const repository = { id: 123, full_name: 'owner/repo' };
const pull = () => ({ number: 7, state: 'closed', merged: true, merged_at: '2026-01-01T00:00:00Z', merge_commit_sha: merge, base: { ref: 'main', repo: repository }, head: { sha: head, repo: repository } });

test('accepts a merged pull request whose squash commit differs from its head', () => {
  assert.deepEqual(verifyWorktreeIntegration(expected, repository, pull()), { valid: true, problems: [] });
});

test('rejects missing or mismatched integration evidence', () => {
  for (const change of [
    p => { p.merged = false; }, p => { p.merge_commit_sha = null; }, p => { p.head.sha = 'c'.repeat(40); },
    p => { p.base.ref = 'other'; }, p => { p.base.repo = { ...repository, id: 99 }; },
    p => { p.head.repo = null; }, p => { p.number = 8; },
  ]) {
    const p = pull(); change(p);
    assert.equal(verifyWorktreeIntegration(expected, repository, p).valid, false);
  }
  assert.equal(verifyWorktreeIntegration(expected, { ...repository, id: 99 }, pull()).valid, false);
  assert.equal(verifyWorktreeIntegration(expected, null, null).valid, false);
});

test('requires current provider evidence that the merge remains on the target branch', async () => {
  const { observeWorktreeIntegration } = await import('../packages/sdlc/src/worktree-integration.mjs');
  const read = async path => path.endsWith('/pulls/7') ? pull() : path.includes('/compare/') ? { status: 'ahead' } : repository;
  assert.equal((await observeWorktreeIntegration(expected, read)).valid, true);
  assert.equal((await observeWorktreeIntegration(expected, async path => path.includes('/compare/') ? { status: 'diverged' } : read(path))).valid, false);
  assert.equal((await observeWorktreeIntegration(expected, async () => { throw Error('offline'); })).valid, false);
});
