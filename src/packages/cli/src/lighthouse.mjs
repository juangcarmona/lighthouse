#!/usr/bin/env node
import { access, chmod, lstat, mkdir, readFile, readdir, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { constants, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { basename, dirname, resolve } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { evaluateGuardrails, readGuardrailCatalog } from './guardrails.mjs';
import { composeProfiles, normalizeApplication, profileCompositionResult, readProfileCatalog } from './profiles.mjs';
import { hasUnresolvedQuestions, manifestFromInitPlan, validateInitPlan } from './init-plan.mjs';
import { readCommandAliases, verifyCommandAliases } from './aliases.mjs';
import { githubProfileCommand, localGithubProfileStatus } from './github-profile.mjs';
import { inspectProductContract, productSerialization } from './product-definition.mjs';
import { isRetiredSkillPath, projectionPathProblem, retiredSkillChanges } from './skills-upgrade.mjs';
import { planMarkdown, printMarkdownPlan, applyMarkdown, verifyMarkdown } from './markdown.mjs';
let skillEntry;
try { skillEntry = createRequire(import.meta.url).resolve('@juangcarmona/lighthouse-sdlc/skills'); }
catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
const bundledSkills = new URL('../assets/agent-skills/src/skills.mjs', import.meta.url);
const sdlcSkills = skillEntry ? await import(skillEntry) : existsSync(bundledSkills) ? await import(bundledSkills) : null;
const agentSkillFiles = sdlcSkills?.projectSkillFiles() ?? {};
const agentSkillPaths = Object.keys(agentSkillFiles);
let sdlcCapabilities;
let sdlcReconcile;
let sdlcGithub;
let sdlcAliases;
let sdlcEvidence;
let sdlcWorkflows;
try {
  [sdlcCapabilities, sdlcReconcile, sdlcGithub] = await Promise.all([
    import('@juangcarmona/lighthouse-sdlc/capabilities'),
    import('@juangcarmona/lighthouse-sdlc/reconcile'),
    import('@juangcarmona/lighthouse-sdlc/github'),
  ]);
} catch { /* Standalone generated starters can run without the optional SDLC package. */ }
try { sdlcAliases = await import('@juangcarmona/lighthouse-sdlc/aliases'); } catch { /* Older standalone installations may not publish aliases. */ }
try { sdlcEvidence = await import('@juangcarmona/lighthouse-sdlc/evidence'); } catch { /* Older standalone installations may not publish evidence. */ }
try { sdlcWorkflows = await import('@juangcarmona/lighthouse-sdlc/workflow'); } catch { /* Older installations do not publish managed housekeeping. */ }

const root = process.cwd();
const packageRequire = createRequire(import.meta.url);
const cliPackage = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
function installedPackageVersion(name, entry) {
  try {
    const entryPath = packageRequire.resolve(`${name}/${entry}`);
    return JSON.parse(readFileSync(resolve(dirname(entryPath), 'package.json'), 'utf8')).version;
  } catch { return null; }
}
const manifestPath = resolve(root, 'lighthouse.json');
const projection = 'LIGHTHOUSE.md';
const upgradeStateRelative = '.lighthouse/upgrade.json';
const upgradeStatePath = resolve(root, upgradeStateRelative);
const layout = ['src', 'docs', 'infra', 'scripts'];
const sdlcPackage = { name: '@juangcarmona/lighthouse-sdlc', version: installedPackageVersion('@juangcarmona/lighthouse-sdlc', 'contract.json') ?? '0.1.0' };
const uiPackage = { name: '@juangcarmona/lighthouse-ui', version: installedPackageVersion('@juangcarmona/lighthouse-ui', 'DESIGN.md') ?? '0.1.0' };
const managedPaths = [
  projection,
  'scripts/lighthouse-guard.mjs',
  '.husky/commit-msg',
  '.husky/pre-push',
  '.github/workflows/lighthouse.yml',
  '.lighthouse/sdlc.json',
  '.agents/skills/lighthouse-init/SKILL.md',
  upgradeStateRelative,
  '.lighthouse/commands.json',
  ...(sdlcWorkflows?.housekeepingFiles ? ['.github/workflows/lighthouse-worker-maintenance.yml', '.lighthouse/housekeeping.json'] : []),
];
const profileManagedPaths = Object.freeze({
  'visual-theme': ['docs/design/DESIGN.md', '.agents/skills/lighthouse-ui/SKILL.md'],
  'dotnet-backend': ['docs/profiles/dotnet/README.md', 'docs/profiles/dotnet/adoption.md', 'docs/profiles/dotnet/architecture.md', 'docs/profiles/dotnet/guardrails.md', 'docs/profiles/dotnet/practices.md', 'docs/profiles/dotnet/testing-and-development.md', 'docs/profiles/dotnet/use-cases.md', '.agents/skills/lighthouse-dotnet/SKILL.md'],
  'react-web-platform': ['docs/profiles/react-web-platform/README.md', 'docs/profiles/react-web-platform/adoption.md', 'docs/profiles/react-web-platform/structure.md', 'docs/profiles/react-web-platform/guardrails.md', 'docs/profiles/react-web-platform/testing.md', '.agents/skills/lighthouse-react-web/SKILL.md'],
  'web-bff': ['docs/profiles/web-bff/README.md', 'docs/profiles/web-bff/adoption.md', 'docs/profiles/web-bff/security.md', 'docs/profiles/web-bff/testing.md', '.agents/skills/lighthouse-web-bff/SKILL.md'],
  'pwa-capability': ['docs/profiles/pwa-capability/README.md', 'docs/profiles/pwa-capability/adoption.md', 'docs/profiles/pwa-capability/guardrails.md', 'docs/profiles/pwa-capability/offline.md', 'docs/profiles/pwa-capability/testing.md', '.agents/skills/lighthouse-pwa/SKILL.md'],
  'mobile-expo': ['docs/profiles/mobile-expo/README.md', 'docs/profiles/mobile-expo/adoption.md', 'docs/profiles/mobile-expo/guardrails.md', 'docs/profiles/mobile-expo/testing.md', '.agents/skills/lighthouse-mobile-expo/SKILL.md'],
  'mobile-maui': ['docs/profiles/mobile-maui/README.md', 'docs/profiles/mobile-maui/adoption.md', 'docs/profiles/mobile-maui/guardrails.md', 'docs/profiles/mobile-maui/testing.md', '.agents/skills/lighthouse-mobile-maui/SKILL.md'],
});
const previousManagedPaths = [projection, 'scripts/lighthouse-guard.mjs', '.husky/commit-msg', '.husky/pre-push', '.github/workflows/lighthouse.yml', '.lighthouse/sdlc.json', '.agents/skills/lighthouse-init/SKILL.md'];
const legacyManagedPaths = [projection];
const preSemanticManagedPaths = [projection, 'scripts/lighthouse-guard.mjs', '.husky/commit-msg', '.husky/pre-push', '.github/workflows/lighthouse.yml', '.lighthouse/sdlc.json', upgradeStateRelative];
const preSemanticWithoutUpgradePaths = preSemanticManagedPaths.slice(0, -1);
const supportedProfiles = readProfileCatalog().profiles.map(({ id }) => id);
const branchPattern = '^(feat|fix|docs|refactor|test|chore|build|ci|perf|revert)/[1-9]\\d*-[a-z0-9]+(?:-[a-z0-9]+)*$';
const upgradeSchema = './node_modules/@juangcarmona/lighthouse/assets/schemas/lighthouse-upgrade.schema.json';
const usage = 'Usage: lighthouse <init|aliases|create-dotnet|profiles|authorities|reconcile|upgrade|capabilities|verify> [--name <product>] [--plan-file <path>] [--profile <profile>] [--scope <harness|sdlc|all|markdown>] [--format <text|json>] [--adopt-existing] [--dry-run] [--apply]';

const defaultRepository = () => ({
  layout: [...layout],
  publicSite: { enabled: true },
  conventions: { commits: 'conventional', branchPattern },
});

function managedPathsFor(manifest) {
  const profiles = manifest?.profiles ?? [];
  return [...managedPaths, ...profiles.flatMap((profile) => profileManagedPaths[profile] ?? []), ...agentSkillPaths];
}

function upgradeScopesFor(manifest) {
  return {
    harness: [projection, 'scripts/lighthouse-guard.mjs', '.husky/commit-msg', '.husky/pre-push', '.github/workflows/lighthouse.yml', '.agents/skills/lighthouse-init/SKILL.md', ...((manifest?.profiles ?? []).flatMap((profile) => profileManagedPaths[profile] ?? []))],
    sdlc: ['.lighthouse/sdlc.json', '.lighthouse/commands.json', ...agentSkillPaths, ...(sdlcWorkflows?.housekeepingFiles ? ['.github/workflows/lighthouse-worker-maintenance.yml', '.lighthouse/housekeeping.json'] : [])],
  };
}

function packageAsset(packageName, entry) {
  const path = packageRequire.resolve(`${packageName}/${entry}`);
  return readFileSync(path, 'utf8');
}

function installedUiAuthority() {
  try {
    const metadata = JSON.parse(packageAsset('@juangcarmona/lighthouse-ui', 'package.json'));
    if (metadata.exports?.['./tokens.css'] !== './tokens.css' || metadata.exports?.['./DESIGN.md'] !== './DESIGN.md') return null;
    return { name: metadata.name, version: metadata.version, source: '@juangcarmona/lighthouse-ui/tokens.css', tokens: packageAsset('@juangcarmona/lighthouse-ui', 'tokens.css') };
  } catch { return null; }
}

function profileAssets(manifest) {
  const assets = {};
  if ((manifest?.profiles ?? []).includes('visual-theme')) {
    try {
      assets['docs/design/DESIGN.md'] = packageAsset('@juangcarmona/lighthouse-ui', 'DESIGN.md');
      assets['.agents/skills/lighthouse-ui/SKILL.md'] = packageAsset('@juangcarmona/lighthouse-ui', 'skills/ui-design/SKILL.md');
    } catch (error) {
      throw new Error(`Cannot read the installed Lighthouse UI profile: ${error.message}`);
    }
  }
  if ((manifest?.profiles ?? []).includes('dotnet-backend')) {
    const files = ['README.md', 'adoption.md', 'architecture.md', 'guardrails.md', 'practices.md', 'testing-and-development.md', 'use-cases.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-dotnet/SKILL.md' : `docs/profiles/dotnet/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/dotnet/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse .NET profile: ${error.message}`); }
    }
  }
  if ((manifest?.profiles ?? []).includes('react-web-platform')) {
    const files = ['README.md', 'adoption.md', 'structure.md', 'guardrails.md', 'testing.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-react-web/SKILL.md' : `docs/profiles/react-web-platform/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/react-web-platform/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse React web profile: ${error.message}`); }
    }
  }
  if ((manifest?.profiles ?? []).includes('web-bff')) {
    const files = ['README.md', 'adoption.md', 'security.md', 'testing.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-web-bff/SKILL.md' : `docs/profiles/web-bff/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/web-bff/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse web BFF profile: ${error.message}`); }
    }
  }
  if ((manifest?.profiles ?? []).includes('pwa-capability')) {
    const files = ['README.md', 'adoption.md', 'guardrails.md', 'offline.md', 'testing.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-pwa/SKILL.md' : `docs/profiles/pwa-capability/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/pwa-capability/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse PWA capability: ${error.message}`); }
    }
  }
  if ((manifest?.profiles ?? []).includes('mobile-expo')) {
    const files = ['README.md', 'adoption.md', 'guardrails.md', 'testing.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-mobile-expo/SKILL.md' : `docs/profiles/mobile-expo/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/mobile-expo/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse Expo mobile profile: ${error.message}`); }
    }
  }
  if ((manifest?.profiles ?? []).includes('mobile-maui')) {
    const files = ['README.md', 'adoption.md', 'guardrails.md', 'testing.md', 'SKILL.md'];
    for (const file of files) {
      const target = file === 'SKILL.md' ? '.agents/skills/lighthouse-mobile-maui/SKILL.md' : `docs/profiles/mobile-maui/${file}`;
      try { assets[target] = readFileSync(new URL(`../assets/profiles/mobile-maui/${file}`, import.meta.url), 'utf8'); }
      catch (error) { throw new Error(`Cannot read the installed Lighthouse .NET MAUI mobile profile: ${error.message}`); }
    }
  }
  return assets;
}

function profileArguments(args) {
  const selected = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--profile' && !args[index].startsWith('--profile=')) continue;
    const value = args[index] === '--profile' ? args[++index] : args[index].slice('--profile='.length);
    if (!value || !supportedProfiles.includes(value)) throw new Error(`Unknown profile ${value ?? ''}; use ${supportedProfiles.join(', ')}.`);
    if (!selected.includes(value)) selected.push(value);
  }
  return selected;
}

function defaultManifest(product, profiles = []) {
  const draft = { profiles: [...profiles] };
  const packages = { sdlc: { ...sdlcPackage } };
  if (profiles.includes('visual-theme')) packages.ui = { ...uiPackage };
  return {
    $schema: './node_modules/@juangcarmona/lighthouse/assets/schemas/lighthouse-manifest.schema.json',
    schemaVersion: 1,
    baseline: '0.1.0',
    product,
    application: { shape: 'unknown', stacks: [] },
    profiles: [...profiles],
    integrations: { productShape: null, arcShape: null },
    packages,
    managed: managedPathsFor(draft),
    repository: defaultRepository(),
  };
}

