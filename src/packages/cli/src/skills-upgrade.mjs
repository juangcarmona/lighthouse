import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const retiredSkillNames = ['plain-english', 'humanizer', 'writing-for-agents', 'ponytail', 'taste', 'taste-skill', 'design-taste-frontend'];
export const isRetiredSkillPath = path => typeof path === 'string' && !path.split('/').some(part => !part || part === '.' || part === '..') && retiredSkillNames.some(name => path.startsWith(`.agents/skills/${name}/`));
export const skillHash = content => createHash('sha256').update(content).digest('hex');

export function projectionPathProblem(root, path) {
  if (typeof path !== 'string' || path.startsWith('/') || path.split('/').some(part => !part || part === '.' || part === '..')) return 'invalid managed path';
  const parts = path.split('/');
  for (let index = 1; index <= parts.length; index++) {
    try {
      const info = lstatSync(resolve(root, ...parts.slice(0, index)));
      if (info.isSymbolicLink()) return 'symbolic links require owner reconciliation';
      if (index < parts.length && !info.isDirectory()) return 'parent is not a directory';
      if (index === parts.length && !info.isFile()) return 'managed member is not a regular file';
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  return null;
}

export function retiredSkillChanges(root, state) {
  const paths = new Set(Object.keys(state?.files ?? {}).filter(isRetiredSkillPath));
  const conflicts = [];
  function visit(path) {
    const info = lstatSync(resolve(root, path));
    if (info.isSymbolicLink()) { conflicts.push({ path, scope: 'sdlc', classification: 'conflicting', action: 'review', reason: 'retired skill contains a symbolic link' }); return; }
    if (info.isDirectory()) for (const name of readdirSync(resolve(root, path))) visit(`${path}/${name}`);
    else paths.add(path);
  }
  for (const name of retiredSkillNames) {
    const directory = `.agents/skills/${name}`;
    const unsafe = projectionPathProblem(root, `${directory}/SKILL.md`);
    if (unsafe) { conflicts.push({ path: directory, scope: 'sdlc', classification: 'conflicting', action: 'review', reason: unsafe }); continue; }
    try { visit(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const changes = [...paths].sort().map(path => {
    const unsafe = projectionPathProblem(root, path);
    if (unsafe) return { path, scope: 'sdlc', classification: 'conflicting', action: 'review', reason: unsafe };
    let content;
    try { content = readFileSync(resolve(root, path)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const recorded = state?.files?.[path];
    if (!recorded?.hash || (content && skillHash(content) !== recorded.hash)) return { path, scope: 'sdlc', classification: 'conflicting', action: 'review', reason: 'retired skill is customized or ownership is not recorded' };
    return { path, scope: 'sdlc', classification: 'adoptable', action: 'remove', observedHash: content ? skillHash(content) : null, reason: 'replaced by the pinned Lighthouse skill catalog' };
  });
  return [...changes, ...conflicts];
}
