import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createServer as createTcpServer} from 'node:net';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {paperLoopFixture} from './fixtures/season1-e03-e11-paper.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const chromiumPath = '/usr/bin/chromium';
const resultMarker = 'ALPHA_E10_E11_E10_E11';

function delay(ms) {
  return new Promise(resolveDelay => setTimeout(resolveDelay, ms));
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createTcpServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close(error => error ? reject(error) : resolvePort(port));
    });
  });
}

function makeHarness(fragment) {
  const script = [
    '(async function run(){',
    '  const fragment = ' + JSON.stringify(fragment) + ';',
    '  const result = document.getElementById("result");',
    '  const alpha = document.getElementById("alpha");',
    '  const errors = [];',
    '  const wait = ms => new Promise(resolveWait => setTimeout(resolveWait, ms));',
    '  async function waitFor(label, predicate, timeoutMs = 10000) {',
    '    const deadline = Date.now() + timeoutMs;',
    '    while (Date.now() < deadline) {',
    '      try { const value = predicate(); if (value) return value; } catch {}',
    '      await wait(25);',
    '    }',
    '    const frameState = [...(alpha.contentDocument?.querySelectorAll("iframe") || [])].map(frame => { const doc = frame.contentDocument; const handoff = doc && doc.getElementById("e11-paper"); const comparison = doc && doc.querySelector("#paper-comparison"); return {key: frame.dataset.frameKey, loaded: frame.dataset.loaded, loadCount: frame.dataset.loadCount, href: frame.contentWindow.location.href.split("#")[0], hashPrefix: frame.contentWindow.location.hash.slice(0, 16), readyState: doc && doc.readyState, handoffHidden: handoff && handoff.hidden, handoffHref: handoff && handoff.href, comparisonHidden: comparison && comparison.hidden, clue: doc && doc.querySelector("#hill-context") && doc.querySelector("#hill-context").textContent}; });',
    '    throw new Error("Timed out waiting for " + label + "; frames=" + JSON.stringify(frameState));',
    '  }',
    '  function ensure(condition, message) { if (!condition) throw new Error(message); }',
    '  function storageSnapshot(win) {',
    '    return JSON.stringify(Object.keys(win.localStorage).sort().map(key => [key, win.localStorage.getItem(key)]));',
    '  }',
    '  function assertReviewGate(parentDoc, childDoc, stage) {',
    '    const button = childDoc.querySelector("#review-controls button");',
    '    ensure(button, stage + ": Review control exists");',
    '    ensure(button.disabled, stage + ": Review stays disabled before E11 work is earned");',
    '    const chronicle = childDoc.querySelector("#chronicle").textContent;',
    '    ensure(/canonical events: 0; unlocks: 0/.test(chronicle), stage + ": Canon and unlock counts stay at zero");',
    '    ensure(parentDoc.querySelector("#alpha-chronicle").hidden, stage + ": parent Alpha Chronicle stays hidden before review");',
    '  }',
    '  function activeFrame(parentDoc, key) { return [...parentDoc.querySelectorAll("iframe")].find(frame => frame.dataset.frameKey === key); }',
    '  window.addEventListener("error", event => errors.push(event.message));',
    '  window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));',
    '  try {',
    '    alpha.src = "/season-alpha/";',
    '    await waitFor("Alpha launcher", () => alpha.contentDocument && [...alpha.contentDocument.querySelectorAll("#scene-steps button")].find(button => button.dataset.slot === "11"));',
    '    const parentDoc = alpha.contentDocument;',
    '    [...parentDoc.querySelectorAll("#scene-steps button")].find(button => button.dataset.slot === "11").click();',
    '    const e10 = await waitFor("Alpha E10 frame", () => {',
    '      const frame = activeFrame(parentDoc, "e10");',
    '      return frame && frame.dataset.loaded === "true" ? frame : null;',
    '    });',
    '    const beforeFixtureLoad = Number(e10.dataset.loadCount || 0);',
    '    e10.dataset.loaded = "false";',
    '    e10.contentWindow.location.replace(new URL("/e10-scene/?alpha-test=fixture" + fragment, location.href).href);',
    '    await waitFor("replay-validated E10 fixture", () => {',
    '      const doc = e10.contentDocument;',
    '      const handoff = doc && doc.getElementById("e11-paper");',
    '      return e10.dataset.loaded === "true" && Number(e10.dataset.loadCount) > beforeFixtureLoad &&',
    '        handoff && !handoff.hidden && doc.querySelector("#paper-comparison") &&',
    '        !doc.querySelector("#paper-comparison").hidden ? doc : null;',
    '    });',
    '    const e10Doc = e10.contentDocument;',
    '    const e10ClueBefore = e10Doc.querySelector("#hill-context").textContent.trim();',
    '    const e10ComparisonBefore = e10Doc.querySelector("#paper-comparison").textContent.trim();',
    '    ensure(/Milo inspected 5 fictional clues/.test(e10ClueBefore), "fixture enters E10 with the five replayed E09 clues");',
    '    ensure(e10ComparisonBefore.length > 0, "fixture enters E10 with a finished PAPER comparison");',
    '    const alphaStorageBefore = storageSnapshot(alpha.contentWindow);',
    '    const e11 = await waitForE11AfterClick(parentDoc, e10Doc, "e11-paper");',
    '    const e11DocFirst = e11.contentDocument;',
    '    ensure(/observed 2 fictional traces/.test(e11DocFirst.querySelector("#e10-linked-context").textContent),',
    '      "first E11 entry carries E10 observations through the Alpha launcher");',
    '    ensure(!e11DocFirst.querySelector("#return-models").hidden, "first E11 entry shows linked E10 models");',
    '    assertReviewGate(parentDoc, e11DocFirst, "first E11 entry");',
    '    const e10LoadBeforeReturn = Number(e10.dataset.loadCount || 0);',
    '    e11DocFirst.querySelector("#e10-return").click();',
    '    await waitFor("Alpha launcher return to E10", () =>',
    '      parentDoc.querySelector("#scene-position").textContent.trim() === "Scene 11 of 12" &&',
    '      e10.dataset.loaded === "true" && Number(e10.dataset.loadCount) > e10LoadBeforeReturn &&',
    '      e10.contentDocument && e10.contentDocument.querySelector("#e11-paper") &&',
    '      !e10.contentDocument.querySelector("#e11-paper").hidden);',
    '    const e10DocReturned = e10.contentDocument;',
    '    const e10ClueReturned = e10DocReturned.querySelector("#hill-context").textContent.trim();',
    '    const e10ComparisonReturned = e10DocReturned.querySelector("#paper-comparison").textContent.trim();',
    '    ensure(e10ClueReturned === e10ClueBefore, "E10 retains its replayed clue text after returning from E11");',
    '    ensure(e10ComparisonReturned === e10ComparisonBefore, "E10 retains its finished comparison after returning from E11");',
    '    const e11LoadBeforeReentry = Number(activeFrame(parentDoc, "e11").dataset.loadCount || 0);',
    '    const e11Again = await waitForE11AfterClick(parentDoc, e10DocReturned, "e11-paper", e11LoadBeforeReentry);',
    '    const e11DocAgain = e11Again.contentDocument;',
    '    ensure(/observed 2 fictional traces/.test(e11DocAgain.querySelector("#e10-linked-context").textContent),',
    '      "re-entered E11 still receives the preserved E10 clues");',
    '    ensure(!e11DocAgain.querySelector("#return-models").hidden, "re-entered E11 still shows the linked E10 models");',
    '    assertReviewGate(parentDoc, e11DocAgain, "re-entered E11");',
    '    ensure(storageSnapshot(alpha.contentWindow) === alphaStorageBefore, "the loop writes no Alpha or production save keys");',
    '    ensure(errors.length === 0, "no uncaught harness errors: " + errors.join(" | "));',
    '    result.dataset.status = "passed";',
    '    result.textContent = "' + resultMarker + ' PASS: E10 clue and comparison retained; E11 re-entry keeps Review disabled, Canon/unlocks at zero, and Alpha Chronicle hidden.";',
    '  } catch (error) {',
    '    result.dataset.status = "failed";',
    '    result.textContent = "' + resultMarker + ' FAIL: " + (error && error.stack ? error.stack : String(error));',
    '  }',
    '  async function waitForE11AfterClick(parentDoc, sourceDoc, linkId, priorLoad = null) {',
    '    const e11Before = activeFrame(parentDoc, "e11");',
    '    const loadCountBefore = priorLoad === null ? Number(e11Before && e11Before.dataset.loadCount || 0) : priorLoad;',
    '    const link = sourceDoc.getElementById(linkId);',
    '    ensure(link && !link.hidden && link.href.includes("/e11-scene/#paper-loop="), linkId + " is an earned E11 PAPER link");',
    '    link.click();',
    '    return waitFor("Alpha launcher E11 entry", () => {',
    '      const position = parentDoc.querySelector("#scene-position");',
    '      const frame = activeFrame(parentDoc, "e11");',
    '      const doc = frame && frame.contentDocument;',
    '      return position && position.textContent.trim() === "Scene 12 of 12" && frame &&',
    '        frame.dataset.loaded === "true" && Number(frame.dataset.loadCount) > loadCountBefore &&',
    '        doc && doc.querySelector("#e10-return") && !doc.querySelector("#e10-return").hidden &&',
    '        doc.querySelector("#review-controls button") ? frame : null;',
    '    });',
    '  }',
    '})().catch(error => {',
    '  const result = document.getElementById("result");',
    '  result.dataset.status = "failed";',
    '  result.textContent = "' + resultMarker + ' FAIL: " + (error && error.stack ? error.stack : String(error));',
    '});'
  ].join('\n');
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + resultMarker + '</title></head>' +
    '<body><pre id="result" data-status="running">RUNNING</pre>' +
    '<iframe id="alpha" title="Season 1 Alpha" style="width:1366px;height:1100px;border:0"></iframe>' +
    '<script>' + script + '</script></body></html>';
}

