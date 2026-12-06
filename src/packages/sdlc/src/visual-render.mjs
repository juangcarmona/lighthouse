import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { runOwnedDocker } from './execution-cleanup.mjs';

// Proposed designs receive no repository, engine credentials, network or JavaScript.
export async function renderVisualProposal(item, { config, directory, deadline }) {
  const timeout = Math.min(30000, deadline - Date.now());
  if (timeout <= 0) throw Error('Execution deadline reached before visual rendering');
  const root = await mkdtemp(join(directory, 'visual-proposal-'));
  const name = `${config.resourceOwner.prefix}-visual-${item.id}`;
  try {
    await chmod(root, 0o777);
    const csp = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
    await writeFile(join(root, 'design.html'), `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}"><meta charset="utf-8">${item.html}`, { mode: 0o444 });
    runOwnedDocker(config, ['run', '--rm', '--init', '--name', name, '--network', 'none', '--user', `${config.uid}:${config.uid}`, '--cpus', '2', '--memory', '1g', '--pids-limit', '128', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--read-only', '--tmpfs', '/tmp:rw,size=256m,mode=1777', '--env', 'HOME=/tmp', '--mount', `type=bind,src=${root},dst=/render`, '--entrypoint', '/usr/bin/chromium', config.image, '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-javascript', '--hide-scrollbars', '--no-first-run', '--user-data-dir=/tmp/profile', `--window-size=${item.viewport.width},${item.viewport.height}`, '--screenshot=/render/design.png', 'file:///render/design.html'], { timeout, stdio: 'ignore' });
    return await readFile(join(root, 'design.png'));
  } finally {
    runOwnedDocker(config, ['rm', '-f', name], { timeout: 30000, stdio: 'ignore' });
    await rm(root, { recursive: true, force: true });
  }
}

// The product server never shares a filesystem, credentials or DevTools with the browser.
export async function captureVisualProduct(files, item, server, { config, directory, deadline, run: execute = (args, options) => runOwnedDocker(config, args, options) }) {
  const timeout = Math.min(30000, deadline - Date.now());
  if (timeout <= 0) throw Error('Execution deadline reached before product capture');
  const root = await mkdtemp(join(directory, 'visual-product-'));
  const name = `${config.resourceOwner.prefix}-capture-${item.id}`, network = `${name}-network`, product = `${name}-product`;
  const run = (args, options = {}) => execute(args, { timeout: Math.max(1, Math.min(timeout, deadline - Date.now())), stdio: 'pipe', ...options });
  let networkAttempted = false, productAttempted = false, browserAttempted = false;
  let failure;
  try {
    await chmod(root, 0o755);
    const directories = new Set([root]);
    for (const [path, file] of files) {
      if (!/^[a-zA-Z0-9._/-]+$/.test(path) || path.split('/').some(part => !part || ['.', '..', '.git'].includes(part)) || !['100644', '100755'].includes(file.mode)) throw Error('Unsafe visual product source');
      let parent = root;
      for (const part of path.split('/').slice(0, -1)) {
        parent = join(parent, part);
        if (!directories.has(parent)) { await mkdir(parent); await chmod(parent, 0o755); directories.add(parent); }
      }
      await writeFile(join(root, path), file.content);
      await chmod(join(root, path), file.mode === '100755' ? 0o555 : 0o444);
    }
    const policy = join(root, '..', `${name}.json`);
    await writeFile(policy, JSON.stringify(item), { mode: 0o444 });
    await chmod(policy, 0o444);
    const limits = ['--user', `${config.uid}:${config.uid}`, '--cpus', '2', '--memory', '1g', '--pids-limit', '256', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--read-only', '--tmpfs', '/tmp:rw,exec,size=256m,mode=1777', '--env', 'HOME=/tmp'];
    networkAttempted = true; run(['network', 'create', '--internal', network]);
    productAttempted = true;
    run(['run', '--detach', '--rm', '--init', '--name', product, '--network', network, '--network-alias', 'product', ...limits, '--mount', `type=bind,src=${root},dst=/workspace,readonly`, '--workdir', '/workspace', '--entrypoint', server.command[0], config.image, ...server.command.slice(1)]);
    browserAttempted = true;
    const result = run(['run', '--rm', '--init', '--name', name, '--network', network, ...limits, '--mount', `type=bind,src=${fileURLToPath(new URL('../', import.meta.url))},dst=/harness,readonly`, '--mount', `type=bind,src=${policy},dst=/input.json,readonly`, '--entrypoint', 'node', config.image, '/harness/src/visual-render.mjs', 'capture-browser', '/input.json', `http://product:${server.port}`], { maxBuffer: 4 * 1024 * 1024 });
    const captured = JSON.parse(result.toString('utf8'));
    return { ...captured, png: Buffer.from(captured.png, 'base64') };
  } catch (error) { failure = error; throw error; }
  finally {
    const cleanupFailures = [];
    for (const [attempted, args] of [[browserAttempted, ['rm', '-f', name]], [productAttempted, ['rm', '-f', product]], [networkAttempted, ['network', 'rm', network]]]) {
      if (attempted) try { run(args, { timeout: 30000 }); } catch { cleanupFailures.push(args[0]); }
    }
    if (!cleanupFailures.length) {
      await rm(join(root, '..', `${name}.json`), { force: true });
      await rm(root, { recursive: true, force: true });
    }
    if (cleanupFailures.length) throw Error(`${failure ? failure.message + '; ' : ''}Visual resource cleanup failed; operator must reconcile the retained capture workspace`, { cause: failure });
  }
}

// Uses only Node and the image's Chromium; never imports a candidate browser library.
export async function captureBrowser(item, origin, { executable = '/usr/bin/chromium', timeout = 25000 } = {}) {
  const url = `${origin}${item.route}`, deadline = Date.now() + timeout;
  if (new URL(url).origin !== origin || new URL(url).href !== url) throw Error('Visual route changed its admitted identity');
  for (;;) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(Math.max(1, Math.min(1000, deadline - Date.now()))), redirect: 'error' });
      await response.body?.cancel();
      if (response.ok) break;
    } catch { /* The host-owned server may still be starting. */ }
    if (Date.now() >= deadline) throw Error('Required visual route is unavailable');
    await sleep(100);
  }
  const profile = await mkdtemp(join(tmpdir(), 'lighthouse-visual-browser-'));
  const browser = spawn(executable, ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-pipe'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let id = 0, pendingBytes = '', session, closed = false;
  const pending = new Map(), failures = [];
  const fail = message => { closed = true; for (const waiter of pending.values()) waiter.reject(Error(message)); pending.clear(); };
  browser.on('error', () => fail('Trusted Chromium could not start'));
  browser.on('exit', () => fail('Trusted Chromium exited before capture completed'));
  browser.stdio[3].on('error', () => fail('Trusted Chromium command pipe failed'));
  const send = (method, params = {}, target = session) => new Promise((resolve, reject) => {
    if (closed) return reject(Error('Trusted Chromium is unavailable'));
    const command = ++id;
    pending.set(command, { resolve, reject });
    browser.stdio[3].write(JSON.stringify({ id: command, method, params, ...(target ? { sessionId: target } : {}) }) + '\0');
  });
  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data', chunk => {
    pendingBytes += chunk;
    if (pendingBytes.length > 4 * 1024 * 1024) { fail('Trusted Chromium response exceeds bounds'); return; }
    let end;
    while ((end = pendingBytes.indexOf('\0')) >= 0) {
      let message;
      try { message = JSON.parse(pendingBytes.slice(0, end)); } catch { fail('Invalid trusted Chromium response'); return; }
      pendingBytes = pendingBytes.slice(end + 1);
      if (message.id) {
        const waiter = pending.get(message.id); pending.delete(message.id);
        if (message.error) waiter?.reject(Error('Trusted browser command failed')); else waiter?.resolve(message.result);
      }
      if (message.method === 'Runtime.exceptionThrown' || message.method === 'Network.loadingFailed') failures.push(message.method);
      if (message.method === 'Network.responseReceived' && message.params.response.status >= 400 && message.params.type !== 'Other') failures.push('Required browser resource failed');
      if (message.method === 'Fetch.requestPaused') {
        const request = message.params, allowed = request.request.url.startsWith(origin + '/') || /^(data:|about:blank$)/.test(request.request.url);
        if (!allowed) failures.push('Browser requested an unadmitted origin');
        send(allowed ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: request.requestId, ...(allowed ? {} : { errorReason: 'BlockedByClient' }) }).catch(() => {});
      }
    }
  });
  const timer = setTimeout(() => { fail('Trusted browser capture timed out'); browser.kill('SIGKILL'); }, Math.max(1, deadline - Date.now()));
  try {
    const version = await send('Browser.getVersion', {}, null);
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
    session = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await send(method);
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { ...item.viewport, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: item.appearance.endsWith('dark') ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    const navigation = await send('Page.navigate', { url });
    if (navigation.errorText) throw Error('Required visual route failed in the browser');
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw Error('Required visual state failed');
      return result.result.value;
    };
    // Page.navigate can finish before the new execution context exists.
    while (!await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`)) await sleep(30);
    const apply = async ({ steps, assertions }) => {
      for (const step of steps) {
        const element = document.querySelector(step.selector);
        if (!element || !element.getClientRects().length) throw Error('State step target is absent');
        if (step.action === 'click') element.click();
        else { element.value = step.value; element.dispatchEvent(new Event(step.action === 'select' ? 'change' : 'input', { bubbles: true })); }
      }
      await document.fonts.ready;
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
        resolve(assertions.every(assertion => {
          const element = document.querySelector(assertion.selector);
          return element && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden' && (assertion.attribute === undefined || element.getAttribute(assertion.attribute) === assertion.value) && (assertion.text === undefined || element.textContent.includes(assertion.text));
        }));
      })));
    };
    if (!await evaluate(`(${apply.toString()})(${JSON.stringify({ steps: item.steps, assertions: [...item.assertions, { selector: item.themeSelector, attribute: 'data-lh-theme', value: item.appearance.startsWith('system-') ? 'system' : item.appearance }] })})`)) throw Error('Required visual state or appearance was not reached');
    if (failures.length) throw Error('Browser execution failed: ' + [...new Set(failures)].join(', '));
    const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: 0, y: 0, ...item.viewport, scale: 1 } });
    if (failures.length) throw Error('Browser execution failed during capture');
    return { browser: version.product, url, png: Buffer.from(screenshot.data, 'base64') };
  } finally {
    if (!closed) try { await send('Browser.close', {}, null); } catch { /* Exit can precede the close response. */ }
    clearTimeout(timer); fail('Trusted browser capture finished');
    if (browser.exitCode === null && browser.signalCode === null) {
      const exited = new Promise(resolve => browser.once('close', resolve));
      const kill = setTimeout(() => browser.kill('SIGKILL'), 1000);
      await exited; clearTimeout(kill);
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === 'capture-browser') {
  const item = JSON.parse(await readFile(process.argv[3], 'utf8'));
  const result = await captureBrowser(item, process.argv[4]);
  process.stdout.write(JSON.stringify({ ...result, png: result.png.toString('base64') }));
}