function normalizeRepository(repository) {
  const value = repository && typeof repository === 'object' && !Array.isArray(repository) ? repository : {};
  return {
    layout: Array.isArray(value.layout) ? value.layout : [...layout],
    publicSite: value.publicSite && typeof value.publicSite === 'object'
      ? { enabled: value.publicSite.enabled !== false }
      : { enabled: true },
    conventions: value.conventions && typeof value.conventions === 'object'
      ? {
        commits: value.conventions.commits ?? 'conventional',
        branchPattern: value.conventions.branchPattern ?? branchPattern,
      }
      : { commits: 'conventional', branchPattern },
  };
}

function normalizeSdlcPackage(manifest) {
  const value = manifest?.packages?.sdlc;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return { name: value.name, version: value.version };
}

function sdlcContract() {
  try {
    const path = packageRequire.resolve('@juangcarmona/lighthouse-sdlc/contract.json');
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {
      routes: ['supervised', 'plan-only', 'unattended', 'hotfix', 'stacked'],
      gates: ['triaged', 'ready', 'planned', 'done'],
    };
  }
}

function sdlcCapabilityCatalog() {
  if (!sdlcCapabilities) return null;
  try {
    const path = packageRequire.resolve('@juangcarmona/lighthouse-sdlc/capabilities.json');
    const catalog = JSON.parse(readFileSync(path, 'utf8'));
    const errors = sdlcCapabilities.validateCapabilityCatalog(catalog);
    if (errors.length) throw new Error(errors.map((error) => error.message).join('; '));
    return catalog;
  } catch (error) {
    throw new Error(`Cannot read the installed SDLC capability catalog: ${error.message}`);
  }
}

function capabilityAdoption(previous = null) {
  const catalog = sdlcCapabilityCatalog();
  if (!catalog) return {};
  return Object.fromEntries(catalog.capabilities.map((capability) => {
    const current = previous?.adoption?.[capability.id];
    const status = current?.catalogVersion === catalog.package.version && current?.version === capability.version
      ? current.status
      : sdlcCapabilities.initialAdoptionStatus?.(capability) ?? 'pending-adoption';
    const nextAction = status === 'available'
      ? `lighthouse capabilities select --id ${capability.id} --provider ${capability.provider}`
      : ['adopted', 'declined'].includes(status)
        ? null
        : `lighthouse capabilities plan --id ${capability.id} --provider ${capability.provider} --repo <owner/repo> --plan-file ${capability.id === 'github-profile' ? '<temporary-plan-path>' : `.lighthouse/reconciliation/${capability.id}.plan.json`}`;
    return [capability.id, {
      id: capability.id,
      status,
      selection: capability.selection,
      provider: capability.provider,
      version: capability.version,
      catalogVersion: catalog.package.version,
      nextAction,
      ...(current?.recordPath ? { recordPath: current.recordPath } : {}),
    }];
  }));
}

function sdlcControlPlane(manifest) {
  const selected = normalizeSdlcPackage(manifest);
  if (!selected) return null;
  const contract = sdlcContract();
  return `${JSON.stringify({
    $schema: './node_modules/@juangcarmona/lighthouse-sdlc/schemas/control-plane.schema.json',
    schemaVersion: 1,
    package: selected,
    routes: contract.routes,
    gates: contract.gates,
    state: { provider: 'agent-host' },
    memory: { provider: 'agent-host', scopes: ['run', 'project'] },
    roles: {},
    adapters: {},
  }, null, 2)}\n`;
}

function render(manifest) {
  const repository = normalizeRepository(manifest.repository);
  const publicSite = repository.publicSite.enabled ? 'enabled' : 'disabled';
  const authorities = [
    manifest.integrations.productShape ? 'ProductShape is the adopted authority for product intent and Product Changes; PDaC v1alpha2 is required.' : 'ProductShape is not adopted; every adopter requires explicitly configured PDaC v1alpha2. Review the installed upgrades/pdac-v1alpha2.md guide.',
    manifest.integrations.arcShape ? 'ArcShape is the adopted authority for architecture documentation and decisions.' : 'ArcShape is not adopted; follow the repository-owned architecture guidance.',
  ].join(' ');
  const publicSiteContract = !repository.publicSite.enabled
    ? 'The Lighthouse documentation site is disabled.'
    : Object.values(manifest.integrations).some(version => version === null)
      ? 'The Lighthouse documentation site is enabled but unavailable until both authorities are adopted and validate successfully.'
      : 'The Lighthouse documentation site is enabled; publication requires successful ProductShape and ArcShape validation.';
  const selectedSdlc = normalizeSdlcPackage(manifest);
  const sdlcLine = selectedSdlc ? `- SDLC package: \`${selectedSdlc.name}@${selectedSdlc.version}\`\n` : '';
  const sdlcGuide = selectedSdlc ? 'For delivery, labels or GitHub workflows, read [the installed SDLC delivery guide](node_modules/@juangcarmona/lighthouse-sdlc/README.md) first. Confirm the installed package version, workflow source pin and current branch before describing deployed behavior.\n\n' : '';
  const selectedUi = manifest.packages?.ui;
  const uiLine = selectedUi ? `- UI package: \`${selectedUi.name}@${selectedUi.version}\`\n` : '';
  return `<!-- Generated by Lighthouse. Edit lighthouse.json and regenerate this file. -->\n\n# ${manifest.product} repository baseline\n\n- Baseline: \`${manifest.baseline}\`\n- Product: \`${manifest.product}\`\n- Profiles: ${manifest.profiles.length ? manifest.profiles.map((x) => `\`${x}\``).join(', ') : 'none'}\n${sdlcLine}${uiLine}- ProductShape: ${manifest.integrations.productShape ?? 'not adopted'}\n- Required PDaC serialization: \`v1alpha2\`\n- ArcShape: ${manifest.integrations.arcShape ?? 'not adopted'}\n- Public site: \`${publicSite}\`\n- Repository roots: ${repository.layout.map((x) => `\`${x}/\``).join(', ')}\n- Commit convention: \`${repository.conventions.commits}\`\n\n## Delivery contract\n\n${authorities} Lighthouse installs the repository baseline and verifies the selected integrations.\n\nThe repository keeps source code in \`src/\`, documentation in \`docs/\`, infrastructure in \`infra/\` and repository automation in \`scripts/\`. A project may record a narrow, owned exception, but an initializer never overwrites an existing project file.\n\nThe selected SDLC package owns lifecycle skills, commands, meta-commands, routes and gates. The \`.lighthouse/\` control plane records the selected package, command aliases and host adapters without storing agent runtime data. Use \`lighthouse aliases --format json\` or \`.lighthouse/commands.json\` to discover canonical and short agent commands.\n\n${agentSkillPaths.length ? 'Read [the packaged method policy](.agents/skills/lighthouse-audience-guidance/SKILL.md) before selecting skills. Commands are wrappers that compose methods; their lifecycle contracts remain authoritative. Use [Lighthouse repository preparation](.agents/skills/lighthouse-repository-preparation/SKILL.md) for instruction scope and documentation structure. The pinned catalog is recorded in `.lighthouse/skills.json`.\n\n' : ''}${sdlcGuide}${publicSiteContract} This route publishes product and architecture documentation. Application deployment follows the repository's own delivery policy.\n\n## User identity\n\nWhen the product needs user authentication, delegate it to an external OpenID Connect provider through maintained framework middleware. Reuse an existing shared provider; Keycloak is the recommended self-hosted reference. Do not build password storage, credential recovery or an authorization server without an explicit product and architecture exception. Application authorization stays in the product. Use separate application clients and keep shared identity infrastructure outside application teardown.\n\nRead the installed Lighthouse package guide at \`assets/profiles/identity.md\` before implementing authentication. This is review guidance; foundation verification does not prove runtime authentication or authorization.\n\nThis file is managed. Put repository-specific policy in its own documentation and keep this projection generated from \`lighthouse.json\`.\n`;
}

function guardrailScript(manifest) {
  const pattern = JSON.stringify(normalizeRepository(manifest.repository).conventions.branchPattern);
  return `#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const mode = process.argv[2];
const branchPattern = new RegExp(${pattern}, 'u');
function fail(message) { console.error(message); process.exit(1); }
function branch() {
  try { return execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(); }
  catch { return ''; }
}
const harnesses = 'claude|anthropic|openai|codex|chatgpt|copilot|cursor|gemini|devin|aider|windsurf|codeium|jules';
const signatures = [
  new RegExp('^\\\\s*co-authored-by:[^\\\\n]*(?:' + harnesses + ')', 'imu'),
  new RegExp('generated\\\\s+(?:with|by|using)\\\\s+\\\\[?(?:' + harnesses + ')', 'iu'),
  /🤖[^\\n]*(?:generated|claude|codex|copilot)/iu,
];
function signature(text) {
  for (const pattern of signatures) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return null;
}
function rejectSignature(text, where) {
  const found = signature(text);
  if (found) fail(where + ' contains an agent harness signature: "' + found + '". Remove it; authorship belongs to the human who submits the change.');
}
if (mode === 'commit-msg') {
  const file = process.argv[3];
  if (!file) fail('Usage: lighthouse-guard commit-msg <message-file>');
  const raw = readFileSync(file, 'utf8');
  const scissors = raw.search(/^# -+ >8 -+$/mu);
  const lines = (scissors === -1 ? raw : raw.slice(0, scissors)).split('\\n').filter((line) => !line.startsWith('#'));
  const message = lines.find((line) => line.trim())?.trim() ?? '';
  if (!/^(?:feat|fix|docs|refactor|test|chore|build|ci|perf|revert)(?:\\([^)]+\\))?!?: .+/u.test(message)) fail('Commit message must follow Conventional Commits.');
  rejectSignature(lines.join('\\n'), 'Commit message');
} else if (mode === 'signature') {
  const file = process.argv[3];
  rejectSignature(file ? readFileSync(file, 'utf8') : process.env.LIGHTHOUSE_TEXT ?? '', file ?? 'Text');
} else if (mode === 'branch' || mode === 'verify') {
  const current = branch();
  if (current && !['main', 'master'].includes(current) && !branchPattern.test(current)) fail('Branch ' + current + ' does not match ' + branchPattern.source + '.');
} else fail('Usage: lighthouse-guard <commit-msg|signature|branch|verify>');
`;
}

function commitHook() {
  return '#!/usr/bin/env sh\nset -eu\nnode scripts/lighthouse-guard.mjs commit-msg "$1"\n';
}

function prePushHook() {
  return '#!/usr/bin/env sh\nset -eu\nnode scripts/lighthouse-guard.mjs branch\n';
}

function workflow() {
  return `name: Lighthouse repository guardrails

on:
  pull_request:
    types: [opened, edited, reopened, synchronize]
  push:
    branches: [main]
    paths:
      - "lighthouse.json"
      - "LIGHTHOUSE.md"
      - "src/**"
      - "docs/**"
      - "infra/**"
      - "scripts/**"
      - ".husky/**"
      - ".github/workflows/lighthouse.yml"
  workflow_dispatch:

permissions:
  contents: read

jobs:
  attribution:
    name: Reject agent harness signatures
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Check pull request description
        env:
          LIGHTHOUSE_TEXT: \${{ github.event.pull_request.body }}
        run: node scripts/lighthouse-guard.mjs signature
      - name: Check pull request commit messages
        if: github.event.action != 'edited'
        env:
          BASE_SHA: \${{ github.event.pull_request.base.sha }}
          HEAD_SHA: \${{ github.event.pull_request.head.sha }}
        run: |
          status=0
          for commit in $(git rev-list "$BASE_SHA..$HEAD_SHA"); do
            git log -1 --format=%B "$commit" > "$RUNNER_TEMP/message"
            node scripts/lighthouse-guard.mjs signature "$RUNNER_TEMP/message" || { echo "Commit $commit"; status=1; }
          done
          exit "$status"
  verify:
    name: Verify Lighthouse foundation
    if: github.event_name != 'pull_request' || github.event.action != 'edited'
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci --ignore-scripts
      - run: |
          if [ -f scripts/lighthouse.mjs ]; then node scripts/lighthouse.mjs verify; else npx --no-install lighthouse verify; fi
      - run: node scripts/lighthouse-guard.mjs verify
`;
}

function readSdlcCommandAliases() {
  try {
    const path = packageRequire.resolve('@juangcarmona/lighthouse-sdlc/command-aliases.json');
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch { return null; }
}

function commandAliasesProjection() {
  const contracts = [{ contract: readCommandAliases(), packageVersion: cliPackage.version }];
  const sdlc = readSdlcCommandAliases();
  if (sdlc) contracts.push({ contract: sdlc, packageVersion: sdlcPackage.version });
  const aliases = contracts.flatMap(({ contract, packageVersion }) => (contract.aliases ?? []).map((alias) => ({
    ...alias,
    owner: contract.package.name,
    packageVersion,
  })));
  return {
    schemaVersion: 1,
    contractVersion: 1,
    canonicalNamespace: '/lighthouse',
    aliasNamespace: '/lh',
    packages: contracts.map(({ contract, packageVersion }) => ({
      name: contract.package.name,
      version: packageVersion,
      contractVersion: contract.contractVersion,
      aliases: contract.aliases,
    })),
    aliases,
  };
}

function commandAliasProjectionText(projection) {
  return `${JSON.stringify(projection, null, 2)}\n`;
}

async function commandAliases(format = 'text') {
  const harness = readCommandAliases();
  const errors = await verifyCommandAliases(harness);
  const sdlc = readSdlcCommandAliases();
  if (!sdlc) errors.push({ code: 'aliases.sdlc-unavailable', message: 'The installed SDLC package does not publish command aliases; upgrade it before using the SDLC alias namespace.' });
  else if (sdlcAliases) errors.push(...(await sdlcAliases.verifyCommandAliases(sdlc)));
  else errors.push({ code: 'aliases.sdlc-validator-unavailable', message: 'The installed SDLC package does not publish its alias validator.' });
  const projection = commandAliasesProjection();
  const report = { ...projection, status: errors.length ? 'invalid' : 'valid', valid: errors.length === 0, errors };
  if (format === 'json') console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`Lighthouse command aliases: ${report.status}`);
    for (const alias of report.aliases) console.log(`  ${alias.alias} -> ${alias.canonical}`);
    for (const error of report.errors) console.error(`  ${error.code}: ${error.message}`);
  }
  if (errors.length) process.exitCode = 1;
}