async function startAlphaServer() {
  const port = await freePort();
  const origin = 'http://127.0.0.1:' + port;
  let serverOutput = '';
  const server = spawn(process.execPath, [resolve(repositoryRoot, 'scripts/serve_season1_alpha.mjs')], {
    cwd: repositoryRoot,
    env: {...process.env, WONDERVALE_ALPHA_PORT: String(port)},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
  server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Alpha server exited: ' + serverOutput);
    try {
      const response = await fetch(origin + '/season-alpha/');
      const body = await response.text();
      if (response.status === 200 && body.includes('Wondervale · Season 1'))
        return {server, origin, serverOutput};
    } catch {}
    await delay(100);
  }
  server.kill('SIGTERM');
  throw new Error('Alpha server did not become ready: ' + serverOutput);
}

function closeServer(server) {
  return new Promise(resolveClose => {
    if (!server || server.exitCode !== null) return resolveClose();
    server.once('exit', resolveClose);
    server.kill('SIGTERM');
    setTimeout(resolveClose, 1000).unref();
  });
}

function closeHttpServer(server) {
  return new Promise((resolveClose, reject) => {
    if (!server || !server.listening) return resolveClose();
    server.close(error => error ? reject(error) : resolveClose());
  });
}

async function runChromium(url, profile) {
  const debugPort = await freePort();
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + profile,
    url
  ];
  const browser = spawn(chromiumPath, args, {
    env: {...process.env, HOME: profile, XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile},
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let stderr = '';
  browser.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const exited = new Promise(resolveExit => browser.once('close', (code, signal) => resolveExit({code, signal})));
  let socket;
  try {
    const deadline = Date.now() + 25000;
    let target;
    while (Date.now() < deadline && !target) {
      if (browser.exitCode !== null) throw new Error('Chromium exited before DevTools was ready: ' + stderr.slice(-1500));
      try {
        const response = await fetch('http://127.0.0.1:' + debugPort + '/json');
        const targets = await response.json();
        target = targets.find(item => item.type === 'page' && item.webSocketDebuggerUrl);
      } catch {}
      if (!target) await delay(100);
    }
    if (!target) return {status: 'timeout', text: 'Chromium DevTools did not become ready.', stderr};
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      socket.addEventListener('open', resolveOpen, {once: true});
      socket.addEventListener('error', () => rejectOpen(new Error('Chromium DevTools WebSocket failed to open')), {once: true});
    });
    let commandId = 0;
    const runtimeErrors = [];
    socket.addEventListener('message', event => {
      const data = typeof event.data === 'string' ? event.data : String(event.data);
      try {
        const packet = JSON.parse(data);
        if (packet.method === 'Runtime.exceptionThrown')
          runtimeErrors.push(packet.params.exceptionDetails.exception?.description || packet.params.exceptionDetails.text);
      } catch {}
    });
    async function command(method, params = {}) {
      const id = ++commandId;
      const message = new Promise((resolveMessage, rejectMessage) => {
        const onMessage = event => {
          const data = typeof event.data === 'string' ? event.data : String(event.data);
          let packet;
          try { packet = JSON.parse(data); } catch { return; }
          if (packet.id !== id) return;
          socket.removeEventListener('message', onMessage);
          if (packet.error) rejectMessage(new Error(packet.error.message));
          else resolveMessage(packet.result?.result?.value);
        };
        socket.addEventListener('message', onMessage);
      });
      socket.send(JSON.stringify({id, method, params}));
      return message;
    }
    await command('Runtime.enable');
    const expression = 'JSON.stringify({status:document.querySelector("#result")?.dataset.status||"missing",text:document.querySelector("#result")?.textContent||document.readyState,readyState:document.readyState,url:location.href,alphaSrc:document.querySelector("#alpha")?.src,alphaReady:document.querySelector("#alpha")?.contentDocument?.readyState,alphaNav:!!document.querySelector("#alpha")?.contentDocument?.querySelector("#scene-steps"),alphaText:document.querySelector("#alpha")?.contentDocument?.body?.innerText?.slice(0,260)})';
    while (Date.now() < deadline) {
      const value = await command('Runtime.evaluate', {expression, returnByValue: true});
      const state = JSON.parse(value || '{}');
      if (state.status === 'passed' || state.status === 'failed')
        return {status: state.status, text: state.text, stderr, runtimeErrors};
      await delay(100);
    }
    const value = await command('Runtime.evaluate', {expression, returnByValue: true}).catch(() => '');
    return {status: 'timeout', text: value, stderr, runtimeErrors};
  } finally {
    if (socket && socket.readyState === WebSocket.OPEN) socket.close();
    if (browser.exitCode === null) browser.kill('SIGTERM');
    await Promise.race([exited, delay(1000)]);
    if (browser.exitCode === null && browser.signalCode === null) {
      browser.kill('SIGKILL');
      await exited;
    }
  }
}

