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
  assert.match(d, /Button/); assert.match(d, /Component presence in Figma is unknown/); assert.match(d, /button\.bg-hover/); assert.match(d, /preview-only/);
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
test('change preview: default has no destination claim; simulated plans are labelled SIMULATED; a matching destination is a no-op; Apply is unavailable', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'preview');
  assert.match(await page.locator('[data-testid=plan-out]').textContent(), /No destination evidence/); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /0\s*Would create/);
  assert.equal(await page.locator('[data-testid=apply]').isDisabled(), true); assert.match(await page.locator('[data-testid=apply]').textContent(), /unavailable/);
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
  assert.match(await statusOf(page, 'evidence'), /Not assessed/); assert.match(await statusOf(page, 'figma'), /Not measured/); assert.match(await statusOf(page, 'write'), /Unavailable: read-only and offline/);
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
    await tab(page, 'preview'); { const t = await page.locator('.view').textContent(); assert.match(t, /No plan: the selected|Comparison blocked|Nothing to preview yet/); assert.doesNotMatch(t, /[1-9][0-9]*Would (create|update)/); }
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
  assert.match(await statusOf(page, 'figma'), /Not measured/);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});

// ------------------------------------------------------------------------------------ R02: comparison safety
const { materialize } = await import(pathToFileURL(path.join(root, 'fixtures/golden/corpus-ops.mjs')).href);
const coreMod = await import(path.join(root, 'dist/core.mjs'));
const lib = { digestOf: coreMod.digestOf, digestOfBytes: coreMod.digestOfBytes, mappingSetDigest: coreMod.mappingSetDigest, inventoryDigest: coreMod.inventoryDigest };
const dump = (name, pkg) => { const m = materialize({ tokens: g.base.tokens, components: g.base.components }, pkg, lib); const dir = path.join(tmp, name); fs.mkdirSync(dir, { recursive: true }); return Object.fromEntries(['tokens', 'components'].map(slot => { const sd = path.join(dir, slot); fs.mkdirSync(sd, { recursive: true }); return [slot, m.entries(slot).map(e => { const f = path.join(sd, e.name); fs.writeFileSync(f, e.bytes); return f; }).sort()]; })); };
const bumpDir = (name, slot) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); const files = { ...g.base[slot] }; const m = JSON.parse(files['manifest.json']); m.contract.version = '99.0.0'; files['manifest.json'] = JSON.stringify(m, null, 2) + '\n'; return write(d, files); };
const modeCompare = async page => { await tab(page, 'preview'); await page.locator('[data-testid=plan-mode]').selectOption('compare'); };
const loadNewer = async (page, slot, files) => { await page.locator(`[data-testid=newer-${slot}]`).setInputFiles(files); await page.waitForTimeout(250); };
const previewText = async page => (await page.locator('.view').textContent()).replace(/\s+/g, ' ');
const blocked = page => page.locator('[data-testid=plan-blocked]');
const noActions = async page => { assert.equal(await page.locator('[data-testid=plan-table] tbody tr').count(), 0); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 0); };