function managedFiles(manifest) {
  const files = {
    [projection]: render(manifest),
    'scripts/lighthouse-guard.mjs': guardrailScript(manifest),
    '.husky/commit-msg': commitHook(),
    '.husky/pre-push': prePushHook(),
    '.github/workflows/lighthouse.yml': workflow(),
    '.agents/skills/lighthouse-init/SKILL.md': readFileSync(new URL('../assets/skills/init/SKILL.md', import.meta.url), 'utf8'),
  };
  Object.assign(files, profileAssets(manifest));
  Object.assign(files, agentSkillFiles);
  const controlPlane = sdlcControlPlane(manifest);
  if (controlPlane) files['.lighthouse/sdlc.json'] = controlPlane;
  if (controlPlane && sdlcWorkflows?.housekeepingFiles) Object.assign(files, sdlcWorkflows.housekeepingFiles(sdlcPackage.version));
  files['.lighthouse/commands.json'] = commandAliasProjectionText(commandAliasesProjection());
  return files;
}

function contentHash(content) {
  return createHash('sha256').update(content).digest('hex');
}

function upgradeState(manifest, files = managedFiles(manifest), previous = null) {
  const scopes = upgradeScopesFor(manifest);
  const entries = Object.fromEntries(Object.entries(files).map(([path, content]) => [path, {
    hash: contentHash(content),
    scope: Object.entries(scopes).find(([, paths]) => paths.includes(path))?.[0] ?? 'harness',
  }]));
  return {
    $schema: upgradeSchema,
    schemaVersion: 1,
    package: { name: cliPackage.name, version: cliPackage.version },
    baseline: manifest.baseline,
    capabilities: { harness: '1', sdlc: files['.lighthouse/sdlc.json'] ? '1' : null },
    adoption: capabilityAdoption(previous),
    projections: { harness: '1', sdlc: files['.lighthouse/sdlc.json'] ? '1' : null },
    lastAppliedMigration: previous?.lastAppliedMigration ?? 'foundation-init-1',
    files: entries,
  };
}

async function readUpgradeState() {
  try { return JSON.parse(await readFile(upgradeStatePath, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`Cannot read ${upgradeStateRelative}: ${error.message}`);
  }
}

async function writeUpgradeState(manifest, previous = null, files = managedFiles(manifest)) {
  const state = upgradeState(manifest, files, previous);
  await mkdir(dirname(upgradeStatePath), { recursive: true });
  await writeFile(upgradeStatePath, `${JSON.stringify(state, null, 2)}\n`, { flag: 'w' });
}

function stateProblems(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return [`${upgradeStateRelative} is missing; run lighthouse reconcile --apply to establish ownership evidence.`];
  const problems = [];
  if (state.schemaVersion !== 1) problems.push(`${upgradeStateRelative} has unsupported schemaVersion ${state.schemaVersion}.`);
  if (!state.package || state.package.name !== cliPackage.name || typeof state.package.version !== 'string') problems.push(`${upgradeStateRelative} does not identify the installed Lighthouse package.`);
  if (!state.files || typeof state.files !== 'object' || Array.isArray(state.files)) problems.push(`${upgradeStateRelative} does not contain file ownership evidence.`);
  return problems;
}

function scopesFromArgs(args, manifest) {
  const upgradeScopes = upgradeScopesFor(manifest);
  const selected = new Set();
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--scope' && !args[index].startsWith('--scope=')) continue;
    const value = args[index] === '--scope' ? args[index + 1] : args[index].slice('--scope='.length);
    if (args[index] === '--scope') index += 1;
    if (!value) throw new Error('--scope requires harness, sdlc or all');
    for (const scope of value.split(',')) {
      if (scope === 'all') { selected.add('harness'); selected.add('sdlc'); }
      else if (scope === 'harness' || scope === 'sdlc') selected.add(scope);
      else throw new Error(`Unknown upgrade scope ${scope}; use harness, sdlc or all.`);
    }
  }
  return selected.size ? selected : new Set(Object.keys(upgradeScopes));
}

function selectedPaths(scopes, manifest) {
  const upgradeScopes = upgradeScopesFor(manifest);
  return new Set([...scopes].flatMap((scope) => upgradeScopes[scope]));
}

function classifyUpgradeFile(path, current, expected, recordedHash) {
  if (current === null) return { classification: 'additive', action: 'add' };
  const currentHash = contentHash(current);
  if (current === expected && currentHash === recordedHash) return { classification: 'unchanged', action: 'keep' };
  if (current === expected && currentHash !== recordedHash) return { classification: 'adoptable', action: 'record' };
  if (recordedHash && currentHash === recordedHash) return { classification: 'adoptable', action: 'update' };
  if (recordedHash) return { classification: 'customized', action: 'preserve', reason: 'current content differs from the recorded projection' };
  return { classification: 'conflicting', action: 'review', reason: 'ownership is not recorded for this path' };
}

function isOptionalWorkflow(path) {
  return /^\.github\/workflows\/lighthouse-sdlc-(router\.yml|(?:triage|refine|propose|implement|integrate|review)\.(?:md|lock\.yml))$/.test(path) || path === '.github/workflows/shared/lighthouse-sdlc-stage.md';
}

async function planUpgrade(manifest, scopes) {
  const state = await readUpgradeState();
  const productDefinition = await inspectProductContract(root, installedPackageVersion('@prodshape/cli', 'package.json'));
  const problems = stateProblems(state);
  const unsafeState = projectionPathProblem(root, upgradeStateRelative);
  if (unsafeState) problems.push(`${upgradeStateRelative}: ${unsafeState}`);
  const updatedManifest = { ...manifest, managed: scopes.has('sdlc') ? manifest.managed.filter(path => !isOptionalWorkflow(path)) : manifest.managed };
  if (scopes.has('sdlc') && agentSkillPaths.length) {
    if (!scopes.has('harness') && manifest.packages?.sdlc && manifest.packages.sdlc.version !== sdlcPackage.version) problems.push('Changing the SDLC package pin also changes LIGHTHOUSE.md; use --scope all for the coordinated catalog upgrade.');
    updatedManifest.managed = managedPathsFor(manifest);
    if (manifest.packages?.sdlc || scopes.has('harness')) updatedManifest.packages = { ...manifest.packages, sdlc: { ...sdlcPackage } };
  }
  const files = managedFiles(updatedManifest);
  const paths = selectedPaths(scopes, manifest);
  const upgradeScopes = upgradeScopesFor(manifest);
  const changes = [];
  for (const path of Object.keys(files).filter((candidate) => paths.has(candidate))) {
    const unsafe = projectionPathProblem(root, path);
    if (unsafe) { changes.push({ path, scope: Object.entries(upgradeScopes).find(([, values]) => values.includes(path))?.[0], classification: 'conflicting', action: 'review', reason: unsafe }); continue; }
    const target = resolve(root, path);
    const current = await exists(target) ? await readFile(target, 'utf8') : null;
    const expected = files[path];
    const recordedHash = state?.files?.[path]?.hash;
    const result = classifyUpgradeFile(path, current, expected, recordedHash);
    if (agentSkillPaths.includes(path) && result.classification === 'customized') Object.assign(result, { classification: 'conflicting', action: 'review', reason: 'customized skill must be reconciled before changing the pinned catalog' });
    changes.push({ path, scope: Object.entries(upgradeScopes).find(([, values]) => values.includes(path))?.[0], observedHash: current === null ? null : contentHash(current), ...result });
  }
  if (scopes.has('sdlc') && agentSkillPaths.length) changes.push(...retiredSkillChanges(root, state));
  if (scopes.has('sdlc') && manifest.managed.some(isOptionalWorkflow)) {
    changes.push({ path: 'lighthouse.json', scope: 'sdlc', classification: 'adoptable', action: 'update', reason: 'release optional workflow ownership; preserve all workflow files' });
  }
  if (state?.baseline && state.baseline !== manifest.baseline) {
    changes.unshift({ path: 'baseline', scope: 'harness', classification: 'breaking', action: 'review', reason: `baseline ${state.baseline} is not compatible with ${manifest.baseline}` });
  }
  if (JSON.stringify(updatedManifest) !== JSON.stringify(manifest) && !changes.some(change => change.path === 'lighthouse.json')) changes.push({ path: 'lighthouse.json', scope: 'sdlc', classification: 'adoptable', action: 'update', reason: 'record the selected skill catalog and managed inventory' });
  return {
    updatedManifest,
    source: {
      package: state?.package ?? null,
      baseline: state?.baseline ?? null,
      capabilities: state?.capabilities ?? null,
      adoption: state?.adoption ?? null,
      projections: state?.projections ?? null,
      lastAppliedMigration: state?.lastAppliedMigration ?? null,
    },
    target: {
      package: { name: cliPackage.name, version: cliPackage.version },
      baseline: manifest.baseline,
      capabilities: { harness: '1', sdlc: files['.lighthouse/sdlc.json'] ? '1' : null },
      adoption: capabilityAdoption(state),
      projections: { harness: '1', sdlc: files['.lighthouse/sdlc.json'] ? '1' : null },
    },
    scopes: [...scopes],
    housekeeping: {
      installation: scopes.has('sdlc') ? 'review managed changes below' : 'deferred: SDLC scope not selected',
      requirements: sdlcWorkflows?.housekeepingRequirements ?? null,
      configuration: 'Repository variables and report-index authority require operator review; not checked by local installation.',
      activation: 'Not changed by installation; explicit opt-in required.',
      runtime: 'No native complete-scan or verified-effect evidence is established by this plan.',
    },
    prerequisites: problems.length ? [{ status: 'failed', message: problems.join(' ') }] : [{ status: 'passed', message: 'Ownership metadata is readable.' }],
    changes,
    verification: ['lighthouse verify'],
    recovery: 'Restore the pre-update commit or rerun lighthouse upgrade after resolving the reported ownership conflict.',
    adoption: {
      status: productDefinition.status !== 'passed' || Object.values(capabilityAdoption(state)).some((item) => !['adopted', 'declined', 'available'].includes(item.status)) ? 'pending' : 'complete',
      productDefinition,
      capabilities: capabilityAdoption(state),
      externalWrites: 'none',
    },
    problems,
  };
}

function printUpgradePlan(plan) {
  console.log('Lighthouse upgrade plan:');
  console.log(`  Housekeeping: ${plan.housekeeping.installation}. ${plan.housekeeping.activation}`);
  if (plan.housekeeping.requirements) console.log(`  Configure: ${plan.housekeeping.requirements.configuration.join('; ')}. Activate explicitly: ${plan.housekeeping.requirements.explicitActivation.join(', ')}. ${plan.housekeeping.runtime}`);
  console.log(`  package ${plan.source.package?.version ?? 'unknown'} -> ${plan.target.package.version}`);
  console.log(`  baseline ${plan.source.baseline ?? 'unknown'} -> ${plan.target.baseline}`);
  console.log(`  scopes ${plan.scopes.join(', ')}`);
  for (const prerequisite of plan.prerequisites) console.log(`  prerequisite ${prerequisite.status}: ${prerequisite.message}`);
  for (const change of plan.changes) console.log(`  ${change.classification} ${change.action} ${change.path}${change.reason ? ` (${change.reason})` : ''}`);
  if (plan.adoption) {
    printProductContract(plan.adoption.productDefinition);
    console.log(`  capability adoption ${plan.adoption.status} (external writes: ${plan.adoption.externalWrites})`);
    for (const capability of Object.values(plan.adoption.capabilities)) {
      console.log(`  capability ${capability.id ?? capability.provider} ${capability.status}${capability.nextAction ? `; next: ${capability.nextAction}` : ''}`);
    }
  }
  if (plan.problems.length) for (const problem of plan.problems) console.error(`  adoption gap ${problem}`);
  console.log(`  verify ${plan.verification[0]}`);
  console.log(`  recovery ${plan.recovery}`);
}

