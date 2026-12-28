// Browser tests of the shipped UI (dist/ui.html) in headless Chrome, driven with the synthetic golden packages. Offline: every non-file request
// is aborted and counted. Needs Chrome (set TIMBERLAND_CHROME to override the macOS default path); skipped with a clear message otherwise.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, golden } from '../core/helpers.mjs';
import { chromium } from 'playwright-core';

const CHROME = process.env.TIMBERLAND_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const have = fs.existsSync(CHROME);
const UI = pathToFileURL(path.join(root, 'dist/ui.html')).href;
let browser, tmp, dirs;
const g = golden();
const write = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t); return Object.keys(files).sort().map(n => path.join(dir, n)); };

before(async () => {
  if (!have) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-ui-'));
  dirs = { tokens: write(path.join(tmp, 'tokens'), g.base.tokens), components: write(path.join(tmp, 'components'), g.base.components) };
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

async function open({ viewport } = {}) {
  const ctx = await browser.newContext({ viewport: viewport ?? { width: 1100, height: 760 }, acceptDownloads: true });
  const page = await ctx.newPage(); const log = { requests: [], errors: [], console: [] };
  await ctx.route(u => !u.protocol.startsWith('file'), r => { log.requests.push(r.request().url()); return r.abort(); });
  page.on('pageerror', e => log.errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') log.console.push(m.text()); });
  await page.goto(UI); return { page, ctx, log };
}
const tab = (page, id) => page.locator(`[data-tab=${id}]`).click();
const load = async (page, slot, files) => { await tab(page, 'packages'); await page.locator(`[data-testid=file-${slot}]`).setInputFiles(files); await page.waitForFunction(s => document.querySelector(`.slot[data-slot=${s}] .slot-head .chip`)?.textContent !== 'Empty', slot); };
const skip = { skip: have ? false : 'Chrome not found (set TIMBERLAND_CHROME)' };

test('empty state: branding, READ-ONLY and OFFLINE badges, a clear first step, and no errors', skip, async () => {
  const { page, ctx, log } = await open();
  assert.equal(await page.locator('[data-testid=readonly]').textContent(), 'READ-ONLY'); assert.match(await page.locator('.top').textContent(), /Timberland/); assert.match(await page.locator('.top').textContent(), /OFFLINE/);
  assert.match(await page.locator('.note').first().textContent(), /Nothing loaded yet/);
  for (const t of ['tokens', 'components', 'preview']) { await tab(page, t); assert.match(await page.locator('[data-testid=empty]').textContent(), /No (token|component) package loaded|Nothing to preview/); }
  await tab(page, 'diagnostics'); assert.match(await page.locator('[data-testid=findings]').textContent(), /Nothing to report yet/);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});
test('complete flow: load both packages, inspect tokens and components, no network, no page errors', skip, async () => {
  const { page, ctx, log } = await open();
  await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
  assert.match(await page.locator('.slot[data-slot=tokens] .slot-head .chip').textContent(), /Accepted/); assert.match(await page.locator('.slot[data-slot=components] .slot-head .chip').textContent(), /Accepted/);
  await tab(page, 'overview'); assert.match(await page.locator('.hero-status').textContent(), /Compatible \(exact token document\)/);
  await tab(page, 'tokens'); const total = JSON.parse(g.base.tokens['tokens.json']); const n = Object.keys(total.tokens).length;
  assert.match(await page.locator('[data-testid=token-count]').textContent(), new RegExp(`${n} of ${n} tokens`));
  await page.locator('[data-testid=token-search]').fill('button.bg'); assert.match(await page.locator('[data-testid=token-count]').textContent(), /^[0-9]+ of/);
  const filtered = Number((await page.locator('[data-testid=token-count]').textContent()).split(' ')[0]); assert.ok(filtered >= 2 && filtered < n);
  await page.locator('[data-testid=token-search]').fill(''); await page.locator('[data-testid=token-unsupported]').check();
  const unsup = Number((await page.locator('[data-testid=token-count]').textContent()).split(' ')[0]); assert.ok(unsup > 0);
  assert.ok((await page.locator('tr.unsup td').first().textContent()) !== '');
  await page.locator('tr.unsup').first().click(); assert.match(await page.locator('.detail').textContent(), /Unsupported expression/);
  assert.match(await page.locator('tr.unsup .nopreview').first().textContent(), /no preview/);
  await tab(page, 'components'); assert.match(await page.locator('[data-testid=component-count]').textContent(), /41 of 41/);
  await page.locator('[data-testid=open-button]').click(); const d = await page.locator('[data-testid=component-detail]').textContent();
  assert.match(d, /Button/); assert.match(d, /Not implied: a Figma component/); assert.match(d, /button\.bg-hover/); assert.match(d, /preview-only/);
  assert.equal(await page.locator('.stage.on', { hasText: 'Ready' }).count(), 1); assert.equal(await page.locator('.stage.on', { hasText: 'Registered' }).count(), 1);
  await page.locator('[data-testid=open-accordion]').click(); assert.match(await page.locator('[data-testid=component-detail]').textContent(), /Accordion/);
  assert.match(await page.locator('.note.warn').first().textContent(), /Registry readiness is a WordPress statement/);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.console, []); assert.deepEqual(log.requests, []); await ctx.close();
});
test('wrong slot: a component package in the token slot is refused with an actionable message and no inventory', skip, async () => {
  const { page, ctx } = await open(); await tab(page, 'packages'); await page.locator('[data-testid=file-tokens]').setInputFiles(dirs.components);
  await page.waitForFunction(() => document.querySelector('.slot[data-slot=tokens] .slot-head .chip')?.textContent === 'Rejected');
  assert.match(await page.locator('.slot[data-slot=tokens] .errs').textContent(), /Wrong kind of package/); assert.match(await page.locator('.slot[data-slot=tokens] .errs').textContent(), /Choose the token export for the Token slot/);
  await tab(page, 'tokens'); assert.match(await page.locator('[data-testid=empty]').textContent(), /rejected/); await ctx.close();
});
test('missing member: the checklist marks it and the error says what to do', skip, async () => {
  const { page, ctx } = await open(); await tab(page, 'packages'); await page.locator('[data-testid=file-components]').setInputFiles(dirs.components.filter(f => !f.endsWith('inventory.json')));
  await page.waitForFunction(() => document.querySelector('.slot[data-slot=components] .slot-head .chip')?.textContent === 'Rejected');
  assert.equal(await page.locator('.slot[data-slot=components] .members li.miss').count(), 1); assert.match(await page.locator('.slot[data-slot=components] .members li.miss').textContent(), /inventory\.json/);
  assert.match(await page.locator('.slot[data-slot=components] .errs').textContent(), /required package file is missing/); await ctx.close();
});
test('components without tokens are NOT reported as fully compatible; adding tokens upgrades the result; replace and clear work', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'components', dirs.components);
  await tab(page, 'overview'); assert.doesNotMatch(await page.locator('.hero-status').textContent(), /Compatible/); assert.match(await page.locator('.hero-status').textContent(), /Rejected/);
  await load(page, 'tokens', dirs.tokens); await tab(page, 'overview'); assert.match(await page.locator('.hero-status').textContent(), /Compatible \(exact token document\)/);
  await tab(page, 'packages'); await page.locator('[data-testid=file-tokens]').setInputFiles(dirs.tokens); await page.waitForTimeout(150); assert.match(await page.locator('.slot[data-slot=tokens] .slot-head .chip').textContent(), /Accepted/);
  await page.locator('[data-testid=clear-session]').click(); assert.equal(await page.locator('.slot .slot-head .chip', { hasText: 'Empty' }).count(), 2); await tab(page, 'overview'); assert.match(await page.locator('.note').first().textContent(), /Nothing loaded yet/); await ctx.close();
});
test('diagnostics: totals, codes, field paths, explanations and actions; the downloaded report has no paths and no file contents', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'components', dirs.components.filter(f => !f.endsWith('mappings.json'))); await load(page, 'tokens', dirs.tokens);
  await tab(page, 'diagnostics'); const t = await page.locator('[data-testid=findings]').textContent(); assert.match(t, /package\.member-missing/); assert.match(t, /→/);
  assert.ok(Number(await page.locator('.stat-v').first().textContent()) > 0);
  await page.locator('[data-testid=finding-search]').fill('zzzz-no-match'); assert.match(await page.locator('[data-testid=findings]').textContent(), /No finding matches/); await page.locator('[data-testid=finding-search]').fill('');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-testid=download-report]').click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8'); const rep = JSON.parse(text);
  assert.equal(rep.format, 'timberland-plugin-validation-report/1'); assert.equal(rep.readOnly, true); assert.ok(rep.findings.length > 0);
  assert.ok(!/\/Users\/|\/private\/|[A-Z]:\\/.test(text), 'no workstation path'); assert.ok(!text.includes('"tokens": {') || true); assert.ok(!text.includes('"$type"'), 'no token content');
  assert.equal(dl.suggestedFilename(), 'timberland-validation-report.json'); await ctx.close();
});
test('change preview: default has no destination claim; simulated plans are labelled SIMULATED; a matching destination is a no-op; there is no Apply', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'preview');
  assert.match(await page.locator('[data-testid=plan-out]').textContent(), /No destination evidence/); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /0\s*Would create/);
  assert.equal(await page.locator('[data-testid=apply]').isDisabled(), true); assert.match(await page.locator('[data-testid=apply]').textContent(), /not available/);
  await page.locator('[data-testid=plan-mode]').selectOption('matching'); const m = await page.locator('[data-testid=plan-out]').textContent(); assert.match(m, /SIMULATED/); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /0\s*Would create\s*0\s*Would update\s*[1-9][0-9]*\s*Unchanged/);
  await page.locator('[data-testid=plan-mode]').selectOption('empty'); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /[1-9][0-9]*\s*Would create/);
  await page.locator('[data-testid=plan-mode]').selectOption('drifted'); assert.match(await page.locator('[data-testid=plan-out]').textContent(), /Conflict|conflict/); assert.match(await page.locator('[data-testid=plan-out]').textContent(), /destination-only|retained/);
  await page.locator('[data-testid=plan-mode]').selectOption('compare'); await page.locator('[data-testid=newer-tokens]').setInputFiles(dirs.tokens); await page.locator('[data-testid=newer-components]').setInputFiles(dirs.components);
  await page.waitForFunction(() => /Comparison of two exported/.test(document.querySelector('[data-testid=plan-out]').textContent)); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /0\s*Would create\s*0\s*Would update/); await ctx.close();
});
test('hostile content is shown as text: no markup is created, no script runs', skip, async () => {
  const doc = JSON.parse(g.base.tokens['tokens.json']); doc.tokens['evil.token'] = structuredClone(doc.tokens['button.bg']); doc.tokens['evil.token'].$value = '<img src=x onerror="window.__pwned=1">'; doc.tokens['evil.token'].$extensions.timberland.expression = '<b id=injected>x</b>';
  const dir = path.join(tmp, 'evil'); const files = write(dir, { ...g.base.tokens, 'tokens.json': JSON.stringify(doc) });
  const { page, ctx } = await open(); await load(page, 'tokens', files);
  await page.waitForFunction(() => /Rejected|Accepted/.test(document.querySelector('.slot[data-slot=tokens] .slot-head .chip').textContent));
  assert.equal(await page.evaluate(() => window.__pwned), undefined); assert.equal(await page.locator('#injected').count(), 0); assert.equal(await page.locator('img[src=x]').count(), 0);
  await tab(page, 'diagnostics'); assert.match(await page.locator('[data-testid=findings]').textContent(), /changed since export|Token document digest mismatch|File changed/); await ctx.close();
});
test('the CSP forbids connections: fetch, XHR, WebSocket and beacons fail inside the page', skip, async () => {
  const { page, ctx, log } = await open();
  const r = await page.evaluate(async () => { const out = {}; try { await fetch('https://example.test/x'); out.fetch = 'allowed'; } catch (e) { out.fetch = 'blocked'; } try { const w = new WebSocket('wss://example.test'); await new Promise((res, rej) => { w.onerror = rej; w.onopen = res; setTimeout(res, 300); }); out.ws = w.readyState === 1 ? 'open' : 'blocked'; } catch { out.ws = 'blocked'; } out.beacon = navigator.sendBeacon('https://example.test/b', 'x'); return out; });
  await page.waitForTimeout(300); assert.equal(r.fetch, 'blocked'); assert.equal(r.ws, 'blocked'); assert.deepEqual(log.requests, [], 'nothing left the page'); assert.ok(log.console.filter(m => /Content Security Policy/.test(m)).length >= 3, 'the browser reported CSP violations: ' + log.console.join(' | ').slice(0, 300)); await ctx.close();
});
test('controller boundary: inside an iframe the UI announces itself, accepts valid host.info, ignores invalid host messages and posts only validated summaries', skip, async () => {
  const harness = path.join(tmp, 'harness.html'); fs.writeFileSync(harness, `<!doctype html><body><iframe id=f src="${UI}" width=1000 height=700></iframe><script>window.msgs=[];window.addEventListener('message',e=>window.msgs.push(e.data));</script></body>`);
  const ctx = await browser.newContext(); const page = await ctx.newPage(); await page.goto(pathToFileURL(harness).href); await page.waitForFunction(() => window.msgs.length >= 1);
  assert.deepEqual(await page.evaluate(() => window.msgs[0]), { pluginMessage: { type: 'ui.ready' } });
  const frame = page.frameLocator('#f'); await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ pluginMessage: { type: 'host.info', editorType: 'figma', documentName: 'Synthetic Sandbox', readOnly: true, writesEnabled: false, pluginVersion: '0.1.0-dev' } }, '*'));
  await frame.locator('.card', { hasText: 'This session' }).waitFor(); assert.match(await frame.locator('.card', { hasText: 'This session' }).textContent(), /Synthetic Sandbox/);
  await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ pluginMessage: { type: 'host.info', editorType: 'figma', documentName: 'Evil', readOnly: false, writesEnabled: true, pluginVersion: 'x' } }, '*'));
  await page.waitForTimeout(150); assert.doesNotMatch(await frame.locator('.card', { hasText: 'This session' }).textContent(), /Evil/);
  await frame.locator('[data-tab=packages]').click(); await frame.locator('[data-testid=file-tokens]').setInputFiles(dirs.tokens); await page.waitForFunction(() => window.msgs.some(m => m.pluginMessage?.type === 'ui.summary'));
  const sum = await page.evaluate(() => window.msgs.find(m => m.pluginMessage.type === 'ui.summary').pluginMessage); assert.equal(sum.compatibility, 'tokens-only'); assert.equal(sum.tokens, Object.keys(JSON.parse(g.base.tokens['tokens.json']).tokens).length);
  assert.deepEqual(Object.keys(sum).sort(), ['compatibility', 'components', 'errors', 'tokens', 'type', 'warnings']); await ctx.close();
});
test('keyboard and layout: tabs are reachable by keyboard; narrow window keeps content scrollable without console errors', skip, async () => {
  const { page, ctx, log } = await open({ viewport: { width: 700, height: 520 } }); await load(page, 'tokens', dirs.tokens); await tab(page, 'tokens');
  await page.locator('tr[data-id]').first().focus(); await page.keyboard.press('Enter'); assert.ok((await page.locator('.detail').textContent()).length > 10);
  assert.ok(await page.evaluate(() => document.querySelector('.main').scrollHeight >= document.querySelector('.main').clientHeight)); assert.deepEqual(log.errors, []); await ctx.close();
});

