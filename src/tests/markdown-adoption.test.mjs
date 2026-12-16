import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planMarkdown, applyMarkdown, verifyMarkdown } from '../packages/cli/src/markdown.mjs';
import { validatePublicationFiles } from '../packages/sdlc/src/publication-checks.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'markdown-adoption-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
const pkg = async root => JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

test('new adoption previews exact dependencies, default rules and execution without writes', async t => {
  const root = await fixture(t);
  const plan = await planMarkdown(root, '0.23.3');
  assert.equal(plan.status, 'ready');
  assert.deepEqual(plan.operations.map(op => op.path), ['package.json', '.markdownlint-cli2.jsonc', '.markdownlint-rules.cjs', '.github/workflows/lighthouse-markdown.yml', '.lighthouse/markdown.json']);
  assert.match(plan.commands.ci, /npm run markdownlint/);
  assert.match(plan.commands.publication, /missing or incompatible commands stop/);
  await assert.rejects(readFile(join(root, 'package.json')), { code: 'ENOENT' });
  await applyMarkdown(root, plan);
  assert.equal((await pkg(root)).devDependencies['markdownlint-cli2'], '0.23.3');
  assert.equal((await pkg(root)).scripts.markdownlint, 'npx -y markdownlint-cli2@0.23.3');
  assert.equal((await planMarkdown(root, '0.23.3')).operations.length, 0);
  const config = await readFile(join(root, '.markdownlint-cli2.jsonc'), 'utf8');
  assert.match(config, /no-hard-wrapped-prose/);
  assert.doesNotMatch(config, /docs\/product\/model|docs\/product\/changes|docs\/architecture/);
});

test('adopter rules, existing verify and compatible pinned script remain byte-for-byte unchanged', async t => {
  const root = await fixture(t);
  const original = JSON.stringify({ scripts: { markdownlint: 'npx --yes markdownlint-cli2@0.23.3', verify: 'npm run markdownlint && node check.mjs' }, devDependencies: { 'markdownlint-cli2': '0.23.3' } });
  const config = '{"default":true,"MD041":false}';
  await writeFile(join(root, 'package.json'), original);
  await writeFile(join(root, '.markdownlint.json'), config);
  const plan = await planMarkdown(root, '0.23.3');
  await applyMarkdown(root, plan);
  assert.equal(await readFile(join(root, 'package.json'), 'utf8'), original);
  assert.equal(await readFile(join(root, '.markdownlint.json'), 'utf8'), config);
  assert.ok(!plan.operations.some(op => op.path === '.markdownlint.json'));
  await writeFile(join(root, 'chapter.md'), '## Own policy allows this heading\n');
  assert.equal((await verifyMarkdown(root)).status, 'passed');
  await validatePublicationFiles(root, [{ path: 'chapter.md', content: '## Own policy allows this heading\n' }]);
});

test('initialized adopter missing the script is unconfigured then fails as broken policy and can reconcile', async t => {
  const root = await fixture(t);
  await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { verify: 'node checks.mjs' } }));
  await writeFile(join(root, '.markdownlint.json'), '{"default":true}');
  assert.equal((await verifyMarkdown(root)).status, 'unconfigured');
  await mkdir(join(root, '.lighthouse'));
  await writeFile(join(root, '.lighthouse/markdown.json'), '{"schemaVersion":1,"enabled":true}');
  const broken = await verifyMarkdown(root);
  assert.equal(broken.status, 'failed');
  assert.match(broken.problems[0], /no scripts.markdownlint/);
  await applyMarkdown(root, await planMarkdown(root, '0.23.3'));
  assert.equal((await pkg(root)).scripts.verify, 'node checks.mjs');
  assert.equal((await verifyMarkdown(root)).status, 'passed');
});

test('incompatible working commands are preserved with a concrete publisher repair', async t => {
  const root = await fixture(t);
  const original = '{"scripts":{"markdownlint":"markdownlint-cli2"}}';
  await writeFile(join(root, 'package.json'), original);
  const plan = await planMarkdown(root, '0.23.3');
  assert.equal(plan.status, 'blocked');
  assert.match(plan.conflicts[0], /markdownlint:local.*npx -y markdownlint-cli2@0.23.3/);
  await assert.rejects(applyMarkdown(root, plan), /publisher cannot run/);
  assert.equal(await readFile(join(root, 'package.json'), 'utf8'), original);
  await assert.rejects(validatePublicationFiles(root, [{ path: 'chapter.md', content: '# Chapter\n' }]), /cannot recognize scripts.markdownlint/);
});