function validate(manifest) {
  const problems = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return ['manifest must be an object'];
  const allowed = ['$schema', 'schemaVersion', 'baseline', 'product', 'application', 'profiles', 'integrations', 'packages', 'managed', 'repository', 'semanticTokens'];
  for (const key of Object.keys(manifest)) if (!allowed.includes(key)) problems.push(`unknown field ${key}`);
  for (const key of ['schemaVersion', 'baseline', 'product', 'profiles', 'integrations', 'managed']) {
    if (!(key in manifest)) problems.push(`missing ${key}`);
  }
  if (manifest.schemaVersion !== 1) problems.push('schemaVersion must be 1');
  if (manifest.baseline !== '0.1.0') problems.push('this verifier supports baseline 0.1.0');
  if ('$schema' in manifest && typeof manifest.$schema !== 'string') problems.push('$schema must be a string');
  if (typeof manifest.product !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/.test(manifest.product)) {
    problems.push('product must be a readable name of 1–64 characters');
  }
  if ('application' in manifest) {
    const application = manifest.application;
    if (!application || typeof application !== 'object' || Array.isArray(application)
        || !['unknown', 'frontend', 'backend', 'full-stack', 'service', 'library', 'tooling', 'cli', 'worker', 'mobile'].includes(application.shape)
        || !Array.isArray(application.stacks) || application.stacks.some((stack) => typeof stack !== 'string' || !stack)
        || new Set(application.stacks).size !== application.stacks.length) {
      problems.push('application must declare a supported shape and unique stack names');
    }
  }
  const profiles = supportedProfiles;
  if (!Array.isArray(manifest.profiles) || manifest.profiles.some((p) => !profiles.includes(p))
      || new Set(manifest.profiles).size !== manifest.profiles.length) {
    problems.push('profiles must be unique supported profile names');
  }
  const integrations = manifest.integrations;
  const keys = ['productShape', 'arcShape'];
  const pin = /^(?:\d+\.\d+\.\d+|[a-f0-9]{40})$/;
  if (!integrations || typeof integrations !== 'object' || Array.isArray(integrations)
      || Object.keys(integrations).length !== keys.length
      || keys.some((key) => !(key in integrations)
        || (integrations[key] !== null && (typeof integrations[key] !== 'string' || !pin.test(integrations[key]))))) {
    problems.push('integrations must declare productShape and arcShape as exact versions, commit hashes or null');
  }
  if ('packages' in manifest) {
    const packages = manifest.packages;
    const selected = packages?.sdlc;
    const selectedUi = packages?.ui;
    const hasVisualProfile = manifest.profiles?.includes('visual-theme');
    if (!packages || typeof packages !== 'object' || Array.isArray(packages)
        || !Object.keys(packages).every((key) => ['sdlc', 'ui'].includes(key))
        || Object.keys(packages).length < 1 || Object.keys(packages).length > 2
        || !selected || typeof selected !== 'object' || Array.isArray(selected)
        || Object.keys(selected).length !== 2
        || selected.name !== sdlcPackage.name
        || typeof selected.version !== 'string' || !pin.test(selected.version)) {
      problems.push(`packages.sdlc must declare ${sdlcPackage.name} and an exact version or commit hash`);
    }
    if (hasVisualProfile && (!selectedUi || typeof selectedUi !== 'object' || Array.isArray(selectedUi)
        || Object.keys(selectedUi).length !== 2
        || selectedUi.name !== uiPackage.name
        || typeof selectedUi.version !== 'string' || !pin.test(selectedUi.version))) {
      problems.push(`packages.ui must declare ${uiPackage.name} and an exact version or commit hash when visual-theme is selected`);
    }
    if (!hasVisualProfile && selectedUi) problems.push('packages.ui requires the visual-theme profile');
  } else if (manifest.profiles?.includes('visual-theme')) {
    problems.push(`packages must declare ${sdlcPackage.name} and ${uiPackage.name} when visual-theme is selected`);
  }
  // Normalize only known catalog and retired method members, preserving exact
  // historical inventories and rejecting unrelated paths or duplicate members.
  const inventory = Array.isArray(manifest.managed) ? manifest.managed.filter(path => !agentSkillPaths.includes(path) && !isRetiredSkillPath(path) && !isOptionalWorkflow(path)) : null;
  const historicalInventories = [managedPathsFor(manifest).filter(path => !agentSkillPaths.includes(path)), managedPaths, previousManagedPaths, legacyManagedPaths, preSemanticManagedPaths, preSemanticWithoutUpgradePaths];
  const withoutHousekeeping = paths => paths.filter(path => !['.github/workflows/lighthouse-worker-maintenance.yml', '.lighthouse/housekeeping.json'].includes(path));
  const validInventory = inventory && historicalInventories.flatMap(paths => [paths, withoutHousekeeping(paths)]).some(paths => inventory.length === paths.length && inventory.every((path, index) => path === paths[index]));
  if (!validInventory) problems.push(`managed must be ${legacyManagedPaths.join(', ')}, the previous Lighthouse guardrail set or the selected profile set`);
  if ('repository' in manifest) {
    const repository = manifest.repository;
    if (!repository || typeof repository !== 'object' || Array.isArray(repository)) {
      problems.push('repository must be an object');
    } else {
      if (!Array.isArray(repository.layout) || repository.layout.length !== layout.length
          || repository.layout.some((entry, index) => entry !== layout[index])) {
        problems.push(`repository.layout must be ${layout.map((entry) => `'${entry}'`).join(', ')}`);
      }
      if (!repository.publicSite || typeof repository.publicSite.enabled !== 'boolean') {
        problems.push('repository.publicSite.enabled must be a boolean');
      }
      if (!repository.conventions || repository.conventions.commits !== 'conventional'
          || typeof repository.conventions.branchPattern !== 'string') {
        problems.push('repository.conventions must declare conventional commits and a branchPattern');
      } else {
        try { new RegExp(repository.conventions.branchPattern, 'u'); }
        catch { problems.push('repository.conventions.branchPattern must be a valid regular expression'); }
      }
    }
  }
  return problems;
}

async function exists(path) {
  try { await access(path, constants.F_OK); return true; } catch { return false; }
}

async function isDirectory(path) {
  try { return (await stat(path)).isDirectory(); } catch { return false; }
}

