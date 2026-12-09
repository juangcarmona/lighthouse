import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { parse } from 'yaml';
import { registryWorkflow } from '../packages/sdlc/src/workflow-distribution.mjs';

const templates = new URL('../packages/sdlc/workflows/', import.meta.url);
const installed = new URL('../../.github/workflows/', import.meta.url);
const read = (root, name) => readFile(new URL(name, root), 'utf8');
const yaml = (name, content) => parse(name.endsWith('.md') ? content.split(/^---\s*$/m)[1] : content);
// Only the checked-in conditions under test are executed, with synthetic contexts.
const evaluate = (condition, github, vars, inputs) => Function('github', 'vars', 'inputs', `return (${condition});`)(github, vars, inputs);

test('manual epic recovery requires a fresh explicit owner action and the independent epic opt-in', async () => {
  const source = await read(templates, 'lighthouse-sdlc-epic.yml');
  for (const content of [source, await read(installed, 'lighthouse-sdlc-epic.yml'), registryWorkflow(source, '1.2.3')]) {
    const workflow = parse(content);
    assert.deepEqual(workflow.on.workflow_dispatch.inputs.manual_recovery, {
      description: 'Authorize only this owner action while general automation is disabled', required: false, type: 'boolean', default: false,
    });
    const condition = workflow.jobs.reconcile.if;
    for (const automation of ['true', 'false']) for (const epic of ['true', 'false']) {
      for (const actor of ['owner', 'other']) for (const triggering of ['owner', 'other']) {
        for (const manual of [true, false, undefined]) for (const event of ['workflow_dispatch', 'workflow_run']) {
          const github = { event_name: event, actor, triggering_actor: triggering, repository_owner: 'owner' };
          const vars = { LIGHTHOUSE_AUTOMATION_ENABLED: automation, LIGHTHOUSE_EPIC_ENABLED: epic };
          assert.equal(evaluate(condition, github, vars, { manual_recovery: manual }),
            event === 'workflow_dispatch' && actor === 'owner' && triggering === 'owner' && epic === 'true' && (automation === 'true' || manual === true));
        }
      }
    }
    assert.equal(workflow.concurrency.group, 'lighthouse-issue-${{ inputs.issue }}');
    assert.equal(workflow.concurrency['cancel-in-progress'], false);
    assert.equal(workflow.jobs.reconcile['runs-on'], 'ubuntu-24.04');
    assert.equal(workflow.jobs.reconcile['timeout-minutes'], 20);
  }
  const router = await read(templates, 'lighthouse-sdlc-router.yml');
  assert.doesNotMatch(router, /manual_recovery/);
  assert.match(router, /vars\.LIGHTHOUSE_AUTOMATION_ENABLED == 'true' && vars\.LIGHTHOUSE_EPIC_ENABLED == 'true'/);
});

function uploads(value) {
  if (!value || typeof value !== 'object') return [];
  return [
    ...(value.uses?.startsWith('actions/upload-artifact@') ? [value.with] : []),
    ...Object.values(value).flatMap(uploads),
  ];
}
const diagnostics = name => ['lighthouse-telemetry-', 'lighthouse-host-', 'lighthouse-daily-housekeeping-'].some(prefix => name.startsWith(prefix));
const attachments = name => ['lighthouse-visual-', 'lighthouse-command-evidence-'].some(prefix => name.startsWith(prefix));
const receiptName = name => name?.startsWith('lighthouse-') || name?.startsWith('implementation-evidence-') || name?.startsWith('${{ steps.');

test('source, installed and package projections preserve the full continuation receipt chain for ninety days', async () => {
  const seen = new Set();
  const installedNames = new Set(await readdir(installed));
  for (const name of await readdir(templates)) {
    if (!/\.(md|yml)$/.test(name) || name.includes('.lock.')) continue;
    const source = await read(templates, name);
    for (const content of [source, ...(installedNames.has(name) ? [await read(installed, name)] : []), registryWorkflow(source, '1.2.3')]) {
      for (const artifact of uploads(yaml(name, content))) {
        if (!receiptName(artifact.name)) continue;
        if (diagnostics(artifact.name)) {
          assert.equal(artifact['retention-days'], 14, `${name}: diagnostics keep their shorter lifetime`);
        } else if (!attachments(artifact.name)) {
          assert.equal(artifact['retention-days'], 90, `${name}: ${artifact.name}`);
          seen.add(artifact.name);
        }
      }
    }
  }
  for (const prefix of ['${{ steps.request.outputs.artifact }}', 'implementation-evidence-', 'lighthouse-input-', 'lighthouse-result-', 'lighthouse-implement-input-', 'lighthouse-implement-result-', 'lighthouse-implement-publication-', 'lighthouse-epic-journal-', 'lighthouse-epic-action-', 'lighthouse-epic-refinement-', 'lighthouse-epic-recovery-', 'lighthouse-product-apply-proof-', 'lighthouse-recovery-effects-']) {
    assert.ok([...seen].some(name => name.startsWith(prefix)), `Missing receipt producer coverage: ${prefix}`);
  }
});

test('compiled worker receipts keep the longer default and the explicit gh-aw retention override', async () => {
  let receipts = 0;
  for (const root of [templates, installed]) {
    for (const name of (await readdir(root)).filter(name => name.endsWith('.lock.yml'))) {
      for (const artifact of uploads(parse(await read(root, name)))) {
        if (!receiptName(artifact.name) || diagnostics(artifact.name) || attachments(artifact.name)) continue;
        const retention = artifact['retention-days'];
        if (typeof retention === 'number') assert.equal(retention, 90, `${name}: ${artifact.name}`);
        else {
          assert.match(retention, /^\$\{\{ vars\.GH_AW_DEFAULT_ARTIFACT_RETENTION_DAYS \|\| '90' \}\}$/);
          const expression = retention.slice(3, -2);
          assert.equal(Number(evaluate(expression, {}, {}, {})), 90);
          assert.equal(Number(evaluate(expression, {}, { GH_AW_DEFAULT_ARTIFACT_RETENTION_DAYS: '30' }, {})), 30);
        }
        receipts++;
      }
    }
  }
  assert.ok(receipts > 20);
});