test('known hard-wrapped prose fails local verification and publication, then passes after repair', async t => {
  const root = await fixture(t);
  await applyMarkdown(root, await planMarkdown(root, '0.23.3'));
  const bad = '# Chapter\n\nOne paragraph begins here\nand continues here.\n';
  const good = '# Chapter\n\nOne paragraph begins here and continues here.\n';
  await mkdir(join(root, 'docs/architecture'), { recursive: true });
  await writeFile(join(root, 'docs/architecture/chapter.md'), bad);
  const failed = await verifyMarkdown(root);
  assert.equal(failed.status, 'failed');
  assert.match(failed.problems[0], /no-hard-wrapped-prose/);
  await assert.rejects(validatePublicationFiles(root, [{ path: 'docs/architecture/chapter.md', content: bad }]), error => /no-hard-wrapped-prose/.test(`${error.stdout}\n${error.stderr}`));
  await writeFile(join(root, 'docs/architecture/chapter.md'), good);
  assert.equal((await verifyMarkdown(root)).status, 'passed');
  await validatePublicationFiles(root, [{ path: 'docs/architecture/chapter.md', content: good }]);
});

test('invalid configuration and checker execution fail with actionable output', async t => {
  const root = await fixture(t);
  await applyMarkdown(root, await planMarkdown(root, '0.23.3'));
  await writeFile(join(root, '.markdownlint-cli2.jsonc'), '{"globs":["**/*.md"],"customRules":["missing.cjs"]}');
  const failed = await verifyMarkdown(root);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.nextAction, 'npm run markdownlint');
  assert.match(failed.problems[0], /did not pass/);
  await writeFile(join(root, '.markdownlint-cli2.jsonc'), await readFile(new URL('../packages/cli/assets/markdown/.markdownlint-cli2.jsonc', import.meta.url), 'utf8'));
  assert.equal((await verifyMarkdown(root)).status, 'passed');
});

test('reconciliation preserves concurrent edits and refuses symlink destinations', async t => {
  const root = await fixture(t);
  const plan = await planMarkdown(root, '0.23.3');
  await writeFile(join(root, 'package.json'), '{"private":true}');
  await assert.rejects(applyMarkdown(root, plan), /changed during planning/);
  await rm(join(root, 'package.json'));
  await writeFile(join(root, 'outside.json'), '{}');
  await symlink(join(root, 'outside.json'), join(root, 'package.json'));
  const unsafe = await planMarkdown(root, '0.23.3');
  assert.equal(unsafe.status, 'blocked');
  assert.match(unsafe.conflicts.join(' '), /symbolic links/);
  assert.equal(await readFile(join(root, 'outside.json'), 'utf8'), '{}');
});

test('default rules and exact tool version remain aligned with Lighthouse own policy', async () => {
  const cli = JSON.parse(await readFile(new URL('../packages/cli/package.json', import.meta.url), 'utf8'));
  const workspace = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(workspace.scripts.markdownlint, `npx -y markdownlint-cli2@${cli.dependencies['markdownlint-cli2']}`);
  const parse = text => JSON.parse(text.split('\n').filter(line => !line.trim().startsWith('//')).join('\n'));
  const original = parse(await readFile(new URL('../../.markdownlint-cli2.jsonc', import.meta.url), 'utf8'));
  const projected = parse(await readFile(new URL('../packages/cli/assets/markdown/.markdownlint-cli2.jsonc', import.meta.url), 'utf8'));
  assert.deepEqual(projected.config, original.config);
  assert.equal(await readFile(new URL('../packages/cli/assets/markdown/.markdownlint-rules.cjs', import.meta.url), 'utf8'), await readFile(new URL('../../.markdownlint-rules.cjs', import.meta.url), 'utf8'));
});

test('a checker that cannot start is unavailable, rather than a passing policy', async t => {
  const root = await fixture(t);
  await applyMarkdown(root, await planMarkdown(root, '0.23.3'));
  const path = process.env.PATH;
  try {
    process.env.PATH = '';
    const result = await verifyMarkdown(root);
    assert.equal(result.status, 'unavailable');
    assert.match(result.problems[0], /ENOENT/);
    assert.equal(result.nextAction, 'npm run markdownlint');
  } finally { process.env.PATH = path; }
});

