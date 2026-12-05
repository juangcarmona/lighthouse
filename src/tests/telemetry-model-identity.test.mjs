import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { once } from 'node:events';

const harness = process.env.LIGHTHOUSE_TEST_PACKED_SDLC ? pathToFileURL(join(process.env.LIGHTHOUSE_TEST_PACKED_SDLC, 'src/')) : new URL('../packages/sdlc/src/', import.meta.url);
const { openCodeObserver, nativeEventFile, collectNativeFile, usageSummary } = await import(new URL('telemetry-opencode.mjs', harness));
const { createTelemetry, readTelemetry, exportTelemetry } = await import(new URL('telemetry.mjs', harness));
const tokens = { input: 100, output: 5, reasoning: 2, cache: { read: 50, write: 0 } };

test('native model identity supports current and legacy references but never falls back from an invalid current ID', () => {
  const cases = [
    [{ id: 'current-model', providerID: 'test-provider' }, 'current-model'],
    [{ modelID: 'legacy-model', providerID: 'test-provider' }, 'legacy-model'],
    [{ id: 'current-model', modelID: 'legacy-model', providerID: 'test-provider' }, 'current-model'],
    [{ id: null, modelID: 'legacy-model', providerID: 'test-provider' }, 'legacy-model'],
    [{ id: 'vendor/model-2026.11:high@region', providerID: 'test-provider' }, 'vendor/model-2026.11:high@region'],
    [undefined, null], [null, null], [[], null], ['current-model', null],
    [{ providerID: 'test-provider' }, null],
    ...[42, false, {}, [], '', 'invalid model', 'line\nbreak', 'sk-source-body', 'x'.repeat(257)].map(id => [{ id, modelID: 'legacy-model', providerID: 'test-provider' }, null]),
  ];
  for (const terminal of ['session.step.ended', 'session.step.failed']) {
    for (const [model, expected] of cases) {
      const events = [], observer = openCodeObserver((type, attributes) => events.push({ type, attributes }));
      observer({ id: 'start', type: 'session.step.started', created: 1000, data: { assistantMessageID: 'message', model, prompt: 'source-body' } });
      observer({ id: 'end', type: terminal, created: 1500, data: { assistantMessageID: 'message', tokens, error: 'source-body' } });
      assert.equal(events.length, 2);
      for (const event of events) {
        assert.equal(event.attributes.model, expected);
        assert.equal(event.attributes.provider, model?.providerID ?? null);
      }
      assert.equal(events[0].attributes.modelSource, 'runtime-reported');
      assert.equal(events[1].type, terminal);
      assert.equal(events[1].attributes.durationMs, 500);
      assert.deepEqual(Object.fromEntries(Object.entries(events[1].attributes).filter(([key]) => key.endsWith('Tokens'))), { inputTokens: 100, outputTokens: 5, reasoningTokens: 2, cacheReadTokens: 50, cacheWriteTokens: 0 });
      assert.ok(!JSON.stringify(events).includes('source-body'));
    }
  }
});

test('terminal events without a matching start cannot borrow another step or a terminal model claim', () => {
  const events = [], observer = openCodeObserver((type, attributes) => events.push({ type, attributes }));
  observer({ id: 'start', type: 'session.step.started', created: 1000, data: { assistantMessageID: 'other', model: { id: 'other-model', providerID: 'other-provider' } } });
  for (const terminal of ['session.step.ended', 'session.step.failed']) {
    observer({ id: terminal, type: terminal, created: 1500, data: { assistantMessageID: 'missing', model: { id: 'untrusted-terminal-model', providerID: 'untrusted-provider' } } });
    const last = events.at(-1).attributes;
    assert.equal(last.model, null); assert.equal(last.provider, null); assert.equal(last.durationMs, null);
    assert.equal(last.inputTokens, null);
  }
});

test('interleaved runtime model identities survive native persistence and OTLP export without requested-model substitution or payloads', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'lh-model-identity-')), received = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    received.push(JSON.parse(body)); res.end('{}');
  });
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const telemetry = createTelemetry({ directory, env: {}, context: { repository: 'owner/repo', workflowRunId: '123', workflowAttempt: '2', revision: 'a'.repeat(40) } });
    telemetry.emit('execution.admitted', { model: 'requested-only', modelSource: 'requested-configuration' });
    const nativePath = join(directory, 'native.jsonl'), sink = nativeEventFile(nativePath), observer = openCodeObserver(sink.write);
    const event = (id, type, message, data, created) => ({ id, type, created, durable: { seq: created }, data: { sessionID: 'ses_fixture', assistantMessageID: message, prompt: 'source-body', error: { secret: 'source-body' }, ...data } });
    observer(event('start-a', 'session.step.started', 'a', { model: { id: 'current-model', modelID: 'wrong-legacy-model', providerID: 'current-provider' } }, 1000));
    observer(event('start-b', 'session.step.started', 'b', { model: { modelID: 'legacy-model', providerID: 'legacy-provider' } }, 1100));
    const ended = event('end-b', 'session.step.ended', 'b', { tokens }, 1400);
    observer(ended); observer(ended);
    observer(event('fail-a', 'session.step.failed', 'a', { tokens }, 1600));
    sink.close(); collectNativeFile(nativePath, telemetry)(); telemetry.close();
    const events = readTelemetry(directory), native = events.filter(e => /^session\.step\./.test(e.type));
    assert.equal(native.length, 4);
    for (const sample of native) {
      assert.equal(sample.attributes.model, sample.attributes.messageId === 'a' ? 'current-model' : 'legacy-model');
      assert.equal(sample.attributes.provider, sample.attributes.messageId === 'a' ? 'current-provider' : 'legacy-provider');
      assert.equal(sample.correlation.workflowRunId, '123'); assert.equal(sample.correlation.workflowAttempt, '2');
      assert.equal(sample.source.kind, 'opencode');
    }
    assert.equal(native.find(e => e.type === 'session.step.ended').attributes.durationMs, 300);
    assert.equal(native.find(e => e.type === 'session.step.failed').attributes.durationMs, 600);
    assert.equal(usageSummary(events).tokens.inputTokens, 200);
    const endpoint = `http://127.0.0.1:${server.address().port}/v1/logs`;
    assert.equal((await exportTelemetry(directory, { endpoint })).exported, events.length);
    assert.equal((await exportTelemetry(directory, { endpoint })).exported, 0);
    const logs = received.flatMap(b => b.resourceLogs.flatMap(r => r.scopeLogs.flatMap(s => s.logRecords)));
    const exported = logs.filter(log => log.attributes.some(a => a.key === 'event.name' && /^session\.step\./.test(a.value.stringValue)));
    assert.equal(exported.length, 4);
    assert.deepEqual(exported.map(log => JSON.parse(log.body.stringValue)), native);
    for (const forbidden of ['source-body', 'wrong-legacy-model']) {
      assert.ok(!readFileSync(nativePath, 'utf8').includes(forbidden));
      assert.ok(!JSON.stringify(events).includes(forbidden));
      assert.ok(!JSON.stringify(received).includes(forbidden));
    }
    for (const log of exported) assert.ok(!JSON.stringify(log).includes('requested-only'));
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); rmSync(directory, { recursive: true, force: true }); }
});
