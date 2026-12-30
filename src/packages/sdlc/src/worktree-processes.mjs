import { readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';

const inside = (root, path) => path === root || path.startsWith(`${root}/`);
const gone = error => error?.code === 'ENOENT' || error?.code === 'ESRCH';

// A process that cannot be inspected is unknown, not proof that the worktree is idle.
export function inspectWorktreeProcesses(root, proc = '/proc') {
  const active = [];
  try {
    const namespace = statSync(join(proc, 'self/ns/mnt')).ino;
    for (const name of readdirSync(proc).filter(value => /^\d+$/.test(value))) {
      const processRoot = join(proc, name);
      try {
        if (statSync(join(processRoot, 'ns/mnt')).ino !== namespace) return { status: 'unknown', reason: 'A process uses another mount namespace' };
        const paths = [];
        for (const part of ['cwd', 'root', 'exe']) {
          try { paths.push(readlinkSync(join(processRoot, part)).replace(/ \(deleted\)$/, '')); }
          catch (error) { if (!gone(error)) throw error; }
        }
        for (const fd of readdirSync(join(processRoot, 'fd'))) {
          try { paths.push(readlinkSync(join(processRoot, 'fd', fd)).replace(/ \(deleted\)$/, '')); }
          catch (error) { if (!gone(error)) throw error; }
        }
        const maps = readFileSync(join(processRoot, 'maps'), 'utf8');
        const referenced = paths.some(path => inside(root, path)) || maps.split('\n').some(line => {
          const offset = line.indexOf('/');
          return offset !== -1 && inside(root, line.slice(offset).replace(/ \(deleted\)$/, ''));
        });
        if (referenced) active.push(Number(name));
      } catch (error) {
        if (!gone(error)) return { status: 'unknown', reason: 'A process could not be inspected' };
      }
    }
  } catch { return { status: 'unknown', reason: 'Process inventory is unavailable' }; }
  // A readable /proc can still hide processes or be a container view.
  return active.length ? { status: 'active', processes: active } : { status: 'unconfirmed', reason: 'Visible processes do not prove host-wide absence' };
}
