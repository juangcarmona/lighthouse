import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const source = fileURLToPath(new URL('../', import.meta.url));
const parent = await mkdtemp(join(tmpdir(), 'lighthouse-markdown-consumer-'));
const root = join(parent, 'consumer');
await mkdir(root);
const execute = (command, args, cwd = root) => spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 180000 });
const run = (command, args, cwd) => {
  const result = execute(command, args, cwd);
  assert.equal(result.status, 0, `${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};
try {
  const tarballs = [];
  for (const name of ['lighthouse', 'lighthouse-sdlc', 'lighthouse-ui']) {
    const [{ filename }] = JSON.parse(run('npm', ['pack', '--workspace', `@juangcarmona/${name}`, '--pack-destination', parent, '--json'], source));
    tarballs.push(join(parent, filename));
  }
  run('npm', ['install', '--save-dev', '--save-exact', '--ignore-scripts', ...tarballs]);
  const { validatePublicationFiles } = await import(pathToFileURL(join(root, 'node_modules/@juangcarmona/lighthouse-sdlc/src/publication-checks.mjs')).href);
  const bin = join(root, 'node_modules/.bin/lighthouse');
  const lighthouse = args => run(bin, args);
  const preview = JSON.parse(lighthouse(['init', '--name', 'Markdown consumer', '--dry-run', '--format', 'json']));
  assert.equal(preview.markdown.version, '0.23.3');
  assert.ok(preview.markdown.operations.some(op => op.path === '.markdownlint-rules.cjs'));
  await assert.rejects(readFile(join(root, 'lighthouse.json')), { code: 'ENOENT' });
  lighthouse(['init', '--name', 'Markdown consumer']);
  run('npm', ['install', '--ignore-scripts']);
  lighthouse(['authorities', '--dry-run']);
  lighthouse(['authorities', '--apply']);
  const verified = JSON.parse(lighthouse(['verify', '--format', 'json']));
  assert.equal(verified.results.find(item => item.id === 'repository.markdown').status, 'passed');
  assert.equal(verified.results.find(item => item.id === 'foundation.authorities').status, 'passed');
  const workflow = await readFile(join(root, '.github/workflows/lighthouse-markdown.yml'), 'utf8');
  assert.match(workflow, /run: npm run markdownlint/);
  run('npm', ['ci', '--ignore-scripts']);
  run('npm', ['run', 'markdownlint']);

  // Check the upstream template without the documented narrow generated-file exclusion.
  const providerReadme = await readFile(join(root, 'docs/product/README.md'), 'utf8');
  await writeFile(join(root, 'provider-template-probe.md'), providerReadme);
  const providerProbe = execute('npm', ['run', 'markdownlint']);
  assert.equal(providerProbe.status, 1);
  assert.equal((`${providerProbe.stdout}\n${providerProbe.stderr}`.match(/error no-hard-wrapped-prose/g) ?? []).length, 4, providerProbe.stdout + providerProbe.stderr);
  await rm(join(root, 'provider-template-probe.md'));

  const chapter = 'docs/architecture/05-building-block-view/team-chapter.md';
  await writeFile(join(root, chapter), '# Team chapter\n\nOne paragraph begins\nand continues here.\n');
  const rejected = execute('npm', ['run', 'markdownlint']);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stdout + rejected.stderr, /no-hard-wrapped-prose/);
  const badVerify = JSON.parse(execute(bin, ['verify', '--format', 'json']).stdout);
  assert.equal(badVerify.results.find(item => item.id === 'repository.markdown').status, 'failed');
  await assert.rejects(validatePublicationFiles(root, [{ path: chapter, content: await readFile(join(root, chapter), 'utf8') }]), error => /no-hard-wrapped-prose/.test(`${error.stdout}\n${error.stderr}`));
  await writeFile(join(root, chapter), '# Team chapter\n\nOne paragraph begins and continues here.\n');
  run('npm', ['run', 'markdownlint']);
  lighthouse(['verify']);
  await validatePublicationFiles(root, [{ path: chapter, content: await readFile(join(root, chapter), 'utf8') }]);
  console.log('Packed empty-directory adoption: install, preview, init, authorities, verify, actual PR command and publisher failure/recovery passed.');
  console.log('ProductShape 0.26.1 README template: four hard-wrapped paragraphs reproduced; narrow generated README exclusion; team chapters remain checked.');

  // Regression for an adoption completed before Markdown configuration was required.
  const packagePath = join(root, 'package.json');
  const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
  delete pkg.scripts.markdownlint;
  await writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
  await rm(join(root, '.lighthouse/markdown.json'));
  const old = execute(bin, ['verify', '--format', 'json']);
  assert.equal(old.status, 1);
  assert.equal(JSON.parse(old.stdout).results.find(item => item.id === 'repository.markdown').status, 'unconfigured');
  await assert.rejects(validatePublicationFiles(root, [{ path: chapter, content: '# Chapter\n' }]), /scripts.markdownlint is missing/);
  const reconciliation = JSON.parse(lighthouse(['reconcile', '--scope', 'markdown', '--format', 'json']));
  assert.ok(reconciliation.markdown.operations.some(op => op.path === 'package.json'));
  lighthouse(['reconcile', '--scope', 'markdown', '--apply']);
  run('npm', ['install', '--ignore-scripts']);
  lighthouse(['verify']);
  assert.equal(JSON.parse(lighthouse(['reconcile', '--scope', 'markdown', '--format', 'json'])).markdown.operations.length, 0);
  console.log('Previously initialized consumer missing scripts.markdownlint: diagnosed, reconciled, verified and idempotent.');

  await rm(join(root, '.markdownlint-cli2.jsonc'));
  const ownPolicy = '{"default":true,"MD013":false,"MD025":false,"MD041":false}';
  await writeFile(join(root, '.markdownlint.json'), ownPolicy);
  await writeFile(join(root, chapter), '## An adopter allows a chapter without H1\n');
  const packageBefore = await readFile(packagePath, 'utf8');
  const ownPlan = JSON.parse(lighthouse(['reconcile', '--scope', 'markdown', '--format', 'json']));
  assert.ok(!ownPlan.markdown.operations.some(op => ['package.json', '.markdownlint.json'].includes(op.path)));
  lighthouse(['reconcile', '--scope', 'markdown', '--apply']);
  assert.equal(await readFile(packagePath, 'utf8'), packageBefore);
  assert.equal(await readFile(join(root, '.markdownlint.json'), 'utf8'), ownPolicy);
  lighthouse(['verify']);
  await validatePublicationFiles(root, [{ path: chapter, content: await readFile(join(root, chapter), 'utf8') }]);
  console.log('Custom adopter policy: preserved scripts and rule bytes; local, foundation and publisher acceptance passed.');

} finally { await rm(parent, { recursive: true, force: true }); }