async function readManifest() {
  try { return JSON.parse(await readFile(manifestPath, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`Cannot read lighthouse.json: ${error.message}`);
  }
}

function productNameFromArgs(args) {
  const index = args.indexOf('--name');
  const value = index === -1 ? args.find((arg) => arg.startsWith('--name='))?.slice('--name='.length) : args[index + 1];
  if (index === -1 && !value) return basename(root).replace(/[^A-Za-z0-9 ._-]/gu, '').slice(0, 64) || 'adopter';
  if (!value) throw new Error('--name requires a product name');
  return value;
}

function valueFromArgs(args, name) {
  const index = args.indexOf(name);
  if (index !== -1) return args[index + 1];
  return args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
}

async function readInitPlan(planFile) {
  let plan;
  try { plan = JSON.parse(await readFile(resolve(root, planFile), 'utf8')); }
  catch (error) { throw new Error(`Cannot read initialization plan ${planFile}: ${error.message}`); }
  const problems = validateInitPlan(plan, supportedProfiles);
  if (problems.length) throw new Error(`Invalid initialization plan:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
  return plan;
}

function printInitializationPlan(plan, result, format) {
  const report = {
    schemaVersion: 1,
    intent: plan.intent,
    product: plan.product,
    application: plan.application,
    profiles: plan.profiles,
    reference: plan.reference ?? null,
    openQuestions: plan.openQuestions,
    status: result.plan.conflicts.length || plan.openQuestions.length ? 'blocked' : 'ready',
    manifest: {
      product: result.manifest.product,
      application: result.manifest.application,
      profiles: result.manifest.profiles,
    },
    operations: result.plan.operations.map(({ path, action }) => ({ path, action })),
    conflicts: result.plan.conflicts,
    markdown: result.plan.markdown,
    productDefinition: result.plan.productDefinition,
    apply: 'lighthouse init --plan-file <path> --apply',
  };
  if (format === 'json') {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log('Lighthouse semantic initialization plan:');
  printProductContract(result.plan.productDefinition);
  printMarkdownPlan(result.plan.markdown);
  console.log(`  product ${plan.product}`);
  console.log(`  intent ${plan.intent}`);
  console.log(`  application ${plan.application.shape} (${plan.application.stacks.join(', ') || 'no stack'})`);
  console.log(`  profiles ${plan.profiles.join(', ') || 'none'}`);
  console.log(`  reference ${plan.reference?.kind ?? 'none'}`);
  if (plan.openQuestions.length) for (const question of plan.openQuestions) console.error(`  question ${question}`);
  for (const operation of result.plan.operations) console.log(`  ${operation.action} ${operation.path}`);
  for (const conflict of result.plan.conflicts) console.error(`  conflict ${conflict}`);
  console.log('  default is dry-run; apply only after review with --apply');
}

async function activateInstalledHooks() {
  const repository = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8' });
  // Git discovery in a nested target must never configure its parent repository.
  if (repository.status !== 0 || await realpath(repository.stdout.trim()) !== await realpath(root)) return;
  const configured = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: root, encoding: 'utf8' });
  // Exit 1 means absent; success includes explicitly empty and inherited settings.
  if (configured.status === 1) {
    execFileSync('git', ['config', '--local', 'core.hooksPath', '.husky'], { cwd: root, stdio: 'ignore' });
  }
}

async function initializeFromPlan(args, planFile) {
  const plan = await readInitPlan(planFile);
  const format = formatFromArgs(args);
  const apply = args.includes('--apply');
  const dryRun = args.includes('--dry-run') || !apply;
  if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('--apply and --dry-run cannot be used together.');
  if (format === 'json' && apply) throw new Error('--format json is available for semantic initialization dry runs; omit it when applying.');
  const existing = await readManifest();
  let manifest;
  if (existing) {
    const problems = validate(existing);
    if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
    if (existing.product !== plan.product) throw new Error(`Initialization plan targets ${plan.product}, but lighthouse.json belongs to ${existing.product}.`);
    if (JSON.stringify(existing.profiles ?? []) !== JSON.stringify(plan.profiles)) throw new Error('Initialization plan profiles differ from lighthouse.json; resolve the selection before applying.');
    if (JSON.stringify(normalizeApplication(existing.application)) !== JSON.stringify(plan.application)) throw new Error('Initialization plan application differs from lighthouse.json; resolve the selection before applying.');
    manifest = existing;
  } else {
    manifest = manifestFromInitPlan(plan, defaultManifest);
  }
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const composition = composeProfiles(readProfileCatalog(), manifest);
  if (composition.status === 'failed') throw new Error(`Initialization plan has incompatible profiles:\n${composition.selected.flatMap((profile) => profile.problems).map((problem) => `  ${problem}`).join('\n')}`);
  const initialization = { manifest, plan: await planInitialization(manifest, !existing) };
  printInitializationPlan(plan, initialization, format);
  if (initialization.plan.conflicts.length) {
    if (dryRun) process.exitCode = 1;
    else throw new Error('Initialization stopped; resolve the reported conflicts and run the plan again.');
    return;
  }
  if (hasUnresolvedQuestions(plan)) {
    if (dryRun) process.exitCode = 1;
    else throw new Error('Initialization stopped; answer the open questions before using --apply.');
    return;
  }
  if (dryRun) return;
  await applyMarkdown(root, initialization.plan.markdown);
  if (!existing) await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  for (const operation of initialization.plan.operations.filter((item) => item.path.endsWith('/'))) await mkdir(resolve(root, operation.path), { recursive: true });
  const files = managedFiles(manifest);
  for (const [file, content] of Object.entries(files)) {
    await writeFile(resolve(root, file), content, { flag: 'wx', mode: file.startsWith('.husky/') ? 0o755 : 0o644 });
    if (file.startsWith('.husky/')) await chmod(resolve(root, file), 0o755);
  }
  for (const operation of initialization.plan.operations.filter(item => item.content === '')) await writeFile(resolve(root, operation.path), '', { flag: 'wx' });
  await writeUpgradeState(manifest, null, files);
  await activateInstalledHooks();
  console.log(`Initialized ${manifest.product} from the semantic plan. Run lighthouse verify.`);
}

async function planInitialization(manifest, manifestMissing) {
  const operations = [];
  const conflicts = [];
  if (manifestMissing) operations.push({ path: 'lighthouse.json', action: 'create' });
  const files = managedFiles(manifest);
  const directories = new Set(normalizeRepository(manifest.repository).layout);
  for (const file of Object.keys(files)) {
    let directory = dirname(file);
    while (directory !== '.') {
      directories.add(directory);
      directory = dirname(directory);
    }
  }
  for (const directory of [...directories].sort((left, right) => left.split('/').length - right.split('/').length)) {
    const path = resolve(root, directory);
    if (!(await exists(path))) operations.push({ path: `${directory}/`, action: 'create' });
    else if (!(await isDirectory(path))) conflicts.push(`${directory} exists but is not a directory`);
  }
  // Bootstrap markers remain user-owned when real content later replaces an empty root.
  for (const directory of normalizeRepository(manifest.repository).layout) {
    if (Object.keys(files).some(file => file.startsWith(`${directory}/`))) continue;
    const target = resolve(root, directory);
    if (await exists(target) && (!(await lstat(target)).isDirectory() || (await readdir(target)).length)) continue;
    operations.push({ path: `${directory}/.gitkeep`, action: 'create', content: '' });
  }
  for (const file of Object.keys(files)) {
    const unsafe = projectionPathProblem(root, file);
    if (unsafe) { conflicts.push(`${file}: ${unsafe}`); continue; }
    if (await exists(resolve(root, file))) conflicts.push(`${file} already exists; refusing to overwrite it`);
    else operations.push({ path: file, action: 'create' });
  }
  if (await exists(upgradeStatePath)) conflicts.push(`${upgradeStateRelative} already exists; refusing to overwrite it`);
  else operations.push({ path: upgradeStateRelative, action: 'create' });
  const markdown = await planMarkdown(root, cliPackage.dependencies?.['markdownlint-cli2'] ?? cliPackage.devDependencies?.['markdownlint-cli2']);
  conflicts.push(...markdown.conflicts);
  return { operations, conflicts, markdown, productDefinition: await inspectProductContract(root, installedPackageVersion('@prodshape/cli', 'package.json')) };
}

async function planReconciliation(manifest) {
  const operations = [];
  const conflicts = [];
  for (const [path, expected] of Object.entries(managedFiles(manifest))) {
    const unsafe = projectionPathProblem(root, path);
    if (unsafe) { conflicts.push(`${path}: ${unsafe}`); continue; }
    const target = resolve(root, path);
    if (!(await exists(target))) {
      operations.push({ path, action: 'create', content: expected });
      continue;
    }
    try {
      const current = await readFile(target, 'utf8');
      if (current === expected) operations.push({ path, action: 'unchanged' });
      else conflicts.push(`${path} exists with different content; refusing to overwrite it`);
    } catch {
      conflicts.push(`${path} exists but is not a readable file; refusing to overwrite it`);
    }
  }
  if (!(await exists(upgradeStatePath))) {
    operations.push({ path: upgradeStateRelative, action: 'create', content: `${JSON.stringify(upgradeState(manifest), null, 2)}\n` });
  }
  const markdown = await planMarkdown(root, cliPackage.dependencies?.['markdownlint-cli2'] ?? cliPackage.devDependencies?.['markdownlint-cli2']);
  conflicts.push(...markdown.conflicts);
  return { operations, conflicts, markdown, productDefinition: await inspectProductContract(root, installedPackageVersion('@prodshape/cli', 'package.json')) };
}

function printProductContract(contract) {
  console.log(`  PDaC ${contract.serializationVersion ?? 'missing'}: ${contract.status}; required ${contract.requiredSerializationVersion}; ProductShape provider ${contract.providerVersion ?? 'unavailable'}`);
  for (const diagnostic of contract.diagnostics) console.log(`  product diagnostic: ${diagnostic}`);
  if (contract.nextAction) console.log(`  next: ${contract.nextAction}`);
}

function printReconciliationPlan(plan) {
  console.log('Lighthouse reconciliation plan:');
  printProductContract(plan.productDefinition);
  printMarkdownPlan(plan.markdown);
  for (const operation of plan.operations) console.log(`  ${operation.action} ${operation.path}`);
  for (const conflict of plan.conflicts) console.error(`  conflict ${conflict}`);
}

async function initialize(args) {
  const planFile = valueFromArgs(args, '--plan-file');
  if (planFile) return initializeFromPlan(args, planFile);
  const format = formatFromArgs(args);
  if (format === 'json' && (!args.includes('--dry-run') || args.includes('--apply'))) {
    throw new Error('--format json is available only for initialization previews; use --dry-run --format json to preview, or omit --format json and --dry-run to apply in text mode.');
  }
  let manifest = await readManifest();
  const manifestMissing = !manifest;
  const selectedProfiles = profileArguments(args);
  if (!manifest) manifest = defaultManifest(productNameFromArgs(args), selectedProfiles);
  else if (selectedProfiles.some((profile) => !(manifest.profiles ?? []).includes(profile))) {
    const missing = selectedProfiles.filter((profile) => !(manifest.profiles ?? []).includes(profile));
    throw new Error(`The existing lighthouse.json does not select ${missing.join(', ')}; edit its profiles and rerun lighthouse init.`);
  }
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const plan = await planInitialization(manifest, manifestMissing);
  const repository = normalizeRepository(manifest.repository);
  const adoptionGaps = [];
  if (plan.productDefinition.status !== 'passed') adoptionGaps.push({ authority: 'ProductShape', ...plan.productDefinition });
  if (repository.publicSite.enabled) {
    for (const [integration, authority] of [['productShape', 'ProductShape'], ['arcShape', 'ArcShape']]) {
      if (manifest.integrations[integration] === null && !adoptionGaps.some(item => item.authority === authority)) adoptionGaps.push({ authority, nextAction: 'review lighthouse authorities --dry-run, then run lighthouse authorities --apply' });
    }
  }
  if (format === 'json') {
    console.log(JSON.stringify({
      schemaVersion: 1,
      status: plan.conflicts.length ? 'blocked' : 'ready',
      manifest,
      repository,
      operations: plan.operations.map(({ path, action }) => ({ path, action })),
      conflicts: plan.conflicts,
      adoptionGaps,
      markdown: plan.markdown,
    }, null, 2));
  } else {
    console.log('Lighthouse initialization plan:');
    printProductContract(plan.productDefinition);
    printMarkdownPlan(plan.markdown);
    for (const operation of plan.operations) console.log(`  ${operation.action} ${operation.path}`);
    for (const conflict of plan.conflicts) console.error(`  conflict ${conflict}`);
    for (const gap of adoptionGaps) console.log(`  adoption gap ${gap.authority}: ${gap.nextAction}`);
  }
  if (args.includes('--dry-run')) {
    if (plan.conflicts.length) process.exitCode = 1;
    return;
  }
  if (plan.conflicts.length) throw new Error('Initialization stopped; resolve the reported conflicts and run lighthouse init again.');
  await applyMarkdown(root, plan.markdown);
  if (manifestMissing) await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  for (const operation of plan.operations.filter((item) => item.path.endsWith('/'))) {
    await mkdir(resolve(root, operation.path), { recursive: true });
  }
  const files = managedFiles(manifest);
  for (const [file, content] of Object.entries(files)) {
    await writeFile(resolve(root, file), content, { flag: 'wx', mode: file.startsWith('.husky/') ? 0o755 : 0o644 });
    if (file.startsWith('.husky/')) await chmod(resolve(root, file), 0o755);
  }
  for (const operation of plan.operations.filter(item => item.content === '')) await writeFile(resolve(root, operation.path), '', { flag: 'wx' });
  await writeUpgradeState(manifest, null, files);
  await activateInstalledHooks();
  console.log(`Initialized ${manifest.product}. Review lighthouse.json and the managed guardrails, then run lighthouse verify.`);
}

async function reconcile(args) {
  const manifest = await readManifest();
  if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const scope = valueFromArgs(args, '--scope');
  if (scope && scope !== 'markdown') throw Error('Reconciliation supports --scope markdown only.');
  const markdown = scope ? await planMarkdown(root, cliPackage.dependencies?.['markdownlint-cli2'] ?? cliPackage.devDependencies?.['markdownlint-cli2']) : null;
  const plan = scope ? { operations: [], conflicts: markdown.conflicts, markdown, productDefinition: await inspectProductContract(root, installedPackageVersion('@prodshape/cli', 'package.json')) } : await planReconciliation(manifest);
  if (formatFromArgs(args) === 'json' && args.includes('--apply')) throw new Error('--format json is available for reconciliation dry runs; omit it when applying.');
  if (formatFromArgs(args) === 'json') console.log(JSON.stringify({ ...plan, status: plan.conflicts.length ? 'blocked' : plan.productDefinition.status === 'passed' ? 'ready' : 'pending-adoption' }, null, 2));
  else printReconciliationPlan(plan);
  const apply = args.includes('--apply');
  const dryRun = args.includes('--dry-run') || !apply;
  if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('--apply and --dry-run cannot be used together.');
  if (plan.conflicts.length) {
    if (dryRun) process.exitCode = 1;
    else throw new Error('Reconciliation stopped; resolve the reported conflicts and run lighthouse reconcile again.');
    return;
  }
  if (dryRun) {
    if (formatFromArgs(args) !== 'json') console.log('Dry run: nothing was changed. Re-run with --apply to create missing managed paths.');
    return;
  }
  for (const operation of plan.operations.filter((item) => item.action === 'create')) {
    await mkdir(dirname(resolve(root, operation.path)), { recursive: true });
    try {
      await writeFile(resolve(root, operation.path), operation.content, { flag: 'wx', mode: operation.path.startsWith('.husky/') ? 0o755 : 0o644 });
      if (operation.path.startsWith('.husky/')) await chmod(resolve(root, operation.path), 0o755);
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error(`Reconciliation stopped; ${operation.path} appeared during the plan.`);
      throw error;
    }
  }
  await applyMarkdown(root, plan.markdown);
  console.log('Reconciled missing Lighthouse-managed paths. Run lighthouse verify to check the complete projection.');
}

async function writeTextAtomically(path, content) {
  const temporary = `${path}.tmp-${process.pid}`;
  await writeFile(temporary, content, { flag: 'wx' });
  await rename(temporary, path);
}

async function applyUpgrade(manifest, plan) {
  if (plan.problems.length) throw new Error(`Upgrade stopped; ${plan.problems.join(' ')}`);
  const blocked = plan.changes.filter(change => ['conflicting', 'breaking'].includes(change.classification));
  if (blocked.length) throw new Error(`Upgrade stopped; resolve ownership conflicts for: ${blocked.map(change => change.path).join(', ')}.`);
  const targetManifest = plan.updatedManifest ?? manifest;
  const files = managedFiles(targetManifest);
  const previous = await readUpgradeState();
  const snapshots = new Map();
  const updates = plan.changes.filter(change => ['add', 'update', 'record', 'remove'].includes(change.action));
  for (const change of updates) {
    const unsafe = projectionPathProblem(root, change.path);
    if (unsafe) throw new Error(`Upgrade stopped: ${change.path}: ${unsafe}`);
    const path = resolve(root, change.path);
    const content = await exists(path) ? await readFile(path) : null;
    if ('observedHash' in change && (content === null ? null : contentHash(content)) !== change.observedHash) throw new Error(`Upgrade stopped; ${change.path} changed after planning.`);
    snapshots.set(change.path, { content, mode: content === null ? (change.path.startsWith('.husky/') ? 0o755 : 0o644) : (await lstat(path)).mode & 0o777 });
  }
  const stateSnapshot = await readFile(upgradeStatePath, 'utf8');
  const stateMode = (await lstat(upgradeStatePath)).mode & 0o777;
  const createdDirectories = new Set();
  try {
    for (const change of updates) {
      const target = resolve(root, change.path);
      if (change.action === 'remove') { await rm(target, { force: true }); continue; }
      if (change.action === 'record') continue;
      for (let folder = dirname(target); folder !== root && !(await exists(folder)); folder = dirname(folder)) createdDirectories.add(folder);
      await mkdir(dirname(target), { recursive: true });
      const content = change.path === 'lighthouse.json' ? `${JSON.stringify(targetManifest, null, 2)}\n` : files[change.path];
      await writeTextAtomically(target, content);
      await chmod(target, snapshots.get(change.path).mode);
    }
    for (const change of updates) {
      const path = resolve(root, change.path);
      if (change.action === 'remove') { if (await exists(path)) throw new Error(`Retired resource still exists: ${change.path}`); }
      else {
        const expected = change.path === 'lighthouse.json' ? `${JSON.stringify(targetManifest, null, 2)}\n` : files[change.path];
        if (contentHash(await readFile(path)) !== contentHash(expected)) throw new Error(`Post-upgrade verification failed: ${change.path}`);
      }
    }
    const next = upgradeState(targetManifest, files, { ...previous, lastAppliedMigration: `upgrade-${cliPackage.version}` });
    for (const path of Object.keys(next.files)) {
      const selected = plan.changes.find(change => change.path === path);
      if (!selected || selected.action === 'preserve' || selected.action === 'review') {
        if (previous.files?.[path]) next.files[path] = previous.files[path];
        else delete next.files[path];
      }
    }
    await writeTextAtomically(upgradeStatePath, `${JSON.stringify(next, null, 2)}\n`);
    await chmod(upgradeStatePath, stateMode);
  } catch (error) {
    for (const [path, snapshot] of [...snapshots].reverse()) {
      const target = resolve(root, path);
      await rm(`${target}.tmp-${process.pid}`, { force: true });
      if (snapshot.content === null) await rm(target, { force: true });
      else { await writeTextAtomically(target, snapshot.content); await chmod(target, snapshot.mode); }
    }
    await rm(`${upgradeStatePath}.tmp-${process.pid}`, { force: true });
    await writeTextAtomically(upgradeStatePath, stateSnapshot);
    await chmod(upgradeStatePath, stateMode);
    for (const folder of [...createdDirectories].sort((a, b) => b.length - a.length)) {
      try { await rmdir(folder); } catch (cleanupError) { if (!['ENOENT', 'ENOTEMPTY'].includes(cleanupError.code)) throw cleanupError; }
    }
    throw new Error(`Upgrade rolled back: ${error.message}`);
  }
  const preserved = plan.changes.filter(change => change.classification === 'customized').map(change => change.path);
  console.log(`Applied Lighthouse upgrade ${cliPackage.version}. Run lighthouse verify to check the result.`);
  if (preserved.length) console.log(`Preserved customized paths for review: ${preserved.join(', ')}`);
}

async function upgrade(args) {
  const manifest = await readManifest();
  if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const plan = await planUpgrade(manifest, scopesFromArgs(args, manifest));
  const format = formatFromArgs(args);
  const apply = args.includes('--apply');
  const dryRun = args.includes('--dry-run') || !apply;
  if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('--apply and --dry-run cannot be used together.');
  if (format === 'json' && apply) throw new Error('--format json is available for dry-run upgrade plans; use text when applying.');
  if (format === 'json') console.log(JSON.stringify(plan, null, 2));
  else printUpgradePlan(plan);
  if (dryRun) {
    if (format !== 'json') console.log('Dry run: nothing was changed. Re-run with --apply after reviewing the plan.');
    if (plan.problems.length) process.exitCode = 1;
    return;
  }
  await applyUpgrade(manifest, plan);
}

const authorityCommands = [
  {
    label: 'ProductShape',
    packageName: '@prodshape/cli',
    command: 'prodshape',
    initArgs: ['--serialization-version', productSerialization, 'init', '--full', '--sdd', 'none', '--gitignore'],
    repair: 'prodshape --serialization-version v1alpha2 init --full --sdd none --gitignore',
  },
  {
    label: 'ArcShape',
    packageName: '@arcshape/cli',
    command: 'arcshape',
    initArgs: ['init', '--no-agents'],
    applyArgs: ['init', '--no-agents', '--yes'],
    repair: 'arcshape init --no-agents --yes',
  },
];

const authorityAdoptionCommands = [
  {
    id: 'productShape',
    label: 'ProductShape',
    packageName: '@prodshape/cli',
    command: 'prodshape',
    path: 'docs/product/model',
    validateArgs: ['--serialization-version', productSerialization, 'validate', '--format', 'json'],
  },
  {
    id: 'arcShape',
    label: 'ArcShape',
    packageName: '@arcshape/cli',
    command: 'arcshape',
    path: 'docs/architecture',
    validateArgs: ['validate', '--docs', 'docs/architecture', '--links', '--citations', '--format', 'json'],
  },
];

function providerExecutable(authority) {
  const packageJson = packageRequire.resolve(`${authority.packageName}/package.json`);
  const metadata = JSON.parse(readFileSync(packageJson, 'utf8'));
  const binary = typeof metadata.bin === 'string' ? metadata.bin : metadata.bin?.[authority.command];
  if (!binary) throw new Error(`${authority.packageName} does not declare a ${authority.command} executable`);
  return resolve(dirname(packageJson), binary);
}

function providerHasConflict(output) {
  return output.split('\n').some((line) => /^\s*conflict\b/i.test(line))
    || /Conflicts\s*\(\s*[1-9]\d*\s*\)/i.test(output);
}

function runAuthorityCommand(authority, dryRun, quiet = false) {
  const initArgs = dryRun ? authority.initArgs : (authority.applyArgs ?? authority.initArgs);
  let executable;
  try { executable = providerExecutable(authority); } catch (error) {
    if (!quiet) throw error;
    return { ok: false, output: error.message, status: null };
  }
  const args = [executable, ...initArgs];
  if (dryRun) args.push('--dry-run');
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (!quiet) {
    console.log(`\n${authority.label} ${dryRun ? 'preflight' : 'apply'}:`);
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  return {
    ok: result.status === 0 && !providerHasConflict(output),
    output,
    status: result.status,
  };
}

function parseProviderReport(output) {
  const text = output.trim();
  try { return JSON.parse(text); } catch { /* The provider may prefix JSON with a diagnostic line. */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

function authorityStatus(present, validation, recordedVersion, providerVersion) {
  if (!present) return 'absent';
  if (validation.status === 'unavailable') return 'unavailable';
  if (!validation.valid) return 'invalid';
  if (recordedVersion && recordedVersion !== providerVersion) return 'drifted';
  return recordedVersion ? 'adopted' : 'ready';
}

async function runAuthorityValidation(authority, manifest) {
  const providerVersion = installedPackageVersion(authority.packageName, 'package.json');
  const productDefinition = authority.id === 'productShape' ? await inspectProductContract(root, providerVersion) : null;
  if (productDefinition && productDefinition.status !== 'passed') return {
    id: authority.id, label: authority.label, provider: authority.packageName, version: providerVersion,
    path: '.product/config.yaml', command: `${authority.command} ${authority.validateArgs.join(' ')}`,
    recordedVersion: manifest.integrations[authority.id], status: productDefinition.status === 'unavailable' ? 'unavailable' : productDefinition.status === 'unconfigured' ? 'absent' : 'invalid', valid: false,
    diagnostics: productDefinition.diagnostics, nextAction: productDefinition.nextAction, productDefinition,
  };
  const authorityPath = productDefinition?.modelPath ?? authority.path;
  const present = await isDirectory(resolve(root, authorityPath));
  const command = `${authority.command} ${authority.validateArgs.join(' ')}`;
  if (!present) {
    return {
      id: authority.id,
      label: authority.label,
      provider: authority.packageName,
      version: providerVersion,
      path: authorityPath,
      command,
      recordedVersion: manifest.integrations[authority.id],
      status: 'absent',
      valid: false,
      diagnostics: [`${authorityPath} is missing`],
      nextAction: `Create the ${authority.label} authority through its supported initializer, then rerun lighthouse authorities --adopt-existing.`,
    };
  }
  if (!providerVersion) {
    return {
      id: authority.id,
      label: authority.label,
      provider: authority.packageName,
      version: null,
      path: authorityPath,
      command,
      recordedVersion: manifest.integrations[authority.id],
      status: 'unavailable',
      valid: false,
      diagnostics: [`${authority.packageName} is not installed`],
      nextAction: `Install ${authority.packageName}, then rerun lighthouse authorities --adopt-existing.`,
    };
  }
  let result;
  try {
    result = spawnSync(process.execPath, [providerExecutable(authority), ...authority.validateArgs], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (error) {
    return {
      id: authority.id,
      label: authority.label,
      provider: authority.packageName,
      version: providerVersion,
      path: authorityPath,
      command,
      recordedVersion: manifest.integrations[authority.id],
      status: 'unavailable',
      valid: false,
      diagnostics: [error.message],
      nextAction: `Run ${command} directly, repair the provider and rerun lighthouse authorities --adopt-existing.`,
    };
  }
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const report = parseProviderReport(output);
  const valid = result.status === 0 && report?.valid !== false;
  const status = authorityStatus(present, { status: result.status === null ? 'unavailable' : 'completed', valid }, manifest.integrations[authority.id], providerVersion);
  return {
    id: authority.id,
    label: authority.label,
    provider: authority.packageName,
    version: providerVersion,
    path: authorityPath,
    command,
    recordedVersion: manifest.integrations[authority.id],
    status,
    valid,
    ...(productDefinition ? { productDefinition } : {}),
    diagnostics: report?.diagnostics ?? (valid ? [] : [output.trim().split('\n').filter(Boolean).slice(-3).join(' ') || `${authority.label} validation failed`]),
    nextAction: status === 'invalid' ? `Run ${command} directly, repair the reported authority and rerun lighthouse authorities --adopt-existing.` : null,
  };
}

async function authorityAdoptionPlan(manifest) {
  const authorities = await Promise.all(authorityAdoptionCommands.map((authority) => runAuthorityValidation(authority, manifest)));
  const blocking = authorities.filter((authority) => ['absent', 'invalid', 'unavailable'].includes(authority.status));
  const changed = authorities.some((authority) => ['ready', 'drifted'].includes(authority.status));
  const status = blocking.length ? 'blocked' : changed ? 'ready' : 'adopted';
  return {
    schemaVersion: 1,
    command: 'lighthouse authorities --adopt-existing',
    status,
    remoteWrites: 'none',
    providerWrites: 'none',
    authorities,
    operations: changed ? [
      { action: 'record', path: 'lighthouse.json', values: Object.fromEntries(authorities.map((authority) => [authority.id, authority.version])) },
      { action: 'regenerate', path: 'LIGHTHOUSE.md' },
    ] : [],
    apply: 'lighthouse authorities --adopt-existing --apply',
  };
}

function printAuthorityAdoptionPlan(plan) {
  console.log(`Lighthouse existing-authority adoption plan: ${plan.status}`);
  console.log('  ProductShape and ArcShape provider files remain untouched.');
  console.log('  Remote writes: none.');
  for (const authority of plan.authorities) {
    const version = authority.version ?? 'unavailable';
    console.log(`  ${authority.label}: ${authority.status} (${version}) ${authority.path}`);
    if (authority.productDefinition) printProductContract(authority.productDefinition);
    for (const diagnostic of authority.diagnostics) console.error(`    ${diagnostic}`);
    if (authority.nextAction) console.error(`    next: ${authority.nextAction}`);
  }
  for (const operation of plan.operations) console.log(`  ${operation.action} ${operation.path}`);
  console.log('  default is dry-run; apply only after review with --apply');
}

async function writeManifestAtomically(manifest) {
  const temporary = `${manifestPath}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  await rename(temporary, manifestPath);
}

async function ensureProjectionReady(manifest) {
  const target = resolve(root, projection);
  try {
    const current = await readFile(target, 'utf8');
    if (current !== render(manifest)) {
      throw new Error(`${projection} has drifted; regenerate it from lighthouse.json before running lighthouse authorities --apply.`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function writeProjection(manifest) {
  const target = resolve(root, projection);
  await writeTextAtomically(target, render(manifest));
}

async function authorities(args) {
  const manifest = await readManifest();
  if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const apply = args.includes('--apply');
  const dryRun = args.includes('--dry-run') || !apply;
  if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('--apply and --dry-run cannot be used together.');
  const format = formatFromArgs(args);
  if (format === 'json' && apply) throw new Error('--format json is available for authority initialization dry runs; omit it when applying.');
  if (format !== 'json') {
    console.log('Lighthouse authority plan:');
    console.log('  ProductShape: initialize the full ProductShape layout without an SDD integration');
    console.log('  ArcShape: initialize arc42 documentation without installing agent capabilities');
    console.log('  Provider-owned files remain under provider control; Lighthouse records only exact versions.');
  }
  const preflights = authorityCommands.map((authority) => ({ authority, result: runAuthorityCommand(authority, true, format === 'json') }));
  const failed = preflights.filter(({ result }) => !result.ok);
  if (format === 'json') {
    console.log(JSON.stringify({
      schemaVersion: 1,
      command: 'lighthouse authorities',
      dryRun: true,
      status: failed.length ? 'blocked' : 'ready',
      authorities: preflights.map(({ authority, result }) => ({
        label: authority.label,
        provider: authority.packageName,
        version: installedPackageVersion(authority.packageName, 'package.json'),
        command: `${authority.command} ${[...authority.initArgs, '--dry-run'].join(' ')}`,
        repair: authority.repair,
        preflight: result,
      })),
      apply: 'lighthouse authorities --apply',
    }, null, 2));
  }
  if (failed.length) {
    throw new Error(failed.map(({ authority }) => `${authority.label} preflight failed; repair with: ${authority.repair}`).join('\n'));
  }
  if (dryRun) {
    if (format !== 'json') console.log('Dry run: nothing was changed. Re-run with --apply to apply both provider plans.');
    return;
  }
  await ensureProjectionReady(manifest);
  for (const authority of authorityCommands) {
    const result = runAuthorityCommand(authority, false);
    if (!result.ok) throw new Error(`${authority.label} apply failed; repair with: ${authority.repair}`);
  }
  const applied = await authorityAdoptionPlan(manifest);
  if (applied.status === 'blocked') throw new Error(`Initialized authorities do not satisfy adoption: ${applied.authorities.filter(item => !item.valid).flatMap(item => item.diagnostics).join('; ')}`);
  const adoptedVersions = Object.fromEntries(applied.authorities.map(item => [item.id, item.version]));
  const updated = {
    ...manifest,
    integrations: { ...manifest.integrations, ...adoptedVersions },
  };
  await writeManifestAtomically(updated);
  await writeProjection(updated);
  console.log(`Recorded ProductShape ${adoptedVersions.productShape} and ArcShape ${adoptedVersions.arcShape} in lighthouse.json.`);
}

async function adoptExistingAuthorities(args) {
  const manifest = await readManifest();
  if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
  const problems = validate(manifest);
  if (problems.length) throw new Error(problems.map((problem) => `Invalid lighthouse.json: ${problem}`).join('\n'));
  const apply = args.includes('--apply');
  const dryRun = args.includes('--dry-run') || !apply;
  const format = formatFromArgs(args);
  if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('--apply and --dry-run cannot be used together.');
  if (format === 'json' && apply) throw new Error('--format json is available for existing-authority adoption dry runs; omit it when applying.');
  const plan = await authorityAdoptionPlan(manifest);
  if (format === 'json') console.log(JSON.stringify(plan, null, 2));
  else printAuthorityAdoptionPlan(plan);
  if (dryRun) {
    if (plan.status === 'blocked') process.exitCode = 1;
    return;
  }
  if (plan.status === 'blocked') throw new Error('Existing-authority adoption stopped; resolve the reported provider conditions and rerun the plan.');
  await ensureProjectionReady(manifest);
  const updated = {
    ...manifest,
    integrations: Object.fromEntries(plan.authorities.map((authority) => [authority.id, authority.version])),
  };
  if (JSON.stringify(updated) !== JSON.stringify(manifest)) await writeManifestAtomically(updated);
  if (!await exists(resolve(root, projection))) await writeProjection(updated);
  else if (await readFile(resolve(root, projection), 'utf8') !== render(updated)) await writeProjection(updated);
  const verified = await authorityAdoptionPlan(updated);
  if (verified.status !== 'adopted') throw new Error('Existing-authority adoption was written but did not verify; rerun lighthouse authorities --adopt-existing and inspect the provider report.');
  console.log('Recorded and verified the existing ProductShape and ArcShape authorities. Provider-owned files were not changed.');
}

function gitBranch() {
  try {
    return execFileSync('git', ['branch', '--show-current'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  }
  catch { return ''; }
}

function validateGitConventions(repository) {
  const problems = [];
  const branch = gitBranch();
  if (branch && !['main', 'master'].includes(branch) && !new RegExp(repository.conventions.branchPattern, 'u').test(branch)) {
    problems.push(`branch ${branch} does not match ${repository.conventions.branchPattern}`);
  }
  const message = process.env.LIGHTHOUSE_COMMIT_MESSAGE;
  if (message && repository.conventions.commits === 'conventional'
      && !/^(?:feat|fix|docs|refactor|test|chore|build|ci|perf|revert)(?:\([^)]+\))?!?: .+/u.test(message.trim())) {
    problems.push('commit message does not follow Conventional Commits');
  }
  return problems;
}

async function verify(manifest, format = 'text') {
  const manifestProblems = validate(manifest);
  const validManifest = manifestProblems.length === 0;
  const repository = normalizeRepository(manifest?.repository);
  const managed = validManifest ? managedFiles(manifest) : {};
  const report = await evaluateGuardrails({
    catalog: readGuardrailCatalog(),
    manifest,
    manifestProblems,
    repository,
    managedFiles: managed,
    resolve: (path) => resolve(root, path),
    exists,
    isDirectory,
    readFile,
    validateGitConventions,
    branch: gitBranch(),
    uiTokens: manifest?.profiles?.includes('visual-theme') ? packageAsset('@juangcarmona/lighthouse-ui', 'tokens.css') : null,
    uiAuthority: manifest?.semanticTokens?.enabled === true ? installedUiAuthority() : null,
  });
  const profileComposition = composeProfiles(readProfileCatalog(), manifest);
  report.profiles = profileComposition;
  const profileResult = profileCompositionResult(profileComposition);
  report.results.push(profileResult);
  report.summary[profileResult.status] = (report.summary[profileResult.status] ?? 0) + 1;
  if (validManifest) {
    const recordedAuthorities = [manifest.integrations.productShape, manifest.integrations.arcShape];
    const anyRecorded = recordedAuthorities.some((version) => version !== null);
    const authorityPlan = anyRecorded ? await authorityAdoptionPlan(manifest) : null;
    const productAuthority = authorityPlan?.authorities.find(item => item.id === 'productShape') ?? await runAuthorityValidation(authorityAdoptionCommands[0], manifest);
    const productStatus = productAuthority.valid ? 'passed' : productAuthority.status === 'unavailable' ? 'unavailable' : 'failed';
    const productProblems = productAuthority.valid ? [] : [...productAuthority.diagnostics, ...(productAuthority.nextAction ? [productAuthority.nextAction] : [])];
    report.results.push({ id: 'foundation.pdac', owner: 'lighthouse', level: 'required', kind: 'hard', verification: 'deterministic', status: productStatus,
      evidence: [{ provider: productAuthority.provider, providerVersion: productAuthority.version, serializationVersion: productAuthority.productDefinition?.serializationVersion ?? null, requiredSerializationVersion: productSerialization, path: productAuthority.path, command: productAuthority.command }],
      problems: productProblems, nextAction: productAuthority.nextAction });
    report.summary[productStatus] = (report.summary[productStatus] ?? 0) + 1;
    if (productStatus !== 'passed') { report.blocking.push('foundation.pdac'); report.problems.push(...productProblems); }
    const authorityStatuses = authorityPlan?.authorities.map((authority) => authority.status) ?? [];
    const authorityStatus = !anyRecorded ? 'unconfigured'
      : authorityStatuses.includes('unavailable') ? 'unavailable'
        : authorityStatuses.some((status) => ['absent', 'invalid'].includes(status)) ? 'failed'
          : authorityStatuses.includes('drifted') ? 'drift'
            : 'passed';
    const authorityProblems = !anyRecorded
      ? ['ProductShape and ArcShape are not recorded; run lighthouse authorities --adopt-existing after reviewing its dry-run plan.']
      : authorityPlan.authorities.filter((authority) => authority.status !== 'adopted').flatMap((authority) => [
        `${authority.label} is ${authority.status}${authority.diagnostics.length ? `: ${authority.diagnostics.join('; ')}` : ''}`,
        ...(authority.nextAction ? [authority.nextAction] : []),
      ]);
    const authorityResult = {
      id: 'foundation.authorities',
      owner: 'lighthouse',
      level: anyRecorded ? 'required' : 'recommended',
      kind: 'hard',
      verification: 'deterministic',
      status: authorityStatus,
      evidence: authorityPlan?.authorities.map((authority) => ({ id: authority.id, path: authority.path, version: authority.version, recordedVersion: authority.recordedVersion, command: authority.command })) ?? [],
      problems: authorityProblems,
      nextAction: authorityProblems.length ? 'lighthouse authorities --adopt-existing' : null,
    };
    report.results.push(authorityResult);
    report.summary[authorityStatus] = (report.summary[authorityStatus] ?? 0) + 1;
    if (authorityResult.level === 'required' && !['passed', 'not-applicable'].includes(authorityStatus)) {
      report.blocking.push(authorityResult.id);
      report.problems.push(...authorityProblems);
    }
  }
  const adoption = Object.values(capabilityAdoption(await readUpgradeState()));
  for (const item of adoption) {
    if (item.status !== 'adopted' || !item.recordPath || await exists(resolve(root, item.recordPath))) continue;
    item.status = 'failed';
    item.nextAction = `lighthouse capabilities plan --id ${item.id} --provider ${item.provider} --repo <owner/repo> --plan-file ${item.id === 'github-profile' ? '<temporary-plan-path>' : `.lighthouse/reconciliation/${item.id}.plan.json`}`;
  }
  if (adoption.length) {
    const pending = adoption.filter((item) => !['adopted', 'declined', 'available'].includes(item.status));
    const available = adoption.some((item) => item.status === 'available');
    const declined = adoption.some((item) => item.status === 'declined');
    report.results.push({
      id: 'foundation.capability-adoption',
      owner: '@juangcarmona/lighthouse-sdlc',
      level: 'recommended',
      kind: 'hard',
      verification: 'deterministic',
      status: pending.length ? 'unconfigured' : available || declined ? 'not-applicable' : 'passed',
      adoptionStatus: pending.length ? pending[0].status : declined ? 'declined' : available ? 'available' : 'adopted',
      evidence: adoption.map((item) => ({ capability: item.id, catalogVersion: item.catalogVersion })),
      problems: pending.map((item) => `${item.id} is ${item.status}; run ${item.nextAction}`),
      nextAction: pending[0]?.nextAction ?? null,
    });
    report.summary.unconfigured = (report.summary.unconfigured ?? 0) + (pending.length ? 1 : 0);
  }
  const markdownResult = await verifyMarkdown(root);
  report.results.push(markdownResult);
  report.summary[markdownResult.status] = (report.summary[markdownResult.status] ?? 0) + 1;
  if (markdownResult.status !== 'passed') { report.blocking.push(markdownResult.id); report.problems.push(...markdownResult.problems); }
  const githubProfileResult = await localGithubProfileStatus(root);
  report.results.push(githubProfileResult);
  report.summary[githubProfileResult.status] = (report.summary[githubProfileResult.status] ?? 0) + 1;
  const evidenceResult = await verifyEvidenceIndex();
  report.results.push(evidenceResult);
  report.summary[evidenceResult.status] = (report.summary[evidenceResult.status] ?? 0) + 1;
  if (format === 'json') {
    console.log(JSON.stringify(report, null, 2));
    if (report.problems.length) process.exitCode = 1;
    return;
  }
  if (report.problems.length) throw new Error(report.problems.join('\n'));
  console.log('Lighthouse manifest, repository boundaries and managed projection are valid.');
}

async function verifyEvidenceIndex() {
  const evidencePath = '.lighthouse/evidence/index.json';
  const result = {
    id: 'foundation.evidence',
    owner: '@juangcarmona/lighthouse-sdlc',
    level: 'recommended',
    kind: 'hard',
    verification: 'deterministic',
    status: 'unconfigured',
    evidence: [],
    problems: [],
    nextAction: `lighthouse-sdlc evidence --build --input <records.json> --output ${evidencePath}`,
  };
  if (!(await exists(resolve(root, evidencePath)))) return result;
  if (!sdlcEvidence) {
    result.status = 'unavailable';
    result.problems.push('The installed SDLC package does not expose the evidence contract.');
    result.nextAction = 'Install a Lighthouse SDLC package that exports the evidence contract.';
    return result;
  }
  let index;
  try { index = JSON.parse(await readFile(resolve(root, evidencePath), 'utf8')); }
  catch (error) {
    result.status = 'failed';
    result.problems.push(`Cannot read ${evidencePath}: ${error.message}`);
    result.nextAction = `Repair ${evidencePath} and run lighthouse verify again.`;
    return result;
  }
  const errors = sdlcEvidence.validateEvidenceIndex(index);
  for (const error of errors) result.problems.push(`${error.field ?? 'index'}: ${error.message}`);
  const records = [];
  for (const reference of Array.isArray(index.records) ? index.records : []) {
    if (!reference || typeof reference !== 'object' || typeof reference.path !== 'string') continue;
    const path = resolve(root, '.lighthouse/evidence', reference.path);
    if (!(await exists(path))) {
      result.problems.push(`Missing evidence record ${reference.path}.`);
      continue;
    }
    try {
      const content = await readFile(path, 'utf8');
      const record = JSON.parse(content);
      for (const error of sdlcEvidence.validateEvidenceRecord(record)) result.problems.push(`${reference.path}: ${error.message}`);
      const observedHash = createHash('sha256').update(JSON.stringify(record)).digest('hex');
      if (observedHash !== reference.sha256) result.problems.push(`${reference.path}: SHA-256 does not match the index.`);
      result.evidence.push({ id: reference.id, path: reference.path, status: record.status, sha256: observedHash });
      records.push(record);
    } catch (error) {
      result.problems.push(`${reference.path}: ${error.message}`);
    }
  }
  if (!errors.length && records.length === (index.records ?? []).length) {
    const rebuilt = sdlcEvidence.buildEvidenceIndex(records, {
      indexId: index.indexId,
      runId: index.runId,
      repository: index.repository,
      revision: index.revision,
      subjects: (index.coverage ?? []).map((item) => item.subject),
      recordPaths: Object.fromEntries((index.records ?? []).map((item) => [item.id, item.path])),
    });
    if (rebuilt.errors.length || JSON.stringify(rebuilt.index?.coverage) !== JSON.stringify(index.coverage)) result.problems.push('Evidence coverage does not match the referenced records; rebuild the index.');
  }
  result.status = result.problems.length ? 'failed' : 'passed';
  result.nextAction = result.problems.length ? `Repair ${evidencePath} or its records, then run lighthouse verify again.` : null;
  return result;
}

async function profiles(manifest, format = 'text') {
  const composition = composeProfiles(readProfileCatalog(), manifest);
  if (format === 'json') {
    console.log(JSON.stringify(composition, null, 2));
    if (composition.status === 'failed') process.exitCode = 1;
    return;
  }
  console.log(`Lighthouse profile composition: ${composition.status}`);
  console.log(`  application ${composition.application.shape}${composition.application.stacks.length ? ` (${composition.application.stacks.join(', ')})` : ''}`);
  for (const profile of composition.selected) console.log(`  ${profile.id}: ${profile.status}${profile.nextAction ? `; next: ${profile.nextAction}` : ''}`);
  if (!composition.selected.length) console.log('  no profiles selected');
  if (composition.status === 'failed') process.exitCode = 1;
}

function planHash(plan) {
  const { authorization, ...payload } = plan;
  return contentHash(JSON.stringify(payload));
}

function capabilityPlanText(plan) {
  const lines = [
    `Capability adoption: ${plan.status}`,
    `Capability: ${plan.capability.id}@${plan.capability.version} (${plan.capability.provider})`,
    `Repository: ${plan.repository.repo}`,
    `Remote writes: none`,
    `Authorization: ${plan.authorization.planHash}`,
  ];
  for (const change of plan.reconciliation.changes) lines.push(`  ${change.status} ${change.name}`);
  if (plan.nextAction) lines.push(`Next: ${plan.nextAction}`);
  return `${lines.join('\n')}\n`;
}

async function writeCapabilityPlan(path, plan) {
  const target = resolve(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeTextAtomically(target, `${JSON.stringify(plan, null, 2)}\n`);
}

async function writeCapabilityEvidence(plan, status, extra = {}) {
  const path = resolve(root, '.lighthouse/reconciliation', `${plan.capability.id}.json`);
  await mkdir(dirname(path), { recursive: true });
  const evidence = {
    schemaVersion: 1,
    capability: plan.capability,
    catalogVersion: plan.catalogVersion,
    provider: plan.repository,
    desiredHash: plan.reconciliation.desiredHash,
    observedHash: extra.observedHash ?? plan.reconciliation.observedHash,
    targetHash: extra.targetHash ?? plan.reconciliation.targetHash,
    operations: extra.operations ?? plan.reconciliation.operations,
    operationPolicy: plan.reconciliation.operationPolicy ?? plan.operationPolicy ?? null,
    blockedOperations: extra.blockedOperations ?? plan.reconciliation.blockedOperations ?? [],
    conflicts: extra.conflicts ?? plan.reconciliation.changes.filter((change) => change.status === 'conflict'),
    status,
    verified: status === 'adopted',
  };
  await writeTextAtomically(path, `${JSON.stringify(evidence, null, 2)}\n`);
  return path;
}

async function capabilities(args) {
  const action = args[0];
  const id = args.includes('--id') ? args[args.indexOf('--id') + 1] : args.find((arg) => arg.startsWith('--id='))?.slice(5) ?? 'labels';
  const provider = args.includes('--provider') ? args[args.indexOf('--provider') + 1] : args.find((arg) => arg.startsWith('--provider='))?.slice(11) ?? 'github';
  const repo = args.includes('--repo') ? args[args.indexOf('--repo') + 1] : args.find((arg) => arg.startsWith('--repo='))?.slice(7);
  const inputPath = args.includes('--input') ? args[args.indexOf('--input') + 1] : args.find((arg) => arg.startsWith('--input='))?.slice(8);
  const format = formatFromArgs(args);
  const planFile = args.includes('--plan-file') ? args[args.indexOf('--plan-file') + 1] : args.find((arg) => arg.startsWith('--plan-file='))?.slice(12);
  const isGithubPlan = action === 'apply' && planFile && JSON.parse(await readFile(resolve(root, planFile), 'utf8')).kind === 'github-profile';
  if ((id === 'github-profile' && ['plan', 'apply', 'verify'].includes(action)) || isGithubPlan) {
    if (provider !== 'github') throw new Error('The GitHub profile requires provider github.');
    return githubProfileCommand(args, { root, catalog: sdlcCapabilityCatalog() });
  }
  if (['select', 'decline'].includes(action)) {
    const catalog = sdlcCapabilityCatalog();
    if (!catalog) throw new Error('The installed SDLC package does not publish the capability adoption contract; upgrade it before selecting capabilities.');
    const capability = catalog.capabilities.find((item) => item.id === id && item.provider === provider);
    if (!capability) throw new Error(`Capability ${id} for provider ${provider} is not declared by the installed SDLC package.`);
    const state = await readUpgradeState();
    if (!state) throw new Error('Cannot select a capability before Lighthouse ownership evidence exists; run lighthouse init or reconcile --apply.');
    state.adoption = state.adoption ?? {};
    const status = action === 'decline' ? 'declined' : 'pending-adoption';
    state.adoption[id] = {
      id,
      status,
      selection: capability.selection,
      provider: capability.provider,
      version: capability.version,
      catalogVersion: catalog.package.version,
      nextAction: status === 'declined' ? null : `lighthouse capabilities plan --id ${id} --provider ${provider} --repo <owner/repo> --plan-file ${id === 'github-profile' ? '<temporary-plan-path>' : `.lighthouse/reconciliation/${id}.plan.json`}`,
    };
    await writeTextAtomically(upgradeStatePath, `${JSON.stringify(state, null, 2)}\n`);
    const result = { schemaVersion: 1, capability: id, provider, status, applied: true };
    if (format === 'json') console.log(JSON.stringify(result, null, 2)); else console.log(`Capability ${id}: ${status}.`);
    return;
  }
  if (action === 'plan') {
    if (!repo || !planFile) throw new Error('Usage: lighthouse capabilities plan --id <capability> --provider github --repo <owner/repo> --plan-file <path> [--input <capabilities.json>] [--format <text|json>]');
    const catalog = sdlcCapabilityCatalog();
    if (!catalog || !sdlcCapabilities || !sdlcReconcile || !sdlcGithub) throw new Error('The installed SDLC package does not publish the capability adoption contract; upgrade it before planning adoption.');
    const capability = catalog.capabilities.find((item) => item.id === id && item.provider === provider);
    if (!capability) throw new Error(`Capability ${id} for provider ${provider} is not declared by the installed SDLC package.`);
    const declaration = inputPath ? JSON.parse(await readFile(resolve(root, inputPath), 'utf8')) : sdlcCapabilities.declarationFromCatalog(catalog, id);
    const labels = await sdlcGithub.readGithubLabels(repo);
    const reconciliation = sdlcReconcile.buildLabelReconciliationPlan(declaration, labels, await (async () => {
      const path = resolve(root, '.lighthouse/reconciliation', `${id}.json`);
      try { return JSON.parse(await readFile(path, 'utf8')); } catch { return null; }
    })());
    const plan = {
      schemaVersion: 1,
      status: reconciliation.status,
      capability: { id: capability.id, provider: capability.provider, selection: capability.selection, version: capability.version },
      catalogVersion: catalog.package.version,
      operationPolicy: capability.operations,
      repository: { provider, repo },
      declaration,
      reconciliation,
      authorization: { required: true, planHash: '' },
      nextAction: reconciliation.canApply ? `lighthouse capabilities apply --plan-file ${planFile} --authorize <plan-hash>` : 'Resolve the reported conflicts before authorizing this plan.',
    };
    plan.authorization.planHash = planHash(plan);
    await writeCapabilityPlan(planFile, plan);
    if (format === 'json') console.log(JSON.stringify(plan, null, 2)); else process.stdout.write(capabilityPlanText(plan));
    if (!reconciliation.valid || !reconciliation.canApply) process.exitCode = 1;
    return;
  }
  if (action === 'apply') {
    const authorization = args.includes('--authorize') ? args[args.indexOf('--authorize') + 1] : args.find((arg) => arg.startsWith('--authorize='))?.slice(12);
    if (!planFile || !authorization) throw new Error('Usage: lighthouse capabilities apply --plan-file <path> --authorize <plan-hash> [--format <text|json>]');
    const plan = JSON.parse(await readFile(resolve(root, planFile), 'utf8'));
    if (authorization !== plan.authorization?.planHash || planHash(plan) !== authorization) throw new Error('Capability plan authorization does not match the plan file; generate a new plan.');
    if (!plan.reconciliation?.canApply) throw new Error('Capability plan is blocked; resolve its conflicts and generate a new plan.');
    if (!sdlcReconcile || !sdlcGithub) throw new Error('The installed SDLC package does not publish the capability adoption contract; upgrade it before applying adoption.');
    const current = await sdlcGithub.readGithubLabels(plan.repository.repo);
    let reconciliation = sdlcReconcile.buildLabelReconciliationPlan(plan.declaration, current, plan.reconciliation.record);
    if (!reconciliation.canApply) throw new Error(`Capability reconciliation is blocked: ${reconciliation.errors.map(error => error.message).join('; ')}`);
    const originalOperations = new Set(plan.reconciliation.operations.map((operation) => operation.name));
    const plannedTarget = new Map((plan.reconciliation.target ?? []).map((label) => [label.name, JSON.stringify(label)]));
    const outsidePlanDrift = current.some((label) => !plannedTarget.has(label.name) || (plannedTarget.has(label.name) && !originalOperations.has(label.name) && JSON.stringify(label) !== plannedTarget.get(label.name)));
    if (reconciliation.observedHash !== plan.reconciliation.observedHash && (outsidePlanDrift || reconciliation.operations.some((operation) => !originalOperations.has(operation.name)))) {
      throw new Error('GitHub labels changed outside this plan; refusing to apply. Generate a new plan.');
    }
    const completed = [];
    try {
      for (const operation of reconciliation.operations) {
        await sdlcGithub.createGithubLabel(plan.repository.repo, operation, { dryRun: false });
        completed.push(operation);
      }
    } catch (error) {
      await writeCapabilityEvidence(plan, 'failed', { operations: completed, observedHash: reconciliation.observedHash });
      throw new Error(`Capability adoption stopped after ${completed.length} operation(s): ${error.message}`);
    }
    const finalLabels = await sdlcGithub.readGithubLabels(plan.repository.repo);
    const final = sdlcReconcile.buildLabelReconciliationPlan(plan.declaration, finalLabels, plan.reconciliation.record);
    if (!final.valid || final.operations.length || final.changes.some((change) => change.status === 'conflict')) {
      await writeCapabilityEvidence(plan, 'blocked', { operations: completed, observedHash: final.observedHash, targetHash: final.targetHash, conflicts: final.changes.filter((change) => change.status === 'conflict') });
      throw new Error('Capability adoption did not reach the declared state; inspect the evidence and generate a new plan.');
    }
    const evidencePath = await writeCapabilityEvidence(plan, 'adopted', { operations: completed, observedHash: final.observedHash, targetHash: final.targetHash });
    const state = await readUpgradeState();
    if (state) {
      state.adoption = state.adoption ?? {};
      state.adoption[id] = { id, status: 'adopted', selection: plan.capability.selection, provider: plan.capability.provider, version: plan.capability.version, catalogVersion: plan.catalogVersion, nextAction: null, recordPath: '.lighthouse/reconciliation/labels.json' };
      await writeTextAtomically(upgradeStatePath, `${JSON.stringify(state, null, 2)}\n`);
    }
    const result = { ...plan, status: 'adopted', evidencePath, reconciliation: final, applied: true };
    if (format === 'json') console.log(JSON.stringify(result, null, 2)); else process.stdout.write(capabilityPlanText(result));
    return;
  }
  throw new Error('Usage: lighthouse capabilities <select|decline|plan|apply|verify> ...');
}

function formatFromArgs(args) {
  const index = args.indexOf('--format');
  if (index !== -1) return args[index + 1];
  return args.find((arg) => arg.startsWith('--format='))?.slice('--format='.length) ?? 'text';
}

const args = process.argv.slice(2);
const command = args[0];
const commandArgs = args.slice(1);
if (command === 'create-dotnet') {
  process.argv.splice(2, 1);
  await import('./create-dotnet.mjs');
  process.exit(0);
}
let invalidArgument = false;
for (let index = 0; index < commandArgs.length; index += 1) {
  const arg = commandArgs[index];
  if (command === 'capabilities' && index === 0 && ['select', 'decline', 'plan', 'apply', 'verify'].includes(arg)) continue;
  if (arg === '--dry-run') continue;
  if (arg === '--apply') { if (!['init', 'authorities', 'reconcile', 'upgrade'].includes(command)) invalidArgument = true; continue; }
  if (arg === '--adopt-existing') { if (command !== 'authorities') invalidArgument = true; continue; }
  if (arg === '--name') { if (!commandArgs[index + 1]) invalidArgument = true; else index += 1; continue; }
  if (arg.startsWith('--name=') && arg.length > '--name='.length) continue;
  if (arg === '--profile') {
    if (command !== 'init' || !commandArgs[index + 1]) invalidArgument = true;
    else index += 1;
    continue;
  }
  if (arg.startsWith('--profile=') && arg.length > '--profile='.length) {
    if (command !== 'init') invalidArgument = true;
    continue;
  }
  if (arg === '--format') {
    if (!['init', 'aliases', 'profiles', 'authorities', 'verify', 'reconcile', 'upgrade', 'capabilities'].includes(command) || !['text', 'json'].includes(commandArgs[index + 1])) invalidArgument = true;
    else index += 1;
    continue;
  }
  if (arg.startsWith('--format=') && ['text', 'json'].includes(arg.slice('--format='.length))) {
    if (!['init', 'aliases', 'profiles', 'authorities', 'verify', 'reconcile', 'upgrade', 'capabilities'].includes(command)) invalidArgument = true;
    continue;
  }
  if (arg === '--scope') {
    if (!['upgrade', 'reconcile'].includes(command) || !commandArgs[index + 1]) invalidArgument = true;
    else index += 1;
    continue;
  }
  if (arg.startsWith('--scope=') && arg.length > '--scope='.length) {
    if (!['upgrade', 'reconcile'].includes(command)) invalidArgument = true;
    continue;
  }
  if (['--id', '--provider', '--repo', '--input', '--plan-file', '--authorize'].includes(arg)) {
    if (!commandArgs[index + 1] || (arg === '--plan-file' && !['init', 'capabilities'].includes(command))) invalidArgument = true;
    else index += 1;
    continue;
  }
  if (['--id=', '--provider=', '--repo=', '--input=', '--plan-file=', '--authorize='].some((prefix) => arg.startsWith(prefix) && arg.length > prefix.length)) {
    if (arg.startsWith('--plan-file=') && !['init', 'capabilities'].includes(command)) invalidArgument = true;
    continue;
  }
  invalidArgument = true;
}
if (!['init', 'aliases', 'profiles', 'authorities', 'reconcile', 'upgrade', 'capabilities', 'verify'].includes(command) || invalidArgument) {
  console.error(usage);
  process.exit(2);
}
try {
  if (['init', 'reconcile', 'upgrade', 'verify'].includes(command) && !sdlcSkills) throw new Error('Pinned skill catalog is unavailable. Reinstall the matching Lighthouse SDLC dependency or restore the complete standalone bundle before continuing.');
  if (command === 'init') await initialize(args.slice(1));
  else if (command === 'aliases') await commandAliases(formatFromArgs(commandArgs));
  else if (command === 'authorities' && commandArgs.includes('--adopt-existing')) await adoptExistingAuthorities(args.slice(1));
  else if (command === 'authorities') await authorities(args.slice(1));
  else if (command === 'reconcile') await reconcile(args.slice(1));
  else if (command === 'upgrade') await upgrade(args.slice(1));
  else if (command === 'capabilities') await capabilities(args.slice(1));
  else if (command === 'profiles') {
    const manifest = await readManifest();
    if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
    await profiles(manifest, formatFromArgs(commandArgs));
  }
  else {
    const manifest = await readManifest();
    if (!manifest) throw new Error('Cannot read lighthouse.json: file does not exist; run lighthouse init --name <product>.');
    await verify(manifest, formatFromArgs(commandArgs));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
