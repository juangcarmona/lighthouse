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
function identity(stat) { return { dev: stat.dev, ino: stat.ino }; }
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
  mkdirSync(journalDirectory, { recursive: true, mode: 0o700 });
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
    if (parent.dev !== record.parentIdentity.dev || parent.ino !== record.parentIdentity.ino || root.dev !== record.rootIdentity.dev || root.ino !== record.rootIdentity.ino) throw Error('Filesystem identity changed');
    const common = cwd => resolve(cwd, git(cwd, 'rev-parse', '--git-common-dir'));
    if (realpathSync(record.repository) !== record.repository || common(record.path) !== common(record.repository) || git(record.path, 'rev-parse', '--show-toplevel') !== record.path || git(record.path, 'branch', '--show-current') !== record.branch) throw Error('Worktree identity changed');
    return { valid: true, record };
  } catch { return { valid: false, reason: 'Worktree ownership is unknown or changed; preserve it' }; }
}
