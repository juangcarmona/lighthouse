// A journal establishes ownership only for worktrees created through this adapter.
import { execFileSync } from 'node:child_process';
import { mkdirSync, openSync, writeFileSync, fsyncSync, closeSync, lstatSync, realpathSync, renameSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }).trim();
function persist(path, value, create = false) {
  const target = create ? path : `${path}.${randomUUID()}.tmp`;
  const fd = openSync(target, 'wx', 0o600);
  try { writeFileSync(fd, `${JSON.stringify(value)}\n`); fsyncSync(fd); } finally { closeSync(fd); }
  if (!create) renameSync(target, path);
  const parent = openSync(dirname(path), 'r');
  try { fsyncSync(parent); } finally { closeSync(parent); }
}
function identity(stat) {
  if (!Number.isFinite(stat.birthtimeMs) || stat.birthtimeMs <= 0) throw Error('Filesystem birth time is unavailable');
  return { dev: stat.dev, ino: stat.ino, birthtimeMs: stat.birthtimeMs };
}
const sameIdentity = (stat, expected) => Number.isFinite(expected?.birthtimeMs) && expected.birthtimeMs > 0 && stat.dev === expected.dev && stat.ino === expected.ino && stat.birthtimeMs === expected.birthtimeMs;
function safeDirectory(path) {
  if (!isAbsolute(path) || realpathSync(path) !== resolve(path)) throw Error('A canonical absolute directory is required');
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid()) throw Error('Directory ownership is unavailable');
  return stat;
}

export function createOwnedWorktree({ repository, parent, journalDirectory, branch, startPoint, task }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch ?? '') || !/^[a-f0-9]{40,64}$/.test(startPoint ?? '') ||
      typeof task !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/.test(task)) throw Error('Worktree creation requires a branch, commit and task identity');
  const repo = realpathSync(repository);
  if (repo !== resolve(repository) || git(repo, 'rev-parse', '--show-toplevel') !== repo) throw Error('Repository root must be canonical');
  safeDirectory(parent);
  // The host provisions this directory before granting access to the task.
  const journalStat = safeDirectory(journalDirectory);
  if ((journalStat.mode & 0o077) !== 0) throw Error('Journal directory must be private');
  const id = randomUUID(), path = resolve(parent, `lighthouse-task-${id}`), journal = resolve(journalDirectory, `${id}.json`);
  const owner = { schemaVersion: 1, id, task, repository: repo, parent: resolve(parent), path, branch, startPoint, parentIdentity: identity(lstatSync(parent)), status: 'allocating' };
  persist(journal, owner, true);
  // If git or process acknowledgement fails, the allocating journal is retained for inspection.
  git(repo, 'worktree', 'add', '-b', branch, path, startPoint);
  const stat = safeDirectory(path);
  owner.rootIdentity = identity(stat);
  owner.status = 'allocated';
  persist(journal, owner);
  return { journal, path };
}

export function inspectOwnedWorktree(journal) {
  try {
    const parentStat = safeDirectory(dirname(journal));
    if ((parentStat.mode & 0o077) !== 0 || realpathSync(journal) !== resolve(journal)) throw Error('Unsafe journal directory');
    const stat = lstatSync(journal);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0 || stat.size > 16384) throw Error('Unsafe journal');
    const record = JSON.parse(readFileSync(journal, 'utf8'));
    if (record.schemaVersion !== 1 || record.status !== 'allocated' || !/^[a-f0-9-]{36}$/.test(record.id) ||
        record.path !== resolve(record.parent, `lighthouse-task-${record.id}`) || resolve(journal) !== resolve(dirname(journal), `${record.id}.json`) || !record.rootIdentity || !record.parentIdentity) throw Error('Incomplete ownership');
    const parent = safeDirectory(record.parent), root = safeDirectory(record.path);
    if (!sameIdentity(parent, record.parentIdentity) || !sameIdentity(root, record.rootIdentity)) throw Error('Filesystem identity changed');
    const common = cwd => resolve(cwd, git(cwd, 'rev-parse', '--git-common-dir'));
    if (realpathSync(record.repository) !== record.repository || common(record.path) !== common(record.repository) || git(record.path, 'rev-parse', '--show-toplevel') !== record.path || git(record.path, 'branch', '--show-current') !== record.branch) throw Error('Worktree identity changed');
    return { valid: true, record };
  } catch { return { valid: false, reason: 'Worktree ownership is unknown or changed; preserve it' }; }
}

export function inspectOwnedGitWorktree(journal) {
  const ownership = inspectOwnedWorktree(journal);
  if (!ownership.valid) return { valid: false, problems: [ownership.reason] };
  try {
    const { record } = ownership;
    const entries = git(record.repository, 'worktree', 'list', '--porcelain', '-z').split('\0\0');
    const entry = entries.map(value => value.split('\0')).find(fields => fields.includes(`worktree ${record.path}`));
    const problems = [];
    if (!entry || entry.some(field => field === 'locked' || field.startsWith('locked ') || field === 'prunable' || field.startsWith('prunable '))) problems.push('Worktree is missing, locked or prunable');
    const status = git(record.path, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored=matching', '--ignore-submodules=none').split('\0').filter(Boolean);
    let ownedNodeModules = false;
    if (record.nodeModules) {
      try {
        const nodeModules = lstatSync(resolve(record.path, 'node_modules'));
        const marker = resolve(record.path, 'node_modules', '.lighthouse-owned');
        const markerStat = lstatSync(marker);
        ownedNodeModules = nodeModules.isDirectory() && !nodeModules.isSymbolicLink() && sameIdentity(nodeModules, record.nodeModules) && markerStat.isFile() && !markerStat.isSymbolicLink() && markerStat.size < 100 && readFileSync(marker, 'utf8') === record.nodeModules.marker;
      } catch { /* Missing or replaced artifacts do not count as owned. */ }
    }
    if (status.some(item => item !== '!! node_modules/' || !ownedNodeModules)) problems.push('Worktree contains local, untracked or ignored files; preserve until ownership is established');
    const head = git(record.path, 'rev-parse', '--verify', 'HEAD');
    if (!/^[a-f0-9]{40,64}$/.test(head)) problems.push('Worktree head is unavailable');
    for (const name of ['index.lock', 'HEAD.lock', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply', 'sequencer']) {
      const target = resolve(record.path, git(record.path, 'rev-parse', '--git-path', name));
      try { lstatSync(target); problems.push(`Git operation or lock present: ${name}`); }
      catch (error) { if (error.code !== 'ENOENT') problems.push(`Git operation state unavailable: ${name}`); }
    }
    return { valid: problems.length === 0, problems, head, record };
  } catch { return { valid: false, problems: ['Worktree Git state is unavailable'] }; }
}

// Allocate before an installer writes to the directory; pre-existing directories are never adopted.
export function allocateOwnedNodeModules(journal) {
  const ownership = inspectOwnedWorktree(journal);
  if (!ownership.valid || ownership.record.nodeModules) throw Error('Cannot allocate a node_modules directory for this worktree');
  const path = resolve(ownership.record.path, 'node_modules');
  mkdirSync(path, { mode: 0o755 });
  const marker = randomUUID();
  writeFileSync(resolve(path, '.lighthouse-owned'), marker, { mode: 0o600, flag: 'wx' });
  ownership.record.nodeModules = { ...identity(lstatSync(path)), marker };
  persist(journal, ownership.record);
  return path;
}