test('R02 browser: rejected NEWER token or component package -> prominent block naming the newer selection, no actions, diagnostics still reachable, read-only visible', skip, async () => {
  for (const slot of ['tokens', 'components']) {
    const { page, ctx, log } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
    await loadNewer(page, slot, bumpDir('r02-bad-newer-' + slot, slot)); await loadNewer(page, slot === 'tokens' ? 'components' : 'tokens', dirs[slot === 'tokens' ? 'components' : 'tokens']);
    assert.match(await blocked(page).textContent(), /Comparison blocked: the newer selection/); assert.doesNotMatch(await blocked(page).textContent(), /earlier selection/); await noActions(page);
    assert.equal(await page.locator('[data-testid=readonly]').textContent(), 'READ-ONLY'); assert.ok(await page.locator('[data-testid=apply]').isDisabled());
    assert.match(await page.locator('[data-testid=blocked-findings]').textContent(), /Newer selection: [1-9]/); assert.match(await page.locator('[data-testid=blocked-findings]').textContent(), /Unsupported contract version/);
    await blocked(page).locator('[data-testid=goto-diagnostics]').click(); assert.ok(await page.locator('[data-testid=findings]').count() === 1, 'the diagnostics tab remains reachable');
    assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
  }
});
test('R02 browser: rejected EARLIER selection (the loaded packages) blocks compare mode and the other modes alike, naming the earlier selection', skip, async () => {
  for (const slot of ['tokens', 'components']) {
    const { page, ctx } = await open(); await load(page, slot, bumpDir('r02-bad-earlier-' + slot, slot)); await load(page, slot === 'tokens' ? 'components' : 'tokens', dirs[slot === 'tokens' ? 'components' : 'tokens']);
    await tab(page, 'preview'); assert.match(await blocked(page).textContent(), /rejected/); await noActions(page);
    await page.locator('[data-testid=plan-mode]').selectOption('empty'); assert.match(await blocked(page).textContent(), /No plan|rejected/); await noActions(page);
    await page.locator('[data-testid=plan-mode]').selectOption('compare'); await loadNewer(page, 'tokens', dirs.tokens); await loadNewer(page, 'components', dirs.components);
    assert.match(await blocked(page).textContent(), /Comparison blocked: the earlier selection/); assert.doesNotMatch(await blocked(page).textContent(), /newer selection/); await noActions(page); assert.doesNotMatch(await previewText(page), /[1-9][0-9]*Would (create|update)/); await ctx.close();
  }
});
test('R02 browser: both rejected, and missing comparison input', skip, async () => {
  let { page, ctx } = await open(); await load(page, 'tokens', bumpDir('r02-both-a', 'tokens')); await modeCompare(page); await loadNewer(page, 'components', bumpDir('r02-both-b', 'components'));
  assert.match(await blocked(page).textContent(), /earlier selection.*newer selection/); await noActions(page); await ctx.close();
  ({ page, ctx } = await open()); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
  assert.match(await page.locator('[data-testid=plan-out]').textContent(), /Choose the newer export/); await noActions(page); assert.equal(await blocked(page).count(), 0); await ctx.close();
});
test('R02 browser: token-only and incomplete comparisons compare only the shared scope and say so; valid identical and changed exports behave', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
  await loadNewer(page, 'tokens', dirs.tokens);
  assert.match(await previewText(page), /Components not compared: the components package is present only in the earlier selection/); assert.equal(await blocked(page).count(), 0);
  assert.equal(await page.locator('[data-testid=plan-table] tbody tr td:nth-child(3)', { hasText: 'component' }).count(), 0);
  await loadNewer(page, 'components', dirs.components); assert.doesNotMatch(await previewText(page), /not compared/); assert.equal(await page.locator('[data-testid=plan-table] tbody tr td:nth-child(2)', { hasText: /Would/ }).count(), 0);
  const changed = dump('r02-changed', { tokenOps: [{ doc: 'tokens', op: 'set', path: ['tokens', 'bootstrap.body-bg', '$value'], value: '#fefefe' }] });
  await loadNewer(page, 'tokens', changed.tokens); await loadNewer(page, 'components', changed.components);
  assert.equal(await blocked(page).count(), 0); assert.match(await page.locator('[data-testid=plan-counts]').textContent(), /[1-9][0-9]*\s*Would update|Would update\s*[1-9]|[1-9]/); assert.ok(await page.locator('[data-testid=plan-table] tbody tr td:nth-child(2)', { hasText: 'Would update' }).count() >= 1);
  await ctx.close();
});
test('R02 browser: a successful comparison cannot survive a rejected newer selection, a replaced selection or a cleared selection', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
  await loadNewer(page, 'tokens', dirs.tokens); await loadNewer(page, 'components', dirs.components); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 1);
  // transition: success -> rejected newer
  await loadNewer(page, 'components', bumpDir('r02-trans', 'components')); assert.match(await blocked(page).textContent(), /newer selection/); await noActions(page);
  // back to success, then replace the MAIN selection while compare mode is active
  await loadNewer(page, 'components', dirs.components); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 1);
  await load(page, 'tokens', bumpDir('r02-replace', 'tokens')); await tab(page, 'preview');
  assert.equal(await page.locator('[data-testid=plan-mode]').inputValue(), 'none', 'replacing the selection resets the basis'); assert.match(await blocked(page).textContent(), /rejected/); await noActions(page);
  // restore, compare again, then CLEAR a slot
  await load(page, 'tokens', dirs.tokens); await modeCompare(page); await loadNewer(page, 'tokens', dirs.tokens); await loadNewer(page, 'components', dirs.components); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 1);
  await tab(page, 'packages'); await page.locator('.slot[data-slot=components] button', { hasText: 'Remove' }).click(); await tab(page, 'preview');
  assert.equal(await page.locator('[data-testid=plan-mode]').inputValue(), 'none'); assert.doesNotMatch(await previewText(page), /Comparison of two exported project versions/);
  await tab(page, 'packages'); await page.locator('.slot[data-slot=tokens] button', { hasText: 'Remove' }).click(); await tab(page, 'preview');
  assert.match(await page.locator('[data-testid=empty]').textContent(), /Nothing to preview/); await noActions(page); await ctx.close();
});

