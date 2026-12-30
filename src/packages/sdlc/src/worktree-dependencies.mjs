import { isAbsolute, resolve } from 'node:path';

const contains = (parent, child) => child === parent || child.startsWith(parent === '/' ? '/' : `${parent}/`);
const overlap = (left, right) => contains(left, right) || contains(right, left);
const unescapeMount = value => value.replace(/\\(040|011|012|134)/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));

export function inspectMounts(root, mountinfo) {
  if (!isAbsolute(root) || typeof mountinfo !== 'string' || !mountinfo.trim()) return { status: 'unknown' };
  const nested = [];
  for (const line of mountinfo.trim().split('\n')) {
    const fields = line.split(' ');
    if (fields.length < 10 || !fields.includes('-')) return { status: 'unknown' };
    const target = unescapeMount(fields[4]);
    if (!isAbsolute(target)) return { status: 'unknown' };
    if (contains(resolve(root), resolve(target))) nested.push(target);
  }
  return nested.length ? { status: 'active', mounts: nested } : { status: 'no-match' };
}

// A complete Docker inventory must include stopped containers as well as running ones.
export function inspectContainerMounts(root, containers) {
  if (!isAbsolute(root) || !Array.isArray(containers)) return { status: 'unknown' };
  const dependent = [];
  for (const container of containers) {
    if (typeof container?.Id !== 'string' || !Array.isArray(container.Mounts)) return { status: 'unknown' };
    for (const mount of container.Mounts) {
      if (typeof mount?.Source !== 'string' || !isAbsolute(mount.Source)) return { status: 'unknown' };
      if (overlap(resolve(root), resolve(mount.Source))) dependent.push(container.Id);
    }
  }
  return dependent.length ? { status: 'active', containers: [...new Set(dependent)] } : { status: 'no-match' };
}
