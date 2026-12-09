import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const skillPackageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const localSkills = ['audience-guidance', 'repository-preparation'];
export function projectSkillFiles(root = skillPackageRoot) {
  const catalogText = readFileSync(resolve(root, 'skill-catalog.json'), 'utf8');
  const catalog = JSON.parse(catalogText);
  if (catalog.schemaVersion !== 1 || catalog.source?.repository !== 'https://github.com/juangcarmona/skills'
    || catalog.source.repositoryId !== 1480468681 || !/^[a-f0-9]{40}$/u.test(catalog.source.revision)
    || !Array.isArray(catalog.skills) || !catalog.skills.length || !Array.isArray(catalog.files)) throw new Error('Invalid pinned skill catalog.');
  const names = new Set(catalog.skills.map(skill => skill.name));
  if (names.size !== catalog.skills.length || [...names].some(name => !/^[a-z][a-z-]+$/u.test(name))) throw new Error('Invalid skill identities.');
  const files = { '.lighthouse/skills.json': catalogText };
  const seen = new Set();
  for (const resource of catalog.files) {
    const match = /^skills\/([a-z][a-z-]+)\/([a-zA-Z0-9_./-]+)$/u.exec(resource.path);
    if (!match || resource.path.includes('..') || !names.has(match[1]) || seen.has(resource.path) || !/^[a-f0-9]{64}$/u.test(resource.sha256)) throw new Error(`Invalid skill resource: ${resource.path}`);
    seen.add(resource.path);
    const path = resolve(root, resource.path);
    if (!lstatSync(path).isFile()) throw new Error(`Skill resource is not a regular file: ${resource.path}`);
    const content = readFileSync(path, 'utf8');
    if (createHash('sha256').update(content).digest('hex') !== resource.sha256) throw new Error(`Skill resource hash mismatch: ${resource.path}`);
    files[`.agents/${resource.path}`] = content;
  }
  for (const skill of catalog.skills) {
    if (skill.path !== `skills/${skill.name}/SKILL.md` || !seen.has(skill.path) || !seen.has(`skills/${skill.name}/LICENSE`)) throw new Error(`Incomplete skill bundle: ${skill.name}`);
  }
  for (const name of localSkills) {
    files[`.agents/skills/lighthouse-${name}/SKILL.md`] = readFileSync(resolve(root, `skills/${name}/SKILL.md`), 'utf8')
      .replace('(../repository-preparation/SKILL.md)', '(../lighthouse-repository-preparation/SKILL.md)');
  }
  files['.agents/skills/lighthouse-audience-guidance/sources.json'] = readFileSync(resolve(root, 'skills/audience-guidance/sources.json'), 'utf8');
  return files;
}