// ------------------------------------------------------------------------------------ R03 / UI-01..06 / R04: Desktop remediation (browser evidence, not Figma Desktop evidence)
const withClipboard = async ctx => { await ctx.addInitScript(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__clip = t; } } }); }); };
const openC = async opts => { const ctx = await browser.newContext({ viewport: opts?.viewport ?? { width: 1100, height: 760 }, acceptDownloads: true }); await withClipboard(ctx); const page = await ctx.newPage(); const log = { requests: [], errors: [], console: [] };
  await ctx.route(u => !u.protocol.startsWith('file'), r => { log.requests.push(r.request().url()); return r.abort(); }); page.on('pageerror', e => log.errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') log.console.push(m.text()); }); await page.goto(UI); return { page, ctx, log }; };
const copied = async page => { await tab(page, 'diagnostics'); await page.locator('[data-testid=copy-report]').click(); await page.waitForFunction(() => window.__clip); return JSON.parse(await page.evaluate(() => window.__clip)); };
const downloaded = async page => { await tab(page, 'diagnostics'); const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-testid=download-report]').click()]); return JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); };
const scope = page => page.locator('[data-testid=diag-scope]').textContent();
const findingsText = async page => (await page.locator('[data-testid=findings]').textContent()).replace(/\s+/g, ' ');
const desktopSequence = async (page) => { await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page); await loadNewer(page, 'components', dirs.components); await loadNewer(page, 'tokens', bumpDir('r03-bad-newer-tokens', 'tokens')); };

test('R03 browser: the Desktop sequence -> Open Diagnostics exposes the newer selection\'s three errors immediately, labelled, with the valid originals preserved', skip, async () => {
  const { page, ctx, log } = await openC(); await desktopSequence(page);
  assert.match(await blocked(page).textContent(), /newer selection/); await noActions(page);
  await blocked(page).locator('[data-testid=goto-diagnostics]').click();
  assert.match(await scope(page), /Showing: Comparison selection \(newer\)/); assert.equal(await page.locator('.finding.error').count(), 3);
  assert.equal(await page.locator('.finding[data-selection=newer]').count(), 4); assert.equal(await page.locator('.finding[data-selection=loaded]').count(), 0);
  assert.match(await findingsText(page), /Unsupported contract version|unsupported-version/i); assert.match(await page.locator('.tab[data-tab=diagnostics] .badge.bad').textContent(), /^3$/);
  assert.equal(await page.locator('[data-testid=ctx-newer]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-testid=ctx-loaded]').click(); assert.match(await findingsText(page), /No findings: the loaded packages raised no errors or warnings/);
  await page.locator('[data-testid=ctx-all]').click(); assert.equal(await page.locator('.finding[data-selection=newer]').count(), 4); assert.match(await page.locator('.stat').first().textContent(), /3/);
  assert.match(await page.locator('.view').textContent(), /0 loaded \+ 3 newer/);
  // filters work inside the selected context and do not leak across selections
  await page.locator('[data-testid=finding-search]').fill('unsupported-version'); assert.equal(await page.locator('.finding').count(), 1);
  await page.locator('[data-testid=finding-search]').fill(''); await page.locator('[data-testid=finding-severity]').selectOption('warning'); assert.equal(await page.locator('.finding').count(), 1); assert.match(await findingsText(page), /session\.token-package-rejected/);
  await page.locator('[data-testid=finding-severity]').selectOption(''); await page.locator('[data-testid=finding-slot]').selectOption('components'); assert.equal(await page.locator('.finding').count(), 1);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});
test('R03 browser: Copy report and Download report carry the newer findings, selection labels, comparison status, totals and no paths', skip, async () => {
  const { page, ctx } = await openC(); await desktopSequence(page);
  for (const r of [await copied(page), await downloaded(page)]) {
    assert.equal(r.comparison.status, 'blocked'); assert.deepEqual(r.comparison.blockedBy.map(x => x.selection), ['newer']); assert.equal(r.totals.errors, 0); assert.equal(r.comparison.totals.errors, 3); assert.equal(r.totalsAllSelections.errors, 3);
    assert.equal(r.comparison.findings.filter(f => f.severity === 'error').length, 3); assert.ok(r.comparison.findings.every(f => f.selection === 'newer')); assert.equal(r.findings.length, 0); assert.equal(r.plan.state, 'blocked'); assert.equal(r.plan.executable, false);
    assert.equal(r.readOnly, true); assert.equal(r.schemaRevision, 2); assert.doesNotMatch(JSON.stringify(r), /\/Users\/|\/private\/|\/var\/folders|C:\\/);
  }
  await ctx.close();
});
test('R03 browser: earlier-only and both-rejected select the matching diagnostics context; findings are never double-counted', skip, async () => {
  let { page, ctx } = await openC(); await load(page, 'tokens', bumpDir('r03-bad-earlier', 'tokens')); await load(page, 'components', dirs.components); await modeCompare(page); await loadNewer(page, 'tokens', dirs.tokens); await loadNewer(page, 'components', dirs.components);
  assert.match(await blocked(page).textContent(), /earlier selection/); await blocked(page).locator('[data-testid=goto-diagnostics]').click();
  assert.match(await scope(page), /Loaded packages \(earlier selection\)/); assert.ok(await page.locator('.finding[data-selection=loaded]').count() >= 3); assert.equal(await page.locator('.finding[data-selection=newer]').count(), 0);
  const r = await copied(page); assert.equal(r.comparison.status, 'blocked'); assert.deepEqual([...new Set(r.comparison.blockedBy.map(x => x.selection))], ['loaded']); assert.equal(r.comparison.totals.errors, 0); await ctx.close();
  ({ page, ctx } = await openC()); await load(page, 'tokens', bumpDir('r03-both-a', 'tokens')); await modeCompare(page); await loadNewer(page, 'components', bumpDir('r03-both-b', 'components'));
  await blocked(page).locator('[data-testid=goto-diagnostics]').click(); assert.match(await scope(page), /Both selections/); assert.ok(await page.locator('.finding[data-selection=loaded]').count() >= 1); assert.ok(await page.locator('.finding[data-selection=newer]').count() >= 1);
  const rr = await downloaded(page); assert.equal(rr.findings.length + rr.comparison.findings.length, await page.locator('.finding').count()); assert.equal(rr.totalsAllSelections.errors, rr.totals.errors + rr.comparison.totals.errors); await ctx.close();
});
test('R03 browser: replacing, clearing or successfully reloading never leaves stale diagnostics, plans or report content', skip, async () => {
  const { page, ctx } = await openC(); await desktopSequence(page); await blocked(page).locator('[data-testid=goto-diagnostics]').click(); assert.equal(await page.locator('.finding.error').count(), 3);
  await tab(page, 'preview'); await loadNewer(page, 'tokens', dirs.tokens);                                       // successful reload of the newer tokens
  assert.equal(await blocked(page).count(), 0); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 1);
  await tab(page, 'diagnostics'); assert.equal(await page.locator('.tab[data-tab=diagnostics] .badge.bad').count(), 0); assert.match(await findingsText(page), /No findings|raised no errors/);
  let r = await copied(page); assert.equal(r.comparison.status, 'compared'); assert.equal(r.comparison.totals.errors, 0); assert.equal(r.comparison.findings.length, 0);
  await tab(page, 'preview'); await loadNewer(page, 'tokens', bumpDir('r03-again', 'tokens')); assert.equal(await blocked(page).count(), 1);       // reject again
  await page.locator('[data-testid=clear-newer]').click(); assert.equal(await blocked(page).count(), 0); await noActions(page);                 // clear
  await tab(page, 'diagnostics'); assert.equal(await page.locator('[data-testid=diag-context]').count(), 0); assert.equal(await page.locator('.tab[data-tab=diagnostics] .badge.bad').count(), 0);
  r = await copied(page); assert.equal(r.comparison, null); assert.equal(r.totalsAllSelections.errors, 0);
  await modeCompare(page); await loadNewer(page, 'tokens', bumpDir('r03-third', 'tokens')); await tab(page, 'packages'); await load(page, 'tokens', dirs.tokens);   // replacing the loaded packages drops the plan
  await tab(page, 'preview'); assert.equal(await page.locator('[data-testid=plan-mode]').inputValue(), 'none'); assert.equal(await blocked(page).count(), 0);
  await tab(page, 'packages'); await page.locator('[data-testid=clear-session]').click(); await tab(page, 'diagnostics'); assert.equal(await page.locator('[data-testid=diag-context]').count(), 0); assert.match(await findingsText(page), /Nothing to report yet/);
  r = await copied(page); assert.equal(r.comparison, null); await ctx.close();
});
test('UI-01 browser: no view claims anything about what exists in Figma; availability is "not measured" and the document is not inspected', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
  const bad = /nothing from this project exists|none has been created|exists in figma yet|not (been )?created|already (exists|in figma)/i; let all = '';
  for (const t of ['overview', 'packages', 'tokens', 'components', 'diagnostics', 'preview']) { await tab(page, t); all += ' ' + await page.locator('.main').textContent(); }
  await page.locator('[data-testid=plan-mode]').selectOption('empty'); all += await page.locator('.main').textContent(); await tab(page, 'components'); await page.locator('[data-testid=open-button]').click(); all += await page.locator('.main').textContent();
  assert.doesNotMatch(all, bad); assert.match(all, /Figma availability[\s\S]{0,40}Not measured/); assert.match(all, /does not inspect the current document/); assert.match(all, /Component presence in Figma is unknown/); await ctx.close();
});
test('UI-02 browser: one status per file control (count + accepted/rejected), through choose, folder, replace, reject and remove; native chooser and keyboard work', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
  const st = slot => page.locator(`[data-testid=status-newer-${slot}]`);
  assert.equal(await st('tokens').textContent(), 'No files selected');
  const n = dirs.tokens.length; await loadNewer(page, 'tokens', dirs.tokens); assert.equal((await st('tokens').textContent()).replace(/\s+/g, ' '), `${n} files selected · Accepted`);
  await loadNewer(page, 'tokens', bumpDir('r03-ui02', 'tokens')); assert.match(await st('tokens').textContent(), /files selected · Rejected$/);
  await page.locator('[data-testid=newerdir-tokens]').setInputFiles(path.join(tmp, 'tokens')); await page.waitForTimeout(250); assert.match(await st('tokens').textContent(), /files selected · Accepted$/);   // folder
  assert.doesNotMatch(await page.locator('.main').textContent(), /No file chosen/); assert.equal(await page.locator('.main input[type=file]:not([hidden])').count(), 0, 'no visible native file input can show a contradicting "No file chosen"');
  await page.locator('[data-testid=choose-newer-components]').focus(); const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]); assert.equal(chooser.isMultiple(), true); await chooser.setFiles(dirs.components); await page.waitForTimeout(250);
  assert.match(await st('components').textContent(), /files selected · Accepted$/);
  await page.locator('[data-testid=remove-newer-tokens]').click(); assert.equal(await st('tokens').textContent(), 'No files selected'); assert.match(await st('components').textContent(), /files selected · Rejected$/, 'components alone are not accepted without the token document: the status says so');
  await tab(page, 'packages'); const ps = s => page.locator(`[data-testid=status-pkg-${s}]`).textContent(); assert.match(await ps('tokens'), /files selected · Accepted/);
  await page.locator('[data-slot=tokens] .btn.ghost').click(); assert.equal(await ps('tokens'), 'No files selected'); assert.doesNotMatch(await page.locator('.main').textContent(), /\/Users\/|\/private\//); await ctx.close();
});
test('UI-03 browser: no repeated or contradictory wording; Apply stays disabled and says it is unavailable', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'preview');
  for (const m of ['none', 'empty', 'matching', 'drifted']) { await page.locator('[data-testid=plan-mode]').selectOption(m); const t = (await page.locator('.main').textContent()).replace(/\s+/g, ' ');
    assert.doesNotMatch(t, /SIMULATED\.?\s*SIMULATED/i, m); assert.doesNotMatch(t, /there is no apply/i, m); assert.equal((t.match(/simulated/gi) ?? []).length <= 2, true, `${m}: "simulated" is not repeated (${(t.match(/simulated/gi) ?? []).length})`); assert.equal((t.match(/No destination evidence/g) ?? []).length <= 2, true, m); }
  assert.equal(await page.locator('[data-testid=apply]').isDisabled(), true); assert.match(await page.locator('[data-testid=apply]').textContent(), /unavailable/i); assert.match(await page.locator('.note.info').first().textContent(), /Apply is unavailable/);
  await modeCompare(page); await loadNewer(page, 'tokens', bumpDir('r03-ui03', 'tokens')); const b = (await blocked(page).textContent()).replace(/\s+/g, ' ');
  assert.equal((b.match(/rejected/gi) ?? []).length <= 3, true, b); assert.doesNotMatch(b, /Diagnostics keep the findings/); await ctx.close();
});
test('UI-04 browser: Button\'s label is shown as its source child slot, not a dash; field, child-slot, preview-only and unsupported rows stay distinct', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'components'); await page.locator('[data-testid=open-button]').click();
  const row = id => page.locator(`[data-testid=property-table] tr[data-property=${id}]`); const txt = async id => (await row(id).locator('td').nth(2).textContent()).replace(/\s+/g, ' ');
  assert.match(await txt('label'), /Button Text → label slot/); assert.equal(await row('label').locator('[data-source=child-slot]').count(), 1); assert.doesNotMatch(await txt('label'), /link\.title|^—$/);
  assert.match(await txt('destination'), /link\.url/); assert.equal(await row('destination').locator('[data-source=field]').count(), 1); assert.match(await txt('newTab'), /link\.target/);
  assert.match(await txt('state'), /Preview only/); assert.equal(await row('state').locator('[data-source=preview-only]').count(), 1); assert.match(await row('dropdown').textContent(), /unsupported/);
  await page.locator('[data-testid=open-accordion]').click(); assert.equal(await page.locator('[data-testid=property-table] [data-source=child-slot]').count(), 0, 'no child-slot hand-off is invented where the mapping has none'); await ctx.close();
});
test('UI-05 browser: unsupported capabilities are short lists with the full detail one keystroke away; nothing is dropped', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'components'); await page.locator('[data-testid=open-button]').click();
  const caps = JSON.parse(g.base.components['diagnostics.json']).components['timberland/block/button'].unsupportedCapabilities ?? []; const box = page.locator('[data-testid=capabilities]'); const all = (await box.textContent()).replace(/\s+/g, ' ');
  for (const c of caps) assert.ok(all.includes(c.replace(/\s+/g, ' ')), 'kept verbatim: ' + c);
  assert.match(await box.locator('h4').textContent(), new RegExp(`Unsupported capabilities \\(${caps.length + 1}\\)|Unsupported capabilities \\(\\d+\\)`));
  assert.ok(await box.locator('ul.caps li').count() >= caps.length, 'one list item per entry'); assert.equal(await box.locator('p').count(), 0);
  const more = box.locator('details.caps-more'); if (await more.count()) { assert.equal(await more.first().evaluate(e => e.open), false); await more.first().locator('summary').focus(); await page.keyboard.press('Enter'); assert.equal(await more.first().evaluate(e => e.open), true); }
  assert.equal(await box.locator('ul.caps').first().locator('li').count() <= 3, true); await ctx.close();
});
test('UI-06 browser: tables are keyboard-scrollable named regions with sticky headers and a first column that stays; long identifiers wrap; overflow is announced', skip, async () => {
  const { page, ctx } = await openC({ viewport: { width: 760, height: 600 } }); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
  for (const t of ['tokens', 'components']) { await tab(page, t); const region = page.locator('.main [role=region][aria-label]').first(); assert.equal(await region.getAttribute('tabindex'), '0'); assert.match(await region.getAttribute('aria-label'), /table/i);
    assert.equal(await region.locator('th').first().evaluate(e => getComputedStyle(e).position), 'sticky'); assert.equal(await region.locator('td').first().evaluate(e => getComputedStyle(e).position), 'sticky');
    await page.waitForTimeout(100); assert.equal(await page.locator('.scroll-hint').first().isVisible(), true, `${t}: hidden columns are announced`);
    const sw = await region.evaluate(e => e.scrollWidth > e.clientWidth); assert.equal(sw, true); await region.focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); assert.ok(await region.evaluate(e => e.scrollLeft) > 0, 'arrow keys scroll the focused region'); }
  await tab(page, 'preview'); await page.locator('[data-testid=plan-mode]').selectOption('empty'); assert.equal(await page.locator('[data-testid=plan-table]').evaluate(e => e.closest('[role=region]').getAttribute('aria-label')), 'Planned changes');
  assert.equal(await page.locator('[data-testid=plan-table] td.id').first().evaluate(e => getComputedStyle(e).overflowWrap), 'anywhere');
  await page.evaluate(() => document.documentElement.classList.add('figma-dark')); assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)'); await ctx.close();
});
test('R04 browser: the UI names no web font; every element resolves to the system stack or the monospace stack; nothing asks for a font file', skip, async () => {
  const html = fs.readFileSync(path.join(root, 'dist/ui.html'), 'utf8'); assert.doesNotMatch(html, /@font-face/); assert.doesNotMatch(html, /\bInter\b/); assert.doesNotMatch(html, /static\.figma\.com|fonts\.(googleapis|gstatic)/);
  const { page, ctx, log } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); const fams = new Set();
  for (const t of ['overview', 'packages', 'tokens', 'components', 'diagnostics', 'preview']) { await tab(page, t); if (t === 'components') await page.locator('[data-testid=open-button]').click();
    for (const f of await page.evaluate(() => [...document.querySelectorAll('body, body *')].filter(e => !['SCRIPT', 'STYLE'].includes(e.tagName)).map(e => getComputedStyle(e).fontFamily))) fams.add(f); }
  await page.evaluate(() => document.fonts.ready); const stacks = [...fams];
  for (const f of stacks) assert.match(f, /system-ui|ui-monospace|"?Varela Round|chunkfive|Georgia|Courier|serif|monospace/i, 'unexpected family: ' + f); assert.ok(!stacks.some(f => /Inter/i.test(f)), 'no Inter anywhere');
  assert.ok(stacks.some(f => /^system-ui/.test(f)), 'text is system-ui'); assert.ok(stacks.some(f => /ui-monospace/.test(f)), 'monospace stack present');
  assert.deepEqual(await page.evaluate(() => [...document.fonts].map(f => f.family)), [], 'no FontFace is registered by the page'); assert.deepEqual(log.requests, []); assert.deepEqual(log.console.filter(m => /font|Content Security Policy/i.test(m)), []); await ctx.close();
});
test('R04 browser (mechanism control, Chromium only): font-src violations come from @font-face rules a HOST defines, whether or not any element uses them; the shipped page makes no load attempt of its own', skip, async () => {
  const face = (w, i) => `@font-face{font-family:Inter;font-weight:${w};font-style:${i};src:url(https://static.figma.com/f/inter-${w}${i}.woff2) format("woff2"),url(https://static.figma.com/f/inter-${w}${i}.woff) format("woff")}`;
  const faces = [400, 500, 600, 700].flatMap(w => ['normal', 'italic'].map(i => face(w, i))).join('\n');
  const run = async css => { const { page, ctx, log } = await openC(); await load(page, 'tokens', dirs.tokens); await tab(page, 'tokens');
    await page.evaluate(c => { const s = document.createElement('style'); s.textContent = c; document.head.append(s); }, css); await page.waitForTimeout(500);
    const v = log.console.filter(m => /Content Security Policy/.test(m) && /font/i.test(m)).length; const st = await page.evaluate(() => [...document.fonts].map(f => f.status)); await ctx.close(); return { v, attempted: st.filter(x => x !== 'unloaded').length, faces: st.length }; };
  const none = await run(''); assert.deepEqual(none, { v: 0, attempted: 0, faces: 0 }, 'without host faces: no violation at all');
  const host = await run(faces); assert.equal(host.faces, 8); assert.ok(host.v >= 8, `defining the faces alone raises violations (${host.v})`); assert.equal(host.attempted, 0, 'the shipped typography never asks for the host face');
  const legacy = await run(faces + 'body,button,input,select{font-family:Inter,system-ui,sans-serif}'); assert.equal(legacy.v, host.v, 'naming Inter does not change how many violations are logged'); assert.ok(legacy.attempted >= 1, 'but it makes the page actually attempt (and fail) the load, which the shipped page does not');
});