test('existing CLI2 YAML policy works unchanged locally and during publication', async t => {
  const root = await fixture(t);
  const config = 'config:\n  default: true\n  MD041: false\nglobs:\n  - "**/*.md"\n';
  await writeFile(join(root, '.markdownlint-cli2.yaml'), config);
  await writeFile(join(root, 'chapter.md'), '## Own heading\n');
  const plan = await planMarkdown(root, '0.23.3');
  assert.equal(plan.status, 'ready');
  assert.ok(!plan.operations.some(op => op.path.startsWith('.markdownlint')));
  await applyMarkdown(root, plan);
  assert.equal(await readFile(join(root, '.markdownlint-cli2.yaml'), 'utf8'), config);
  assert.equal((await verifyMarkdown(root)).status, 'passed');
  await validatePublicationFiles(root, [{ path: 'chapter.md', content: '## Own heading\n' }]);
});

test('existing CLI2 policies without affirmative discovery globs block preview without changing policy', async t => {
  const root = await fixture(t);
  const cases = [
    ['.markdownlint-cli2.jsonc', '{"config":{"default":true},"ignores":["**/node_modules/**"]}'],
    ['.markdownlint-cli2.jsonc', '{"config":{"default":true},"globs":[]}'],
    ['.markdownlint-cli2.jsonc', '{"config":{"default":true},"globs":["!**/node_modules/**"]}'],
    ['.markdownlint-cli2.yaml', 'config:\n  default: true\nignores:\n  - "**/node_modules/**"\n'],
    ['.markdownlint-cli2.yaml', 'config:\n  default: true\nglobs: []\n'],
    ['.markdownlint-cli2.yaml', 'config:\n  default: true\nglobs:\n  - "!**/node_modules/**"\n']
  ];
  for (const [path, content] of cases) {
    await writeFile(join(root, path), content);
    const plan = await planMarkdown(root, '0.23.3');
    assert.equal(plan.status, 'blocked', `${path}: ${content}`);
    assert.match(plan.conflicts.join(' '), /reviewed positive Markdown glob/);
    assert.ok(!plan.operations.some(operation => operation.path === path));
    await assert.rejects(applyMarkdown(root, plan), /positive Markdown glob/);
    assert.equal(await readFile(join(root, path), 'utf8'), content);
    await rm(join(root, path));
  }
});

test('reviewed positive glob keeps the existing CLI2 policy and exposes real lint failures', async t => {
  const root = await fixture(t);
  const policy = { config: { default: true, MD041: false }, ignores: ['**/node_modules/**'] };
  await writeFile(join(root, '.markdownlint-cli2.jsonc'), `${JSON.stringify(policy)}\n`);
  await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { markdownlint: 'npx -y markdownlint-cli2@0.23.3' } }));
  const blocked = await planMarkdown(root, '0.23.3');
  assert.equal(blocked.status, 'blocked');
  assert.ok(!blocked.operations.some(operation => operation.path === '.markdownlint-cli2.jsonc'));
  policy.globs = ['**/*.md'];
  const reviewed = `${JSON.stringify(policy)}\n`;
  await writeFile(join(root, '.markdownlint-cli2.jsonc'), reviewed);
  const ready = await planMarkdown(root, '0.23.3');
  assert.equal(ready.status, 'ready');
  assert.ok(!ready.operations.some(operation => operation.path === '.markdownlint-cli2.jsonc'));
  await applyMarkdown(root, ready);
  await mkdir(join(root, '.lighthouse'), { recursive: true });
  await writeFile(join(root, '.lighthouse/markdown.json'), '{"schemaVersion":1,"enabled":true}');
  await writeFile(join(root, 'chapter.md'), '#Invalid heading\n');
  const failed = await verifyMarkdown(root);
  assert.equal(failed.status, 'failed');
  assert.match(failed.problems[0], /MD018/);
  await writeFile(join(root, 'chapter.md'), '# Valid heading\n');
  assert.equal((await verifyMarkdown(root)).status, 'passed');
  assert.equal(await readFile(join(root, '.markdownlint-cli2.jsonc'), 'utf8'), reviewed);
});

test('adopted verification fails closed if CLI2 discovery is removed after adoption', async t => {
  const root = await fixture(t);
  await applyMarkdown(root, await planMarkdown(root, '0.23.3'));
  await mkdir(join(root, '.lighthouse'), { recursive: true });
  await writeFile(join(root, '.lighthouse/markdown.json'), '{"schemaVersion":1,"enabled":true}');
  await writeFile(join(root, '.markdownlint-cli2.jsonc'), '{"config":{"default":true},"ignores":["**/node_modules/**"]}');
  const result = await verifyMarkdown(root);
  assert.equal(result.status, 'failed');
  assert.match(result.problems[0], /reviewed positive Markdown glob/);
  assert.equal(result.nextAction, 'lighthouse reconcile --scope markdown');
});
