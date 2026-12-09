#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const source = args[args.indexOf('--source') + 1];
const revision = args[args.indexOf('--revision') + 1];
if (!args.includes('--source') || !args.includes('--revision') || !/^[a-f0-9]{40}$/u.test(revision)) {
  throw new Error('Usage: node scripts/sync-agent-skills.mjs --source <skills-checkout> --revision <commit>');
}
const git = (...argv) => execFileSync('git', ['-C', resolve(source), ...argv]);
const paths = git('ls-tree', '-r', '--name-only', revision, 'skills/').toString().trim().split('\n');
const root = resolve('src/packages/sdlc');
const skills = [];
const files = [];
for (const path of paths) {
  if (!/^skills\/[a-z][a-z-]+\/(?:SKILL\.md|LICENSE|(?:references|scripts)\/[a-zA-Z0-9_./-]+)$/u.test(path) || path.includes('..')) throw new Error(`Unsupported skill resource: ${path}`);
  const entry = git('ls-tree', revision, path).toString();
  if (!entry.startsWith('100644 blob ') && !entry.startsWith('100755 blob ')) throw new Error(`Skill resource must be a regular file: ${path}`);
  const bytes = git('show', `${revision}:${path}`);
  await mkdir(dirname(resolve(root, path)), { recursive: true });
  await writeFile(resolve(root, path), bytes);
  files.push({ path, sha256: createHash('sha256').update(bytes).digest('hex') });
  if (path.endsWith('/SKILL.md')) {
    const text = bytes.toString();
    const name = text.match(/^name: ([a-z-]+)$/mu)?.[1];
    const version = text.match(/^  version: "([\d.]+)"$/mu)?.[1];
    if (!name || !version || path !== `skills/${name}/SKILL.md`) throw new Error(`Invalid skill metadata: ${path}`);
    skills.push({ name, version, path });
  }
}
const catalog = { schemaVersion: 1, source: { repository: 'https://github.com/juangcarmona/skills', repositoryId: 1480468681, revision }, skills, files };
await writeFile(resolve(root, 'skill-catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
const register = { schemaVersion: 2, reviewedOn: '2026-12-09', distribution: 'Complete pinned MIT skills, including their resources and licenses. No runtime download or personal installation required.', sources: skills.map(skill => ({
  id: skill.name, name: skill.name, repository: catalog.source.repository, revision, path: skill.path,
  sha256: files.find(file => file.path === skill.path).sha256, version: skill.version, license: 'MIT',
  copyright: 'Copyright (c) 2026 Juan G Carmona', licensePath: `skills/${skill.name}/LICENSE`,
})) };
await writeFile(resolve(root, 'skills/audience-guidance/sources.json'), `${JSON.stringify(register, null, 2)}\n`);
console.log(`Pinned ${skills.length} skills and ${files.length} resources at ${revision}.`);