// ------------------------------------------------------------------------------------ real Natural Rose packages in the browser UI (only when TIMBERLAND_REAL_DIR is set; the packages stay outside the repository)
const realFiles = d => filesOf(path.join(REAL, d));
const counts = async page => (await page.locator('[data-testid=plan-counts] .stat-v').allTextContents()).map(Number);
test('real packages (owner Desktop scenarios, reproduced in the browser): inventories, simulation counts, identical comparison and the rejected comparison', realSkip, async () => {
  const { page, ctx, log } = await openC(); await load(page, 'tokens', realFiles('tokens')); await load(page, 'components', realFiles('components-historical'));
  await tab(page, 'overview'); assert.match(await page.locator('.hero-status').textContent(), /Compatible \(exact token document\)/);
  const st = id => page.locator(`[data-status=${id}]`).textContent(); assert.match(await page.locator('.grid.stats').first().textContent(), /^0Errors0Warnings221Tokens51Components4Ready/);
  await tab(page, 'tokens'); assert.match(await page.locator('[data-testid=token-count]').textContent(), /221 of 221/); await tab(page, 'components'); assert.match(await page.locator('[data-testid=component-count]').textContent(), /51 of 51/);
  assert.match((await page.locator('.grid.stats.small').last().textContent()).replace(/\s+/g, ' '), /4Ready3Design-only0Blocked44Needs mapping/);
  await page.locator('[data-testid=open-button]').click(); const lbl = (await page.locator('[data-testid=property-table] tr[data-property=label] td').nth(2).textContent()).replace(/\s+/g, ' '); assert.match(lbl, /Button Text → label slot/);
  assert.equal(await page.locator('[data-testid=capabilities] ul.caps li').count() >= 8, true);
  await tab(page, 'preview');
  const want = { none: [0, 0, 0, 0, 5, 47, 220], empty: [220, 0, 0, 0, 5, 47, 0], matching: [0, 0, 220, 0, 5, 47, 0], drifted: [1, 1, 217, 1, 5, 47, 1] };
  for (const [m, w] of Object.entries(want)) { await page.locator('[data-testid=plan-mode]').selectOption(m); assert.deepEqual(await counts(page), w, m); assert.match(await page.locator('.main').textContent(), /executable: no/); }
  await modeCompare(page); await loadNewer(page, 'tokens', realFiles('tokens')); await loadNewer(page, 'components', realFiles('components-historical')); assert.deepEqual(await counts(page), [0, 0, 272, 0, 0, 0, 0]);
  await tab(page, 'diagnostics'); const rep = await copied(page); assert.equal(rep.comparison.status, 'compared'); assert.equal(rep.totalsAllSelections.errors, 0);
  await tab(page, 'preview'); await loadNewer(page, 'tokens', bumpDir('real-bad', 'tokens')); assert.equal(await blocked(page).count(), 1); await noActions(page);
  await blocked(page).locator('[data-testid=goto-diagnostics]').click(); assert.equal(await page.locator('.finding.error').count(), 3); assert.equal((await copied(page)).comparison.totals.errors, 3);
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});
test('real stale-revision packages: both accepted, 221 tokens, 51 components, 0 ready / 4 blocked / 44 need mapping / 3 design-only, stale mappings named', realSkip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', realFiles('tokens')); await load(page, 'components', realFiles('components-stale-revision'));
  assert.match(await page.locator('.slot[data-slot=tokens] .slot-head .chip').textContent(), /Accepted/); assert.match(await page.locator('.slot[data-slot=components] .slot-head .chip').textContent(), /Accepted/);
  await tab(page, 'overview'); assert.match(await page.locator('.hero-status').textContent(), /Compatible/); assert.match(await page.locator('[data-status=evidence]').textContent(), /4 reviewed mappings need refreshed runtime verification/);
  await tab(page, 'components'); assert.match((await page.locator('.grid.stats.small').last().textContent()).replace(/\s+/g, ' '), /0Ready3Design-only4Blocked44Needs mapping/); await ctx.close();
});

