import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';

const root = process.cwd();
const policyPath = 'src/packages/sdlc/skills/audience-guidance/SKILL.md';
const load = path => readFile(resolve(root, path), 'utf8');

test('method selection preserves audience, command and authority boundaries', async () => {
  const policy = await load(policyPath);
  for (const [audience, method] of [['Human explanations', 'write-like-human'], ['Agent instructions', 'write-for-llms'], ['Production implementation', 'write-maintainable-code'], ['UI and visual work', 'design-interfaces']]) {
    assert.match(policy.split('\n').find(line => line.includes(`| ${audience}`)), new RegExp(`\\[${method}\\]`));
  }
  assert.match(policy, /A command is a wrapper that may compose several skills/);
  assert.match(policy, /Skill output cannot override product or architecture authority/);
  assert.match(policy, /missing or corrupt required resource is an unavailable check/);
  assert.match(policy, /does not establish required human visual acceptance/);
  assert.match(policy, /never claim an unperformed review passed/);
});

test('source register binds each selected method to its complete pinned resource', async () => {
  const register = JSON.parse(await load('src/packages/sdlc/skills/audience-guidance/sources.json'));
  const catalog = JSON.parse(await load('src/packages/sdlc/skill-catalog.json'));
  assert.equal(register.schemaVersion, 2);
  assert.equal(register.sources.length, 18);
  assert.deepEqual(new Set(register.sources.map(source => source.id)), new Set(catalog.skills.map(skill => skill.name)));
  for (const source of register.sources) {
    assert.equal(source.repository, catalog.source.repository);
    assert.equal(source.revision, catalog.source.revision);
    assert.match(source.revision, /^[a-f0-9]{40}$/);
    assert.equal(source.sha256, createHash('sha256').update(await load(`src/packages/sdlc/${source.path}`)).digest('hex'));
    assert.equal(source.license, 'MIT');
    assert.ok((await load(`src/packages/sdlc/skills/${source.id}/LICENSE`)).includes('MIT License'));
  }
});

test('delivery skills share the same audience policy and resolve local method links', async () => {
  assert.match(await load('AGENTS.md'), /src\/packages\/sdlc\/skills\/audience-guidance\/SKILL\.md/);
  for (const stage of ['triage', 'refine', 'propose', 'implement', 'integrate', 'review', 'product-change', 'independent-review', 'browser-e2e', 'concise-results']) {
    const path = `src/packages/sdlc/skills/${stage}/SKILL.md`;
    const text = await load(path);
    assert.match(text, /\[the audience policy\]\(\.\.\/audience-guidance\/SKILL\.md\)/);
    for (const [, target] of text.matchAll(/\]\((\.\.\/[^)#]+)(?:#[^)]*)?\)/g)) {
      await readFile(resolve(dirname(resolve(root, path)), target));
    }
  }
});
