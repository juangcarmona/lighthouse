import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createOwnedWorktree, inspectOwnedWorktree, inspectOwnedGitWorktree, allocateOwnedNodeModules } from '../packages/sdlc/src/worktree-ownership.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
test('only an allocated task worktree with unchanged filesystem identity is recognized', () => {
  const root = mkdtempSync(join(tmpdir(), 'lighthouse-owned-'));
  const repo = join(root, 'repo'), parent = join(root, 'tasks'), journals = join(root, 'journals');
  mkdirSync(repo); mkdirSync(parent);
  try {
    git(repo, 'init'); git(repo, 'config', 'user.email', 'test@example.invalid'); git(repo, 'config', 'user.name', 'Test');
    writeFileSync(join(repo, 'tracked'), 'original'); git(repo, 'add', 'tracked'); git(repo, 'commit', '-m', 'initial');
    const task = createOwnedWorktree({ repository: repo, parent, journalDirectory: journals, branch: 'task/test', startPoint: git(repo, 'rev-parse', 'HEAD'), task: 'test-1' });
    assert.equal(inspectOwnedWorktree(task.journal).valid, true);
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, true);
    writeFileSync(join(task.path, 'untracked'), 'not disposable');
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, false);
    rmSync(join(task.path, 'untracked'));
    writeFileSync(join(task.path, '.gitignore'), 'scratch/\nnode_modules/\n');
    git(task.path, 'add', '.gitignore');
    git(task.path, 'commit', '-m', 'ignore scratch');
    mkdirSync(join(task.path, 'scratch'));
    writeFileSync(join(task.path, 'scratch', 'data'), 'preserve');
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, false);
    rmSync(join(task.path, 'scratch'), { recursive: true });
    const modules = allocateOwnedNodeModules(task.journal);
    writeFileSync(join(modules, 'package'), 'regenerable');
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, true);
    rmSync(modules, { recursive: true });
    mkdirSync(modules);
    writeFileSync(join(modules, 'package'), 'unknown');
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, false);
    rmSync(modules, { recursive: true });
    git(repo, 'worktree', 'lock', task.path);
    assert.equal(inspectOwnedGitWorktree(task.journal).valid, false);
    git(repo, 'worktree', 'unlock', task.path);
    const record = JSON.parse(readFileSync(task.journal, 'utf8'));
    record.rootIdentity.ino++;
    writeFileSync(task.journal, JSON.stringify(record));
    assert.equal(inspectOwnedWorktree(task.journal).valid, false);
    git(repo, 'worktree', 'remove', task.path);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