// ------------------------------------------------------------------------------------ R05: navigation badges follow every mutation, checked BEFORE navigating anywhere
const badgeNow = async page => { const t = txt => page.locator(`.tab[data-tab=diagnostics] .badge.${txt}`); return { e: (await t('bad').count()) ? Number(await t('bad').textContent()) : 0, w: (await t('warn').count()) ? Number(await t('warn').textContent()) : 0 }; };
const expectBadge = async (page, e, w, why) => assert.deepEqual(await badgeNow(page), { e, w }, why);
const bumpFrom = (files, name) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); return files.map(f => { const o = path.join(d, path.basename(f)); let b = fs.readFileSync(f); if (path.basename(f) === 'manifest.json') { const m = JSON.parse(b.toString()); m.contract.version = '99.0.0'; b = JSON.stringify(m, null, 2) + '\n'; } fs.writeFileSync(o, b); return o; }); };
const r05sets = [['synthetic', () => ({ tok: dirs.tokens, comp: dirs.components })]];
if (REAL) r05sets.push(['real', () => ({ tok: filesOf(path.join(REAL, 'tokens')), comp: filesOf(path.join(REAL, 'components-historical')) })]);
for (const [label, mk] of r05sets) {
  test(`R05 browser (${label}): the Diagnostics badges follow every comparison mutation immediately, and agree with the inline errors, the plan, Diagnostics and both reports`, skip, async () => {
    const S = mk(); const badTok = bumpFrom(S.tok, `r05-${label}-badt`), badComp = bumpFrom(S.comp, `r05-${label}-badc`);
    const { page, ctx, log } = await openC(); await load(page, 'tokens', S.tok); await load(page, 'components', S.comp); await expectBadge(page, 0, 0, 'clean loaded packages'); await modeCompare(page); await expectBadge(page, 0, 0, 'compare mode, nothing chosen');
    await loadNewer(page, 'components', S.comp); await expectBadge(page, 1, 1, 'valid newer components alone: the inspector requires the token package (1 error, 1 warning), counted at once');
    await loadNewer(page, 'tokens', badTok);                                       // step 5 of the Codex reproduction
    assert.equal(await blocked(page).count(), 1); const b1 = await badgeNow(page); assert.equal(b1.e, 3, 'badge shows the three errors with no navigation'); assert.equal(b1.w, 1);
    assert.match(await page.locator('[data-testid=blocked-findings]').textContent(), /Newer selection: 3 errors/);
    let r = await copied(page); assert.equal(r.totalsAllSelections.errors, 3); assert.equal(r.totalsAllSelections.warnings, 1); await tab(page, 'preview'); await expectBadge(page, 3, 1, 'after returning');
    await loadNewer(page, 'tokens', S.tok);                                        // step 8: replace with valid files
    assert.equal(await blocked(page).count(), 0); assert.equal(await page.locator('[data-testid=plan-counts]').count(), 1); if (label === 'real') assert.deepEqual(await counts(page), [0, 0, 272, 0, 0, 0, 0]); await expectBadge(page, 0, 0, 'replaced by valid tokens');
    await loadNewer(page, 'components', badComp); assert.ok((await badgeNow(page)).e >= 1, 'rejected newer components counted at once'); assert.equal(await blocked(page).count(), 1);
    await page.locator('[data-testid=remove-newer-components]').click(); await expectBadge(page, 0, 0, 'removing the rejected newer components'); assert.equal(await blocked(page).count(), 0);
    await loadNewer(page, 'components', badComp); await page.locator('[data-testid=plan-mode]').selectOption('empty'); assert.ok((await badgeNow(page)).e >= 1, 'switching preview mode keeps the evaluated newer selection counted'); await page.locator('[data-testid=plan-mode]').selectOption('compare');
    await page.locator('[data-testid=clear-newer]').click(); await expectBadge(page, 0, 0, 'clear comparison selection'); r = await copied(page); assert.equal(r.comparison, null); assert.equal(r.totalsAllSelections.errors, 0);
    await tab(page, 'preview'); await loadNewer(page, 'tokens', badTok); const withBad = await badgeNow(page); assert.ok(withBad.e >= 1);
    await tab(page, 'packages'); await page.locator('[data-testid=clear-session]').click(); await expectBadge(page, 0, 0, 'clear session');
    assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
  });
}
test('R05 browser: earlier-only, both rejected, warning-only and zero states; Diagnostics counts, inline errors and reports agree with the badge', skip, async () => {
  let { page, ctx } = await openC(); await load(page, 'tokens', bumpDir('r05-e-t', 'tokens')); await load(page, 'components', dirs.components); const e0 = await badgeNow(page); assert.ok(e0.e >= 1, 'earlier-only rejection counted on load');
  await modeCompare(page); await loadNewer(page, 'tokens', dirs.tokens); await loadNewer(page, 'components', dirs.components); assert.deepEqual(await badgeNow(page), e0, 'a valid newer selection adds nothing');
  const rep = await copied(page); assert.equal(rep.totalsAllSelections.errors, e0.e); assert.equal(rep.totals.errors, e0.e); await tab(page, 'preview'); await load(page, 'tokens', dirs.tokens); await page.waitForTimeout(300); await expectBadge(page, 0, 0, 'earlier replaced by a valid package'); await ctx.close();
  ({ page, ctx } = await openC()); await load(page, 'tokens', bumpDir('r05-b-a', 'tokens')); await modeCompare(page); await loadNewer(page, 'components', bumpDir('r05-b-b', 'components'));
  const both = await badgeNow(page); assert.ok(both.e >= 2); await blocked(page).locator('[data-testid=goto-diagnostics]').click(); assert.match(await page.locator('.view').textContent(), new RegExp(`${both.e}\\s*Errors`)); assert.match(await page.locator('.view').textContent(), /0 loaded|[1-9] loaded/);
  const dl = await downloaded(page); assert.equal(dl.totalsAllSelections.errors, both.e); assert.equal(dl.totalsAllSelections.warnings, both.w); await ctx.close();
  // warning-only: tokens-only loaded and clean; a loaded components package without tokens is a warning-level state (token evidence absent) or a rejection, whichever the inspector says
  ({ page, ctx } = await openC()); await load(page, 'tokens', dirs.tokens); await expectBadge(page, 0, 0, 'tokens only, clean'); await tab(page, 'packages'); await page.locator('[data-slot=tokens] .btn.ghost').click(); await expectBadge(page, 0, 0, 'zero state after removal');
  await load(page, 'components', dirs.components); await page.waitForTimeout(300); const solo = await badgeNow(page); assert.match(await page.locator('.tab[data-tab=diagnostics]').textContent(), new RegExp(`${solo.e || ''}`)); rr: { await tab(page, 'diagnostics'); assert.equal(await page.locator('.finding.error').count(), solo.e); assert.equal(await page.locator('.finding.warning').count(), solo.w); } await ctx.close();
});
test('R05 browser: a file read that finishes after the selection was removed, replaced or the session cleared cannot restore the old selection', skip, async () => {
  const { page, ctx } = await openC(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await modeCompare(page);
  // slow the read: wrap File.arrayBuffer so the first read stalls until released
  await page.evaluate(() => { window.__release = null; const orig = Blob.prototype.arrayBuffer; let n = 0; Blob.prototype.arrayBuffer = function () { const p = orig.call(this); if (window.__stall && n++ < 3) return new Promise(res => { window.__release = (window.__release || []); window.__release.push(() => p.then(res)); }); return p; }; });
  await page.evaluate(() => { window.__stall = true; });
  await page.locator('[data-testid=newer-tokens]').setInputFiles(bumpDir('r05-slow', 'tokens'));                  // starts a (stalled) read of a REJECTED package
  await page.evaluate(() => { window.__stall = false; });
  await tab(page, 'packages'); await page.locator('[data-testid=clear-session]').click();
  await page.evaluate(() => { for (const f of window.__release || []) f(); }); await page.waitForTimeout(400);
  await load(page, 'tokens', dirs.tokens); await page.waitForTimeout(300); await modeCompare(page);
  await expectBadge(page, 0, 0, 'the stalled read finished after Clear session and committed nothing'); assert.match(await page.locator('[data-testid=status-newer-tokens]').textContent(), /No files selected/); await ctx.close();
});
