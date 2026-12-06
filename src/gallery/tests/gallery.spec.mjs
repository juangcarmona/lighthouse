import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test.use({ launchOptions: process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {} });

for (const appearance of [
  { theme: 'light', system: 'light', name: 'light' },
  { theme: 'dark', system: 'dark', name: 'dark' },
  { theme: 'system', system: 'light', name: 'system-light' },
  { theme: 'system', system: 'dark', name: 'system-dark' },
]) {
  const { theme, system, name } = appearance;
  test(`${name}: accessible semantics, contrast and viewport`, async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ colorScheme: system, reducedMotion: 'reduce' });
    await page.goto('/gallery/');
    await page.getByLabel('Appearance', { exact: true }).selectOption(theme);
    await expect(page.locator('html')).toHaveAttribute('data-lh-theme', theme);
    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(report.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const contrasts = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const context = document.createElement('canvas').getContext('2d');
      const luminance = (token) => {
        probe.style.color = `var(${token})`;
        context.fillStyle = getComputedStyle(probe).color;
        context.fillRect(0, 0, 1, 1);
        const rgb = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255);
        const linear = rgb.map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      };
      const pairs = [
        ['--lh-text', '--lh-canvas'], ['--lh-text-muted', '--lh-canvas'],
        ['--lh-on-action', '--lh-action'], ['--lh-positive', '--lh-positive-surface'],
        ['--lh-caution', '--lh-caution-surface'], ['--lh-negative', '--lh-negative-surface']
      ];
      const result = pairs.map(([a, b]) => { const x = luminance(a), y = luminance(b); return { a, b, ratio: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }; });
      probe.remove();
      return result;
    });
    for (const pair of contrasts) expect(pair.ratio, `${pair.a} / ${pair.b}`).toBeGreaterThanOrEqual(4.5);
    const effective = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const comparisons = [
        ['body', 'backgroundColor', '--lh-canvas'], ['body', 'color', '--lh-text'],
        ['.lh-card', 'backgroundColor', '--lh-surface'],
        ['.lh-input', 'borderTopColor', '--lh-border-strong'],
        ['.lh-button:not([data-variant])', 'backgroundColor', '--lh-action'],
        ['.lh-button:not([data-variant])', 'color', '--lh-on-action'],
        ['.lh-badge[data-tone="positive"]', 'color', '--lh-positive'],
      ].map(([selector, property, role]) => {
        probe.style[property] = `var(${role})`;
        return { selector, property, role, actual: getComputedStyle(document.querySelector(selector))[property], expected: getComputedStyle(probe)[property] };
      });
      const motion = { scroll: getComputedStyle(document.documentElement).scrollBehavior, duration: getComputedStyle(document.querySelector('.lh-button')).transitionDuration };
      probe.remove();
      return { comparisons, motion };
    });
    for (const item of effective.comparisons) expect(item.actual, `${item.selector} ${item.property} uses ${item.role}`).toBe(item.expected);
    expect(effective.motion.scroll).toBe('auto');
    expect(effective.motion.duration.split(',').every(duration => parseFloat(duration) === 0)).toBe(true);
    const opener = page.getByRole('button', { name: 'Open example' });
    await opener.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(opener).toBeFocused();
    const focus = await opener.evaluate(element => {
      const style = getComputedStyle(element), probe = document.createElement('span');
      probe.style.outlineColor = 'var(--lh-focus)'; element.append(probe);
      const result = { visible: element.matches(':focus-visible'), width: style.outlineWidth, style: style.outlineStyle, actual: style.outlineColor, expected: getComputedStyle(probe).outlineColor };
      probe.remove(); return result;
    });
    expect(focus.visible).toBe(true);
    expect(parseFloat(focus.width)).toBeGreaterThanOrEqual(2);
    expect(focus.style).toBe('solid');
    expect(focus.actual).toBe(focus.expected);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `test-results/visual/${info.project.name}-${name}.png`, fullPage: true });
    if (process.env.LIGHTHOUSE_VISUAL_EVIDENCE_DIR) {
      await mkdir(process.env.LIGHTHOUSE_VISUAL_EVIDENCE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.LIGHTHOUSE_VISUAL_EVIDENCE_DIR, `${info.project.name}-${name}.png`), fullPage: false });
      await info.attach('semantic-style-and-contrast', { body: JSON.stringify({ appearance, viewport: page.viewportSize(), effective, contrasts, focus, errors }, null, 2), contentType: 'application/json' });
    }
  });
}