const fixture = paperLoopFixture();
assert.ok(fixture.startsWith('#paper-loop='), 'existing replay fixture creates a strict E10 loop packet');
assert.equal(chromiumPath, '/usr/bin/chromium', 'use the installed Cloud Chromium binary');

let alphaServer;
let proxy;
let profile;
try {
  alphaServer = await startAlphaServer();
  const proxyPortPromise = new Promise((resolvePort, reject) => {
    proxy = createServer(async (request, response) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, {Allow: 'GET, HEAD'}).end('Method not allowed');
        return;
      }
      if (request.url === '/__alpha-e10-e11-return-reentry') {
        response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
        response.end(request.method === 'HEAD' ? undefined : makeHarness(fixture));
        return;
      }
      try {
        const target = new URL(request.url || '/', alphaServer.origin);
        if (target.origin !== alphaServer.origin) throw new Error('Proxy target escaped the local Alpha origin');
        const upstream = await fetch(target, {method: request.method});
        const headers = {};
        for (const key of ['content-type', 'cache-control', 'content-length', 'x-content-type-options']) {
          const value = upstream.headers.get(key);
          if (value) headers[key] = value;
        }
        response.writeHead(upstream.status, headers);
        const body = request.method === 'HEAD' ? null : Buffer.from(await upstream.arrayBuffer());
        response.end(body || undefined);
      } catch (error) {
        response.writeHead(502, {'Content-Type': 'text/plain; charset=utf-8'});
        response.end('Local test proxy error: ' + String(error));
      }
    });
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', () => resolvePort(proxy.address().port));
  });
  const proxyPort = await proxyPortPromise;
  profile = await mkdtemp(resolve(tmpdir(), 'wondervale-alpha-e10-e11-chromium-'));
  const browserResult = await runChromium(
    'http://127.0.0.1:' + proxyPort + '/__alpha-e10-e11-return-reentry', profile);
  assert.equal(browserResult.status, 'passed',
    'single Alpha launcher round-trip passes in Cloud Chromium. Browser output: ' + browserResult.text + '\nBrowser exceptions: ' + JSON.stringify(browserResult.runtimeErrors) + '\nChromium stderr: ' + browserResult.stderr.slice(-2000));
  assert.equal(browserResult.runtimeErrors.length, 0,
    'no uncaught browser script exceptions: ' + JSON.stringify(browserResult.runtimeErrors));
  console.log(browserResult.text);
} finally {
  await closeHttpServer(proxy);
  await closeServer(alphaServer && alphaServer.server);
  if (profile) await rm(profile, {recursive: true, force: true});
}
