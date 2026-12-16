import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { projectionPathProblem } from './skills-upgrade.mjs';

const recordPath = '.lighthouse/markdown.json';
const workflowPath = '.github/workflows/lighthouse-markdown.yml';
const configNames = ['.markdownlint-cli2.jsonc', '.markdownlint-cli2.yaml', '.markdownlint-cli2.cjs', '.markdownlint-cli2.mjs', '.markdownlint.json', '.markdownlint.jsonc', '.markdownlint.yaml', '.markdownlint.yml', '.markdownlint.cjs', '.markdownlint.mjs'];
const publisherConfigs = new Set(['.markdownlint-cli2.jsonc', '.markdownlint-cli2.yaml', '.markdownlint.json', '.markdownlint.jsonc', '.markdownlint.yaml', '.markdownlint.yml']);
const repair = 'lighthouse reconcile --scope markdown';
const versionFromCommand = command => typeof command === 'string' ? command.match(/^npx (?:-y|--yes) markdownlint-cli2@(\d+\.\d+\.\d+)$/)?.[1] : null;
const cli2Configs = new Set(['.markdownlint-cli2.jsonc', '.markdownlint-cli2.yaml']);
class MarkdownParserUnavailableError extends Error {
  constructor() {
    super('Markdown configuration parsers are unavailable; run npm install --ignore-scripts before verifying this project.');
    this.name = 'MarkdownParserUnavailableError';
  }
}
async function parseDiscoveryConfig(path, content) {
  try {
    if (path.endsWith('.jsonc')) {
      const { parse: parseJsonc, printParseErrorCode } = await import('jsonc-parser');
      const errors = [];
      const config = parseJsonc(content, errors, { allowTrailingComma: true });
      if (errors.length) throw Error(`${path} has invalid JSONC: ${printParseErrorCode(errors[0].error)}.`);
      return config;
    }
    const { load: loadYaml } = await import('js-yaml');
    return loadYaml(content);
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') throw new MarkdownParserUnavailableError();
    throw error;
  }
}
function hasAffirmativeGlobs(config) {
  return Array.isArray(config?.globs) && config.globs.some(glob => typeof glob === 'string' && glob.trim() !== '' && !glob.trim().startsWith('!'));
}
async function discoveryProblems(root, configs) {
  const found = configs.filter(name => cli2Configs.has(name));
  if (!found.length) return ['no supported CLI2 configuration declares Markdown discovery globs'];
  const problems = [];
  for (const name of found) {
    try {
      const config = await parseDiscoveryConfig(name, await read(root, name));
      if (!hasAffirmativeGlobs(config)) problems.push(`${name} must declare at least one affirmative globs entry to select Markdown files`);
    } catch (error) {
      if (error instanceof MarkdownParserUnavailableError) throw error;
      problems.push(error.message);
    }
  }
  return problems;
}
async function read(root, path) {
  try { return await readFile(join(root, path), 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
const workflow = `name: Lighthouse Markdown
on: [pull_request, push, workflow_dispatch]
permissions:
  contents: read
jobs:
  markdownlint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci --ignore-scripts
      - run: npm run markdownlint
`;

export async function planMarkdown(root, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw Error('The Lighthouse package is missing its exact markdownlint-cli2 dependency pin; reinstall the complete package.');
  const operations = [], conflicts = [];
  const add = async (path, content) => {
    const unsafe = projectionPathProblem(root, path);
    if (unsafe) { conflicts.push(`${path}: ${unsafe}`); return; }
    const before = await read(root, path);
    if (before !== content) operations.push({ path, action: before === null ? 'create' : 'update', before, content });
  };
  const before = await read(root, 'package.json');
  const pkg = before === null ? { private: true } : JSON.parse(before);
  pkg.scripts ??= {};
  if (!pkg.scripts.markdownlint) {
    pkg.scripts.markdownlint = `npx -y markdownlint-cli2@${version}`;
  }
  const selectedVersion = versionFromCommand(pkg.scripts.markdownlint);
  if (!selectedVersion) conflicts.push(`scripts.markdownlint is preserved but the publisher cannot run it: ${JSON.stringify(pkg.scripts.markdownlint)}. Keep it as markdownlint:local and set scripts.markdownlint to "npx -y markdownlint-cli2@${version}" after reviewing equivalent rules.`);
  // Existing dependency versions belong to the adopter; the pinned npx command also works without a direct dependency.
  if (!pkg.dependencies?.['markdownlint-cli2'] && !pkg.devDependencies?.['markdownlint-cli2']) {
    pkg.devDependencies ??= {};
    pkg.devDependencies['markdownlint-cli2'] = selectedVersion ?? version;
  }
  pkg.scripts.verify ??= 'lighthouse verify';
  if (before === null || JSON.stringify(JSON.parse(before)) !== JSON.stringify(pkg)) await add('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
  const configs = [];
  for (const name of configNames) if (await read(root, name) !== null) configs.push(name);
  if (configs.some(name => !publisherConfigs.has(name))) conflicts.push(`The publisher cannot load ${configs.filter(name => !publisherConfigs.has(name)).join(', ')}. Keep the original under a .local suffix and provide an equivalent .markdownlint-cli2.jsonc or .markdownlint.jsonc policy for publication.`);
  if (!configs.length) {
    if (await read(root, '.markdownlint-rules.cjs') !== null) conflicts.push('Existing .markdownlint-rules.cjs has no configuration; connect it explicitly before adopting the default policy.');
    else for (const name of ['.markdownlint-cli2.jsonc', '.markdownlint-rules.cjs']) await add(name, await readFile(new URL(`../assets/markdown/${name}`, import.meta.url), 'utf8'));
  }
  if (configs.some(name => cli2Configs.has(name))) {
    try {
      for (const problem of await discoveryProblems(root, configs)) conflicts.push(`Markdown discovery needs review: ${problem}. Add a reviewed positive Markdown glob, such as "**/*.md", without changing the existing rules or exclusions, then rerun the preview.`);
    } catch (error) {
      if (!(error instanceof MarkdownParserUnavailableError)) throw error;
      conflicts.push(error.message);
    }
  }
  if (configs.length && !configs.some(name => name.startsWith('.markdownlint-cli2.'))) {
    await add('.markdownlint-cli2.jsonc', `${JSON.stringify({ globs: ['**/*.md'], ignores: ['**/node_modules/**', '**/bin/**', '**/obj/**', '**/dist/**', '.agents/**'] }, null, 2)}\n`);
  }
  const existingWorkflow = await read(root, workflowPath);
  if (existingWorkflow !== null && existingWorkflow !== workflow) conflicts.push(`${workflowPath} differs; preserve it and restore the Lighthouse Markdown workflow at this path after reviewing the diff.`);
  else await add(workflowPath, workflow);
  const record = await read(root, recordPath);
  if (record === null) await add(recordPath, `${JSON.stringify({ schemaVersion: 1, enabled: true }, null, 2)}\n`);
  else if (JSON.parse(record).schemaVersion !== 1 || JSON.parse(record).enabled !== true) conflicts.push(`${recordPath} must declare schemaVersion: 1 and enabled: true; Markdown lint is required by the baseline.`);
  return { status: conflicts.length ? 'blocked' : 'ready', version: selectedVersion ?? version, operations, conflicts,
    commands: { install: 'npm install --ignore-scripts', local: 'npm run markdownlint', verify: 'lighthouse verify', ci: `${workflowPath}: npm run markdownlint`, publication: 'Pinned markdownlint-cli2 with the admitted repository policy; missing or incompatible commands stop publication.' },
    nextAction: conflicts.length ? 'Resolve the Markdown conflicts, then rerun the preview.' : `${repair} --apply, then npm install --ignore-scripts and lighthouse verify` };
}

export function printMarkdownPlan(plan) {
  console.log(`  Markdown: ${plan.status}; markdownlint-cli2@${plan.version}`);
  for (const operation of plan.operations) console.log(`  markdown ${operation.action} ${operation.path}`);
  for (const [phase, command] of Object.entries(plan.commands)) console.log(`  markdown ${phase}: ${command}`);
}

export async function applyMarkdown(root, plan) {
  if (plan.conflicts.length) throw Error(plan.conflicts.join('\n'));
  // Recheck all inputs before making any change. Never replace a file changed after preview.
  for (const operation of plan.operations) {
    const unsafe = projectionPathProblem(root, operation.path);
    if (unsafe || await read(root, operation.path) !== operation.before) throw Error(`Markdown adoption stopped: ${operation.path} changed during planning${unsafe ? `: ${unsafe}` : ''}.`);
  }
  for (const operation of plan.operations) {
    await mkdir(dirname(join(root, operation.path)), { recursive: true });
    await writeFile(join(root, operation.path), operation.content, { flag: operation.action === 'create' ? 'wx' : 'w' });
  }
}

export async function verifyMarkdown(root) {
  const result = { id: 'repository.markdown', owner: 'lighthouse', level: 'required', kind: 'hard', verification: 'deterministic', status: 'unconfigured', evidence: [], problems: [], nextAction: repair };
  const reject = (status, message) => ({ ...result, status, problems: [`Markdown ${status}: ${message}`] });
  try {
    const record = await read(root, recordPath);
    if (record === null) return reject('unconfigured', `adoption is pending; run ${repair}, review the plan, then add --apply and run npm install --ignore-scripts.`);
    const policy = JSON.parse(record);
    if (policy.schemaVersion !== 1 || policy.enabled !== true) return reject('failed', `${recordPath} must enable this required baseline check (schemaVersion: 1, enabled: true).`);
    const pkg = JSON.parse(await read(root, 'package.json') ?? '{}');
    if (!pkg.scripts?.markdownlint) return reject('failed', `declared policy has no scripts.markdownlint; run ${repair} then ${repair} --apply.`);
    if (!versionFromCommand(pkg.scripts.markdownlint)) return reject('failed', `the publisher cannot recognize scripts.markdownlint. Run ${repair} for a concrete repair; the existing command is preserved.`);
    let configured = false;
    const existingConfigs = [];
    for (const name of configNames) {
      if (await read(root, name) === null) continue;
      if (!publisherConfigs.has(name)) return reject('failed', `the publisher cannot load ${name}; run ${repair} for a repair.`);
      configured = true;
      existingConfigs.push(name);
    }
    if (!configured) return reject('failed', `no Markdown configuration exists; run ${repair} then apply the reviewed plan.`);
    let discovery;
    try { discovery = await discoveryProblems(root, existingConfigs); }
    catch (error) {
      if (!(error instanceof MarkdownParserUnavailableError)) throw error;
      return { ...reject('unavailable', error.message), nextAction: 'npm install --ignore-scripts' };
    }
    if (discovery.length) return reject('failed', `Markdown discovery needs review: ${discovery.join('; ')}. Add a reviewed positive Markdown glob, such as "**/*.md", without changing the existing rules or exclusions.`);
    if (await read(root, workflowPath) !== workflow) return reject('failed', `the Markdown PR workflow is missing or differs; run ${repair} for a repair.`);
    const execution = spawnSync('npm', ['run', 'markdownlint'], { cwd: root, encoding: 'utf8', timeout: 120000, maxBuffer: 1024 * 1024 });
    result.evidence.push({ command: 'npm run markdownlint', exitCode: execution.status, publicationCommand: 'recognized', ci: workflowPath });
    if (execution.error || execution.status !== 0) return { ...reject(execution.error ? 'unavailable' : 'failed', `npm run markdownlint did not pass. Fix the reported documents or configuration and rerun it.\n${execution.error?.message ?? ''}${execution.stdout ?? ''}${execution.stderr ?? ''}`), evidence: result.evidence, nextAction: 'npm run markdownlint' };
    return { ...result, status: 'passed', nextAction: null };
  } catch (error) { return reject('failed', `${error.message}; run ${repair}.`); }
}
