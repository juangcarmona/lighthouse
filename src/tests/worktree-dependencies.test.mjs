import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectMounts, inspectContainerMounts } from '../packages/sdlc/src/worktree-dependencies.mjs';

test('nested mounts block cleanup, including paths with escaped spaces', () => {
  const base = '1 0 8:1 / / rw - ext4 /dev/x rw';
  assert.equal(inspectMounts('/tmp/task', base).status, 'no-match');
  assert.equal(inspectMounts('/tmp/task', `${base}\n2 1 0:1 / /tmp/task/dir\\040name rw - tmpfs tmpfs rw`).status, 'active');
  assert.equal(inspectMounts('/tmp/task', 'invalid').status, 'unknown');
});

test('container mounts covering or inside the worktree block cleanup', () => {
  assert.equal(inspectContainerMounts('/tmp/task', [{ Id: 'one', Mounts: [{ Source: '/tmp' }] }]).status, 'active');
  assert.equal(inspectContainerMounts('/tmp/task', [{ Id: 'two', Mounts: [{ Source: '/tmp/task/cache' }] }]).status, 'active');
  assert.equal(inspectContainerMounts('/tmp/task', [{ Id: 'three', Mounts: [{ Source: '/tmp/other' }] }]).status, 'no-match');
  assert.equal(inspectContainerMounts('/tmp/task', [{ Id: 'bad' }]).status, 'unknown');
});