test('native dialog works with keyboard and returns focus', async ({ page }) => {
  await page.goto('/gallery/');
  const opener = page.getByRole('button', { name: 'Open example' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Item name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('composition adds literal text, rejects whitespace and can reset', async ({ page }) => {
  await page.goto('/gallery/');
  await page.locator('#new-item').click();
  await page.getByLabel('Item name').fill('   ');
  await page.getByRole('dialog').getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('Item name').fill('<script>bad()</script>');
  await page.getByRole('dialog').getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(page.locator('#review-items tr')).toHaveCount(4);
  await expect(page.locator('#review-items')).toContainText('<script>bad()</script>');
  await expect(page.locator('#review-items script')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset example' }).click();
  await expect(page.locator('#review-items tr')).toHaveCount(3);
});

test('system appearance follows the browser and explicit choice persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/gallery/');
  const dark = await page.locator('body').evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await page.locator('body').evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(light).not.toBe(dark);
  await page.getByLabel('Appearance', { exact: true }).selectOption('dark');
  await page.reload();
  await expect(page.getByLabel('Appearance', { exact: true })).toHaveValue('dark');
});

test('capture-time gallery evidence rejects a later style mutation (local host-boundary simulation)', async ({}, info) => {
  const { readFile, writeFile } = await import('node:fs/promises');
  const { spawn } = await import('node:child_process');
  const { createServer } = await import('node:net');
  const { once } = await import('node:events');
  const { execFileSync } = await import('node:child_process');
  const { resolve, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { captureBrowser } = await import('../../packages/sdlc/src/visual-render.mjs');
  const { retainVisualEvidence, visualInputIdentity } = await import('../../packages/sdlc/src/visual-evidence.mjs');
  const { publishVisualEvidence } = await import('../../packages/sdlc/src/visual-publication.mjs');
  const { fixture, assessment, candidate } = await import('../../tests/fixtures/visual-evidence.mjs');
  const { chromium } = await import('@playwright/test');
  const cleanup = [], f = await fixture({ after: callback => cleanup.push(callback) });
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  let server;
  try {
    const paths = execFileSync('git', ['ls-files', 'src/gallery', 'src/packages/ui', 'assets', 'package.json', 'package-lock.json'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
    const inputs = new Map(await Promise.all(paths.map(async path => [path, { mode: '100644', content: await readFile(resolve(root, path)) }])));
    const copied = join(f.directory, 'running-product');
    for (const [path, file] of inputs) { await mkdir(dirname(join(copied, path)), { recursive: true }); await writeFile(join(copied, path), file.content); }
    const reserve = createServer(); reserve.listen(0, '127.0.0.1'); await once(reserve, 'listening');
    const port = reserve.address().port; await new Promise(resolve => reserve.close(resolve));
    server = spawn(process.execPath, [join(copied, 'src/gallery/serve.mjs'), '--port', String(port)], { stdio: 'ignore' });
    const baseURL = `http://127.0.0.1:${port}`;
    const theme = info.project.name === 'mobile' ? 'dark' : 'light';
    const required = ['before', 'candidate'].map(kind => ({ id: kind, kind, route: '/gallery/', view: '/gallery/', state: 'review dialog open', appearance: theme, themeSelector: 'html', viewport: info.project.use.viewport, steps: [{ action: 'select', selector: '#theme', value: theme }, { action: 'click', selector: '#new-item' }], assertions: [{ selector: 'html', attribute: 'data-lh-theme', value: theme }, { selector: '#item-dialog[open]' }, { selector: '#item-title' }] }));
    f.request.visualEvidence.requirements.required = required;
    f.envelope.result.output.visualEvidence = assessment(f.request.visualEvidence.requirements);
    f.state.before = inputs; f.state.finalFiles = inputs;
    const captures = [];
    const receipt = await retainVisualEvidence(f.request, f.envelope, f.directory, f.directory, { ...f.options, sourceFiles: inputs, candidateFiles: inputs, capture: async (_files, item, server) => {
      const capture = await captureBrowser(item, baseURL, { executable: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath() });
      captures.push({ id: item.id, appearance: item.appearance, viewport: item.viewport, actualUrl: capture.url, browser: capture.browser, renderingInputs: visualInputIdentity(inputs) });
      await info.attach(`${item.id}-${theme}`, { body: capture.png, contentType: 'image/png' });
      // Only the Docker transport/remote publication are simulated; Chromium and the gallery are real.
      return { ...capture, url: `http://product:${server.port}${item.route}` };
    } });
    const published = await publishVisualEvidence(f.api, f.request, f.envelope, f.directory, { candidateTree: candidate });
    expect(published.commit).toBeTruthy();
    const historical = structuredClone(f.state.entries), writes = f.writes.length;
    const mutated = Buffer.from('body { background: red }');
    await writeFile(join(copied, 'src/gallery/gallery.css'), mutated);
    f.state.finalFiles = new Map(inputs).set('src/gallery/gallery.css', { mode: '100644', content: await readFile(join(copied, 'src/gallery/gallery.css')) });
    await expect(publishVisualEvidence(f.api, f.request, f.envelope, f.directory, { candidateTree: candidate })).rejects.toThrow(/stale/);
    expect(f.writes).toHaveLength(writes); expect(f.state.entries).toEqual(historical);
    await expect(captureBrowser({ ...required[1], assertions: [{ selector: '#missing-required-state' }] }, baseURL, { executable: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath() })).rejects.toThrow(/state/);
    await expect(captureBrowser({ ...required[1], appearance: theme === 'light' ? 'dark' : 'light' }, baseURL, { executable: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath() })).rejects.toThrow(/state or appearance/);
    await writeFile(join(copied, 'src/gallery/gallery.js'), Buffer.concat([inputs.get('src/gallery/gallery.js').content, Buffer.from('\nthrow new Error(\"Adversarial browser failure\");\n')]));
    await expect(captureBrowser(required[1], baseURL, { executable: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath() })).rejects.toThrow(/Browser execution failed/);
    await expect(captureBrowser({ ...required[1], route: '/absent-required-route/' }, baseURL, { executable: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath(), timeout: 500 })).rejects.toThrow(/route is unavailable/);
    await info.attach('capture-time-receipt', { body: JSON.stringify({ qualification: 'Maintainer-local real Chromium/gallery; Docker and remote publication boundary simulation, no native worker attestation', captures, receipt, staleMutationRejected: true, missingStateRejected: true, browserFailureRejected: true, missingRouteRejected: true, themeMismatchRejected: true }, null, 2), contentType: 'application/json' });
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) { server.kill(); await once(server, 'close'); }
    for (const callback of cleanup) await callback();
  }
});