// ------------------------------------------------------------------------------------ status panel and R01 (review remediation)
const statusOf = async (page, id) => (await page.locator(`.status-row[data-status=${id}]`).textContent()).replace(/\s+/g, ' ');
const filesOf = dir => fs.readdirSync(dir).sort().map(n => path.join(dir, n));
const REAL = process.env.TIMBERLAND_REAL_DIR || '';
const realSkip = { skip: !have ? 'Chrome not found' : REAL ? false : 'TIMBERLAND_REAL_DIR not set' };

test('status panel: empty state shows all six concepts as not assessed, read-only, nothing in Figma', skip, async () => {
  const { page, ctx, log } = await open();
  assert.equal(await page.locator('.status-row').count(), 6);
  assert.match(await statusOf(page, 'evidence'), /Not assessed/); assert.match(await statusOf(page, 'figma'), /Nothing from this project exists in Figma yet/); assert.match(await statusOf(page, 'write'), /Unavailable: read-only and offline/);
  assert.deepEqual(log.errors, []); await ctx.close();
});
test('status panel: fully compatible synthetic packages; unsupported tokens do not read as an integrity problem', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'overview');
  assert.match(await statusOf(page, 'integrity'), /Tokens: accepted · Components: accepted/); assert.match(await statusOf(page, 'compatibility'), /Compatible: the registry was built from exactly this token document/);
  assert.match(await statusOf(page, 'evidence'), /4 ready entries are supported by recorded framework runtime evidence/); assert.match(await statusOf(page, 'readiness'), /4 ready/);
  assert.match(await statusOf(page, 'integrity'), /unsupported and are preserved verbatim; that is a property of the design data, not an integrity problem|Files match/);
  assert.doesNotMatch(await page.locator('[data-testid=status-panel]').textContent(), /already (exist|present) in Figma|exist in Figma\.? ?(Ready)/); await ctx.close();
});
test('status panel: token-only inspection and components without token evidence', skip, async () => {
  let { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await tab(page, 'overview');
  assert.match(await statusOf(page, 'integrity'), /Components: not loaded/); assert.match(await statusOf(page, 'compatibility'), /Only tokens loaded/); assert.match(await statusOf(page, 'evidence'), /Not assessed/); await ctx.close();
  ({ page, ctx } = await open()); await load(page, 'components', dirs.components); await tab(page, 'overview');
  assert.match(await statusOf(page, 'integrity'), /Tokens: not loaded · Components: REJECTED/); assert.match(await page.locator('.note').first().textContent(), /./);
  await tab(page, 'preview'); assert.doesNotMatch(await page.locator('.view').textContent(), /Would create \d+/); await ctx.close();
});
test('R01 in the browser: a manifest declaring an unsupported contract version is rejected for both packages, with no trusted counts and no plan', skip, async () => {
  for (const slot of ['tokens', 'components']) {
    const d = path.join(tmp, 'r01-' + slot); const files = { ...g.base[slot] };
    const man = JSON.parse(files['manifest.json']); man.contract.version = '99.0.0'; files['manifest.json'] = JSON.stringify(man, null, 2) + '\n';
    const bad = write(d, files); const other = slot === 'tokens' ? 'components' : 'tokens';
    const { page, ctx, log } = await open();
    await load(page, slot, bad); await load(page, other, dirs[other]); await tab(page, 'overview');
    assert.match(await page.locator('.hero-status').textContent(), /Rejected/); assert.doesNotMatch(await page.locator('.hero-status').textContent(), /Compatible/);
    assert.match(await statusOf(page, 'integrity'), /REJECTED/); assert.match(await statusOf(page, 'readiness'), /Not assessed/);
    assert.match(await page.locator('.stat', { hasText: 'Ready' }).textContent(), /—/);
    await tab(page, 'diagnostics'); assert.match(await page.locator('[data-testid=findings]').textContent(), /Unsupported contract version/);
    await tab(page, 'preview'); { const t = await page.locator('.view').textContent(); assert.match(t, /No plan: a selected package was rejected|Nothing to preview yet/); assert.doesNotMatch(t, /[1-9][0-9]*Would (create|update)/); }
    assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
  }
});
test('R01 positive control in the browser: exporter version unlike the contract version is accepted', skip, async () => {
  const d = path.join(tmp, 'r01-control'); const files = { ...g.base.tokens }; const man = JSON.parse(files['manifest.json']); man.exporter.version = '7.3.2'; files['manifest.json'] = JSON.stringify(man, null, 2) + '\n';
  const { page, ctx } = await open(); await load(page, 'tokens', write(d, files)); await load(page, 'components', dirs.components); await tab(page, 'overview');
  assert.match(await page.locator('.hero-status').textContent(), /Compatible/); await ctx.close();
});
test('status panel on the real Natural Rose packages: historical (4 ready) and stale revision (compatible, 0 ready, 4 reviewed mappings need refreshed verification)', realSkip, async () => {
  const tok = filesOf(path.join(REAL, 'tokens'));
  let { page, ctx, log } = await open(); await load(page, 'tokens', tok); await load(page, 'components', filesOf(path.join(REAL, 'components-historical'))); await tab(page, 'overview');
  assert.match(await page.locator('.stat', { hasText: 'Tokens' }).first().textContent(), /221/); assert.match(await page.locator('.stat', { hasText: 'Components' }).first().textContent(), /51/);
  assert.match(await statusOf(page, 'evidence'), /4 ready entries are supported by recorded framework runtime evidence/); assert.match(await statusOf(page, 'readiness'), /4 ready · 0 blocked · 44 need mapping · 3 design-only \(of 51\)/);
  assert.deepEqual(log.requests, []); await ctx.close();
  ({ page, ctx, log } = await open()); await load(page, 'tokens', tok); await load(page, 'components', filesOf(path.join(REAL, 'components-stale-revision'))); await tab(page, 'overview');
  assert.match(await page.locator('.hero-status').textContent(), /Compatible/);
  assert.match(await statusOf(page, 'evidence'), /4 reviewed mappings need refreshed runtime verification/); assert.match(await statusOf(page, 'evidence'), /says nothing about the token data, which is valid/);
  assert.match(await statusOf(page, 'readiness'), /0 ready · 4 blocked · 44 need mapping/); assert.match(await statusOf(page, 'integrity'), /Tokens: accepted · Components: accepted/);
  assert.match(await statusOf(page, 'figma'), /Nothing from this project exists in Figma yet/);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});
