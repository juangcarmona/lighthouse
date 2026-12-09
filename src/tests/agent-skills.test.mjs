import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { projectSkillFiles, skillPackageRoot } from '../packages/sdlc/src/skills.mjs';
import { skillHash } from '../packages/cli/src/skills-upgrade.mjs';

const cli = resolve('src/packages/cli/src/lighthouse.mjs');
const resources = projectSkillFiles();
function run(root, ...args) { return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' }); }
async function snapshot(root) {
  const files = {};
  async function visit(path = '') {
    for (const name of (await readdir(resolve(root, path))).sort()) {
      const relative = path ? `${path}/${name}` : name;
      const stat = await lstat(resolve(root, relative));
      if (stat.isDirectory()) await visit(relative);
      else files[relative] = { bytes: (await readFile(resolve(root, relative))).toString('base64'), mode: stat.mode & 0o777 };
    }
  }
  await visit(); return files;
}
async function legacy() {
  const root = await mkdtemp(resolve(tmpdir(), 'lighthouse-skills-'));
  const init = run(root, 'init', '--name', 'Skills fixture');
  assert.equal(init.status, 0, init.stderr);
  const manifest = JSON.parse(await readFile(resolve(root, 'lighthouse.json'), 'utf8'));
  const state = JSON.parse(await readFile(resolve(root, '.lighthouse/upgrade.json'), 'utf8'));
  manifest.managed = manifest.managed.filter(path => !(path in resources));
  for (const path of Object.keys(resources)) { await rm(resolve(root, path)); delete state.files[path]; }
  const old = '.agents/skills/humanizer/SKILL.md';
  await mkdir(dirname(resolve(root, old)), { recursive: true });
  await writeFile(resolve(root, old), 'Previously managed skill\n');
  state.files[old] = { hash: skillHash('Previously managed skill\n'), scope: 'sdlc' };
  await writeFile(resolve(root, 'lighthouse.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(resolve(root, '.lighthouse/upgrade.json'), `${JSON.stringify(state, null, 2)}\n`);
  return { root, old };
}

test('complete catalog projects byte-identical resources and rejects corrupt bundles', async () => {
  const catalog = JSON.parse(resources['.lighthouse/skills.json']);
  assert.equal(catalog.skills.length, 18);
  assert.equal(catalog.files.length, 70);
  for (const file of catalog.files) assert.equal(skillHash(resources[`.agents/${file.path}`]), file.sha256);
  for (const [, target] of resources['.agents/skills/lighthouse-audience-guidance/SKILL.md'].matchAll(/\]\((\.\.\/[^)#]+)\)/g)) {
    assert.ok(resolve('/.agents/skills/lighthouse-audience-guidance', target).slice(1) in resources, target);
  }
  const temp = await mkdtemp(resolve(tmpdir(), 'lighthouse-corrupt-skills-'));
  try {
    await cp(skillPackageRoot, temp, { recursive: true });
    await writeFile(resolve(temp, catalog.files[0].path), 'corrupt');
    assert.throws(() => projectSkillFiles(temp), /hash mismatch/);
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('upgrade previews removal, installs the catalog, retains modes and is idempotent', async () => {
  const { root, old } = await legacy();
  try {
    await chmod(resolve(root, '.husky/commit-msg'), 0o755);
    const before = await snapshot(root);
    const preview = run(root, 'upgrade', '--scope', 'sdlc', '--format', 'json');
    assert.equal(preview.status, 0, preview.stderr);
    const plan = JSON.parse(preview.stdout);
    assert.ok(plan.changes.some(change => change.path === old && change.action === 'remove'));
    assert.deepEqual(await snapshot(root), before);
    const applied = run(root, 'upgrade', '--scope', 'sdlc', '--apply');
    assert.equal(applied.status, 0, applied.stderr);
    await assert.rejects(readFile(resolve(root, old)), { code: 'ENOENT' });
    for (const [path, content] of Object.entries(resources)) assert.equal(await readFile(resolve(root, path), 'utf8'), content, path);
    assert.equal((await lstat(resolve(root, '.husky/commit-msg'))).mode & 0o777, 0o755);
    const next = run(root, 'upgrade', '--scope', 'sdlc', '--format', 'json');
    assert.equal(next.status, 0, next.stderr);
    assert.deepEqual(JSON.parse(next.stdout).changes.filter(change => ['add', 'update', 'remove', 'record'].includes(change.action)), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const conflict of ['customized', 'unowned', 'symlink']) {
  test(`upgrade blocks ${conflict} retired resources before any mutation`, async () => {
    const { root, old } = await legacy();
    const outside = await mkdtemp(resolve(tmpdir(), 'lighthouse-outside-'));
    try {
      if (conflict === 'customized') await writeFile(resolve(root, old), 'User changes\n');
      if (conflict === 'unowned') await writeFile(resolve(root, dirname(old), 'custom.txt'), 'User resource\n');
      if (conflict === 'symlink') {
        await writeFile(resolve(outside, 'SKILL.md'), 'Outside\n');
        await rm(resolve(root, dirname(old)), { recursive: true });
        await symlink(outside, resolve(root, dirname(old)));
      }
      const stateBefore = await readFile(resolve(root, '.lighthouse/upgrade.json'), 'utf8');
      const applied = run(root, 'upgrade', '--scope', 'sdlc', '--apply');
      assert.notEqual(applied.status, 0);
      assert.match(applied.stderr, /ownership conflicts/);
      assert.equal(await readFile(resolve(root, '.lighthouse/upgrade.json'), 'utf8'), stateBefore);
      await assert.rejects(readFile(resolve(root, '.lighthouse/skills.json')), { code: 'ENOENT' });
      if (conflict === 'symlink') assert.equal(await readFile(resolve(outside, 'SKILL.md'), 'utf8'), 'Outside\n');
    } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
  });
}

for (const failure of ['write', 'verification']) test(`a ${failure} failure restores the complete prior projection and ownership state`, async () => {
  const { root } = await legacy();
  const preload = resolve(tmpdir(), `lighthouse-${failure}-failure-${process.pid}.mjs`);
  try {
    await writeFile(preload, `import fs from 'node:fs/promises';\nimport { syncBuiltinESMExports } from 'node:module';\nconst original = fs.writeFile; let failed = false;\nfs.writeFile = async (path, ...args) => { if (!failed && String(path).includes('/write-for-llms/') && String(path).includes('.tmp-')) { failed = true; throw new Error('injected write failure'); } return original(path, ...args); }; syncBuiltinESMExports();\n`);
    if (failure === 'verification') await writeFile(preload, `import fs from 'node:fs/promises';\nimport { syncBuiltinESMExports } from 'node:module';\nconst original = fs.rename; let failed = false;\nfs.rename = async (from, to) => { await original(from, to); if (!failed && String(to).endsWith('/write-for-llms/SKILL.md')) { failed = true; await fs.writeFile(to, 'injected corruption'); } }; syncBuiltinESMExports();\n`);
    const previousState = JSON.parse(await readFile(resolve(root, '.lighthouse/upgrade.json'), 'utf8'));
    await writeFile(resolve(root, '.lighthouse/commands.json'), 'Previously managed aliases\n');
    previousState.files['.lighthouse/commands.json'].hash = skillHash('Previously managed aliases\n');
    await writeFile(resolve(root, '.lighthouse/upgrade.json'), `${JSON.stringify(previousState, null, 2)}\n`);
    await chmod(resolve(root, '.lighthouse/commands.json'), 0o444);
    await chmod(resolve(root, '.agents/skills/humanizer/SKILL.md'), 0o700);
    await chmod(resolve(root, '.lighthouse/upgrade.json'), 0o600);
    const before = await snapshot(root);
    const result = spawnSync(process.execPath, ['--import', preload, cli, 'upgrade', '--scope', 'sdlc', '--apply'], { cwd: root, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, failure === 'write' ? /Upgrade rolled back: injected write failure/ : /Upgrade rolled back: Post-upgrade verification failed/);
    assert.deepEqual(await snapshot(root), before);
  } finally { await rm(root, { recursive: true, force: true }); await rm(preload, { force: true }); }
});

test('changing the selected package pin requires the coordinated upgrade and refreshes pointers', async () => {
  const { root } = await legacy();
  try {
    const manifestPath = resolve(root, 'lighthouse.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    manifest.packages.sdlc.version = '0.1.0';
    await writeFile(manifestPath, JSON.stringify(manifest));
    const before = await snapshot(root);
    const partial = run(root, 'upgrade', '--scope', 'sdlc', '--apply');
    assert.notEqual(partial.status, 0);
    assert.match(partial.stderr, /use --scope all/);
    assert.deepEqual(await snapshot(root), before);
    const applied = run(root, 'upgrade', '--scope', 'all', '--apply');
    assert.equal(applied.status, 0, applied.stderr);
    const updated = JSON.parse(await readFile(manifestPath, 'utf8'));
    const installed = JSON.parse(await readFile(resolve(skillPackageRoot, 'package.json'), 'utf8'));
    assert.equal(updated.packages.sdlc.version, installed.version);
    assert.ok((await readFile(resolve(root, 'LIGHTHOUSE.md'), 'utf8')).includes(`@juangcarmona/lighthouse-sdlc@${installed.version}`));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('packed upgrade script carries the catalog and migrates an isolated adopter', async () => {
  const { root, old } = await legacy();
  try {
    for (const name of ['lighthouse', 'lighthouse-sdlc']) {
      const pack = spawnSync('npm', ['pack', '--workspace', `@juangcarmona/${name}`, '--pack-destination', root, '--json'], { encoding: 'utf8' });
      assert.equal(pack.status, 0, pack.stderr);
      const [{ filename }] = JSON.parse(pack.stdout);
      const target = resolve(root, 'node_modules/@juangcarmona', name);
      await mkdir(target, { recursive: true });
      const unpack = spawnSync('tar', ['-xzf', resolve(root, filename), '--strip-components=1', '-C', target], { encoding: 'utf8' });
      assert.equal(unpack.status, 0, unpack.stderr);
    }
    const script = resolve(root, 'node_modules/@juangcarmona/lighthouse/upgrades/agent-skills.mjs');
    const preview = spawnSync(process.execPath, [script, '--format', 'json'], { cwd: root, encoding: 'utf8' });
    assert.equal(preview.status, 0, preview.stderr);
    assert.ok(JSON.parse(preview.stdout).changes.some(change => change.path === old && change.action === 'remove'));
    const apply = spawnSync(process.execPath, [script, '--apply'], { cwd: root, encoding: 'utf8' });
    assert.equal(apply.status, 0, apply.stderr);
    await assert.rejects(readFile(resolve(root, old)), { code: 'ENOENT' });
    for (const [path, content] of Object.entries(resources)) assert.equal(await readFile(resolve(root, path), 'utf8'), content, path);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('a missing catalog dependency cannot create a partial baseline', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'lighthouse-missing-skills-'));
  try {
    const copied = resolve(root, 'cli');
    const consumer = resolve(root, 'consumer');
    await cp(dirname(dirname(cli)), copied, { recursive: true });
    await mkdir(consumer);
    const result = spawnSync(process.execPath, [resolve(copied, 'src/lighthouse.mjs'), 'init', '--name', 'Incomplete'], { cwd: consumer, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Pinned skill catalog is unavailable/);
    assert.deepEqual(await readdir(consumer), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});
