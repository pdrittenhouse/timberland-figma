// VP-01..VP-05 browser tests: semantic colour, WCAG contrast measured on computed styles in light and dark fixtures, responsive summary-card layout, table behaviour.
// Browser theme emulation (the figma-light / figma-dark class on <html>, as Figma applies it) is NOT Figma Desktop evidence. Set TIMBERLAND_VISUAL_OUT to a directory
// OUTSIDE the repository to write the measured ratios (JSON) and the screenshots; nothing is written there otherwise.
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
const OUT = process.env.TIMBERLAND_VISUAL_OUT || '';
const REAL = process.env.TIMBERLAND_REAL_DIR || '';
let browser, tmp, dirs; const g = golden();
const write = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t); return Object.keys(files).sort().map(n => path.join(dir, n)); };
const filesOf = d => fs.readdirSync(d).filter(n => n.endsWith('.json')).sort().map(n => path.join(d, n));
const skip = { skip: have ? false : 'Chrome not found (set TIMBERLAND_CHROME)' };
before(async () => {
  if (!have) return; tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-vis-'));
  dirs = { tokens: write(path.join(tmp, 'tokens'), g.base.tokens), components: write(path.join(tmp, 'components'), g.base.components) };
  if (REAL) dirs = { tokens: filesOf(path.join(REAL, 'tokens')), components: filesOf(path.join(REAL, 'components-historical')) };
  browser = await chromium.launch({ executablePath: CHROME, headless: true }); if (OUT) fs.mkdirSync(OUT, { recursive: true });
});
after(async () => { await browser?.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
const bump = (files, name) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); return files.map(f => { const o = path.join(d, path.basename(f)); let b = fs.readFileSync(f); if (path.basename(f) === 'manifest.json') { const m = JSON.parse(b.toString()); m.contract.version = '99.0.0'; b = JSON.stringify(m, null, 2) + '\n'; } fs.writeFileSync(o, b); return o; }); };

async function open(width = 1100, height = 800) {
  const ctx = await browser.newContext({ viewport: { width, height } }); const page = await ctx.newPage(); const log = { requests: [], errors: [] };
  await ctx.route(u => !u.protocol.startsWith('file'), r => { log.requests.push(r.request().url()); return r.abort(); }); page.on('pageerror', e => log.errors.push(String(e)));
  await page.goto(UI); return { page, ctx, log };
}
const tab = (page, id) => page.locator(`[data-tab=${id}]`).click();
const load = async (page, slot, files) => { await tab(page, 'packages'); await page.locator(`[data-testid=file-${slot}]`).setInputFiles(files); await page.waitForTimeout(350); };
const loadNewer = async (page, slot, files) => { await page.locator(`[data-testid=newer-${slot}]`).setInputFiles(files); await page.waitForTimeout(300); };
const modeCompare = async page => { await tab(page, 'preview'); await page.locator('[data-testid=plan-mode]').selectOption('compare'); };

// Fixtures. 'figma-*' set approximations of the Figma host's own theme variables (an assumption, labelled as such in the report); the others rely on the plugin's fallbacks.
const THEMES = {
  light: { cls: 'figma-light', vars: {} }, dark: { cls: 'figma-dark', vars: {} },
  'light-host': { cls: 'figma-light', vars: { '--figma-color-bg': '#ffffff', '--figma-color-text': '#1e1e1e', '--figma-color-bg-secondary': '#f5f5f5', '--figma-color-border': '#e6e6e6' } },
  'dark-host': { cls: 'figma-dark', vars: { '--figma-color-bg': '#2c2c2c', '--figma-color-text': '#ffffff', '--figma-color-bg-secondary': '#383838', '--figma-color-border': '#444444' } },
};
const setTheme = (page, name) => page.evaluate(({ cls, vars }) => { const e = document.documentElement; e.className = cls; e.removeAttribute('style'); for (const [k, v] of Object.entries(vars)) e.style.setProperty(k, v); }, THEMES[name]);

/** Runs in the page: every visible text element's computed foreground against its composited background, plus the boundaries of controls. */
const MEASURE = () => {
  const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { if (e.closest('.top') && e.classList.contains('top')) { stack.push({ r: 47, g: 93, b: 63, a: 1 }); break; } const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const c of stack.reverse()) base = over(c, base); return base; };
  const name = el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const text = [], ctl = [];
  for (const el of document.querySelectorAll('#app *')) {
    if (el.closest('[disabled]') || el.closest('[hidden]') || ['OPTION', 'STYLE', 'SCRIPT'].includes(el.tagName) || !visible(el)) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own) { const s = getComputedStyle(el); let fg = parse(s.color); const bg = bgOf(el); fg = over(fg, bg); const px = parseFloat(s.fontSize); const large = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700); text.push({ el: name(el), sample: el.textContent.trim().slice(0, 28), ratio: +ratio(fg, bg).toFixed(2), need: large ? 3 : 4.5, size: px }); }
    if (el.matches('input[type=search],select')) { const s = getComputedStyle(el); const bg = bgOf(el.parentElement); ctl.push({ el: name(el), kind: 'field border', ratio: +ratio(over(parse(s.borderTopColor), bg), bg).toFixed(2), need: 3 }); const fg = over(parse(s.color), over(parse(s.backgroundColor), bg)); text.push({ el: name(el), sample: '(field text)', ratio: +ratio(fg, over(parse(s.backgroundColor), bg)).toFixed(2), need: 4.5, size: parseFloat(s.fontSize) }); }
    if (el.matches('button.btn:not(.ghost)')) { const s = getComputedStyle(el); const bg = bgOf(el.parentElement); const own = over(parse(s.backgroundColor), bg); ctl.push({ el: name(el), kind: 'button boundary', ratio: +Math.max(ratio(over(parse(s.borderTopColor), bg), bg), ratio(own, bg)).toFixed(2), need: 3, sample: el.textContent.trim().slice(0, 20) }); }
  }
  return { text, ctl };
};
const worst = list => list.filter(x => x.ratio < x.need);

async function sweep(page, label, rec) {
  for (const name of Object.keys(THEMES)) {
    await setTheme(page, name); const m = await page.evaluate(MEASURE);
    rec.steps.push({ step: label, theme: name, texts: m.text.length, min: Math.min(...m.text.map(x => x.ratio)), failures: worst(m.text).concat(worst(m.ctl)) });
    for (const x of m.text) { const k = `${x.el} — ${x.sample}`; (rec.pairs[name] ??= {})[k] = Math.min(rec.pairs[name]?.[k] ?? 99, x.ratio); }
    if (OUT && (name === 'light' || name === 'dark')) await page.screenshot({ path: path.join(OUT, `${label.replace(/[^a-z0-9]+/gi, '-')}-${name}.png`) });
  }
}

test('VP-01/02: semantic colours and WCAG AA contrast across all six views, every state, light and dark (computed styles)', skip, async () => {
  const { page, ctx, log } = await open(1100, 800); const rec = { steps: [], pairs: {} };
  for (const t of ['overview', 'packages', 'tokens', 'components', 'diagnostics', 'preview']) { await tab(page, t); await sweep(page, `empty-${t}`, rec); }
  await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
  for (const t of ['overview', 'packages', 'tokens', 'components', 'diagnostics', 'preview']) { await tab(page, t); await sweep(page, `loaded-${t}`, rec); }
  await tab(page, 'tokens'); await page.locator('tr[data-id]').first().click(); await sweep(page, 'tokens-detail', rec);
  await tab(page, 'components'); await page.locator('[data-testid=open-button]').click(); for (const d of await page.locator('details.caps-more').all()) await d.evaluate(e => { e.open = true; }); await sweep(page, 'component-detail-expanded', rec);
  await tab(page, 'preview'); for (const m of ['empty', 'drifted']) { await page.locator('[data-testid=plan-mode]').selectOption(m); await sweep(page, `plan-${m}`, rec); }
  // A rejected package and a rejected comparison, then recovery.
  await tab(page, 'packages'); await page.locator('[data-testid=file-tokens]').setInputFiles(dirs.components); await page.waitForTimeout(300);
  for (const t of ['overview', 'packages', 'diagnostics']) { await tab(page, t); await sweep(page, `rejected-package-${t}`, rec); }
  await load(page, 'tokens', dirs.tokens); await modeCompare(page); await loadNewer(page, 'components', dirs.components); await loadNewer(page, 'tokens', bump(dirs.tokens, 'badt'));
  assert.equal(await page.locator('[data-testid=plan-blocked]').count(), 1); await sweep(page, 'comparison-rejected', rec);
  await page.locator('[data-testid=goto-diagnostics]').click(); await page.locator('[data-testid=ctx-all]').click(); await sweep(page, 'diagnostics-both', rec);
  await tab(page, 'preview'); await loadNewer(page, 'tokens', dirs.tokens); assert.equal(await page.locator('[data-testid=plan-blocked]').count(), 0); await sweep(page, 'comparison-recovered', rec);
  const fails = rec.steps.flatMap(s => s.failures.map(f => ({ step: s.step, theme: s.theme, ...f })));
  if (OUT) fs.writeFileSync(path.join(OUT, `contrast-${REAL ? 'real' : 'synthetic'}.json`), JSON.stringify({ steps: rec.steps.map(({ failures, ...s }) => ({ ...s, failures: failures.length })), lowestPairs: Object.fromEntries(Object.entries(rec.pairs).map(([t, o]) => [t, Object.entries(o).sort((a, b) => a[1] - b[1]).slice(0, 12)])), failures: fails }, null, 1));
  assert.deepEqual(fails, [], 'every visible text/control pair meets WCAG AA (4.5:1 text, 3:1 large text and control boundaries)');
  assert.deepEqual(log.errors, []); assert.deepEqual(log.requests, []); await ctx.close();
});

test('VP-01: status colours are semantic, distinct, and never the only carrier of meaning', skip, async () => {
  const { page, ctx } = await open(); const col = (sel, prop = 'color') => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], prop);
  const hue = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return { r, g, b }; };
  await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
  const chipOf = async txt => hue(await page.locator('.slot-head .chip', { hasText: txt }).first().evaluate(e => getComputedStyle(e).color)); const okChip = await chipOf('Accepted');
  const okColour = hue(await col('.sel-status .st-good')); assert.match(await page.locator('.sel-status .st-good').first().textContent(), /Accepted/);
  await page.locator('[data-testid=file-tokens]').setInputFiles(dirs.components); await page.waitForTimeout(300);
  const badColour = hue(await col('.sel-status .st-bad')); assert.match(await page.locator('.sel-status .st-bad').first().textContent(), /Rejected/);
  assert.ok(badColour.r > badColour.g + 40, 'rejected is red-dominant'); assert.ok(okColour.g > okColour.r + 10, 'accepted is green-dominant');
  assert.notDeepEqual(badColour, okColour, 'rejected and accepted no longer share one colour');
  assert.ok((await chipOf('Rejected')).r > okChip.r && (await chipOf('Rejected')).g < okChip.g, 'the Rejected chip is not the Accepted green');
  await tab(page, 'overview'); const errCard = page.locator('.stat', { hasText: 'Errors' }).first(); assert.match(await errCard.getAttribute('class'), /t-bad/); assert.match(await errCard.textContent(), /Errors/);
  await tab(page, 'diagnostics'); assert.match(await page.locator('.stat', { hasText: 'Token package' }).getAttribute('class'), /t-bad/);
  await load(page, 'tokens', dirs.tokens); await tab(page, 'overview'); assert.doesNotMatch(await page.locator('.stat', { hasText: 'Errors' }).first().getAttribute('class'), /t-(bad|warn|good)/, 'zero errors carry no alarm colour');
  assert.match(await page.locator('.stat', { hasText: 'Warnings' }).first().getAttribute('class'), /^stat$/);
  // Plan counts: tone only where the count is non-zero and means something.
  await tab(page, 'preview'); await page.locator('[data-testid=plan-mode]').selectOption('drifted');
  const tone = async lbl => (await page.locator('[data-testid=plan-counts] .stat', { hasText: lbl }).getAttribute('class')); assert.match(await tone('Conflict'), /t-bad/); assert.match(await tone('Would update'), /t-info/); assert.match(await tone('Unchanged'), /t-good/);
  for (const [v, c] of await page.locator('[data-testid=plan-counts] .stat').evaluateAll(es => es.map(e => [e.querySelector('.stat-v').textContent, e.className]))) if (v === '0') assert.doesNotMatch(c, /t-/, 'a zero count carries no tone'); else assert.match(c, /t-/); assert.match(await tone('Unsupported'), /t-warn/); assert.doesNotMatch(await page.locator('[data-testid=plan-counts] .stat', { hasText: 'Unverified' }).getAttribute('class'), /t-bad|t-good/);
  assert.equal(await page.locator('[data-testid=readonly]').getAttribute('class'), 'chip info', 'READ-ONLY is information, not a success state'); await ctx.close();
});

const rowsOf = async (page, sel) => page.locator(sel).evaluateAll(els => { const rows = new Map(); for (const e of els) { const r = e.getBoundingClientRect(); const k = Math.round(r.top); rows.set(k, [...(rows.get(k) ?? []), r.width]); } return [...rows.values()]; });
for (const width of [640, 720, 800, 900, 1100, 1400]) {
  test(`VP-03/04/05: ${width}px wide: seven plan cards form balanced rows, nothing clips or overflows the window, tables behave`, skip, async () => {
    const { page, ctx } = await open(width, 760); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'preview'); await page.locator('[data-testid=plan-mode]').selectOption('drifted');
    const cards = '[data-testid=plan-counts] .stat'; assert.equal(await page.locator(cards).count(), 7, 'every count and label preserved');
    const rows = await rowsOf(page, cards); const lens = rows.map(r => r.length); const content = await page.locator('.main').evaluate(e => e.clientWidth - 32);
    if (content >= 800) assert.deepEqual(lens, [7], `one row at content width ${content}`); else assert.deepEqual(lens, [4, 3], `balanced 4+3 at content width ${content}`);
    for (const r of rows) assert.ok(Math.min(...r) >= 80, `no card narrower than 80px (${Math.min(...r)})`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no horizontal scrolling of the window');
    assert.deepEqual(await page.locator(`${cards} .stat-l, ${cards} .stat-v`).evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1 || parseFloat(getComputedStyle(e).fontSize) < 11).map(e => e.textContent)), [], 'no clipped or tiny text');
    // Spacing: cards in a grid and stacked controls never touch.
    const gap = await page.locator(cards).evaluateAll(els => { const a = els[0].getBoundingClientRect(), b = els[1].getBoundingClientRect(); return b.left - a.right; }); assert.ok(gap >= 8, `gap ${gap}`);
    // Table: sticky first column and header, independent scroll axes, hint only on real overflow.
    const box = page.locator('.scroll').first(); const overflow = await box.evaluate(e => e.scrollWidth > e.clientWidth + 2); await page.waitForTimeout(150);
    assert.equal(await page.locator('.scroll-hint').first().isVisible(), overflow, 'overflow guidance appears exactly when columns are hidden');
    if (overflow) {
      await box.evaluate(e => { e.scrollLeft = 160; }); await page.waitForTimeout(100); const m = await box.evaluate(e => { const f = e.querySelector('tbody td:first-child').getBoundingClientRect(), b = e.getBoundingClientRect(); return { dx: Math.abs(f.left - b.left), sl: e.scrollLeft, st: e.scrollTop }; });
      assert.ok(m.sl > 0 && m.dx <= 2, `first column stays at the left edge while scrolled sideways (${JSON.stringify(m)})`); assert.equal(m.st, 0, 'sideways scrolling does not move the rows');
    }
    await box.evaluate(e => { e.scrollTop = 40; }); const m2 = await box.evaluate(e => { const h = e.querySelector('thead th').getBoundingClientRect(), b = e.getBoundingClientRect(); return { dy: Math.abs(h.top - b.top), sl: e.scrollLeft, canY: e.scrollHeight > e.clientHeight }; });
    if (m2.canY) assert.ok(m2.dy <= 2, 'header stays at the top while rows scroll');
    if (OUT) await page.screenshot({ path: path.join(OUT, `plan-${width}.png`) });
    await ctx.close();
  });
}

test('VP-03: the five-, six- and four-card summaries also balance; the Diagnostics comparison view lays four cards out evenly', skip, async () => {
  for (const width of [640, 900, 1400]) {
    const { page, ctx } = await open(width, 760); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components);
    await tab(page, 'overview'); let rows = await rowsOf(page, '.grid.sg-6 .stat'); assert.equal(rows.flat().length, 6); assert.ok(rows.every(r => r.length === rows[0].length), `six overview cards in even rows (${JSON.stringify(rows.map(r => r.length))}) at ${width}`);
    await tab(page, 'tokens'); rows = await rowsOf(page, '.grid.sg-6 .stat'); assert.ok(rows.every(r => r.length === rows[0].length), 'six token cards even'); await tab(page, 'components'); rows = await rowsOf(page, '.grid.sg-5 .stat'); assert.equal(rows.flat().length, 5);
    assert.ok(rows.length === 1 || rows.every(r => r.length >= 2 || r[0] > 200), 'five component cards: no orphan'); await tab(page, 'diagnostics'); rows = await rowsOf(page, '.grid.sg-4 .stat'); assert.ok(rows.every(r => r.length === rows[0].length), 'four diagnostic cards even');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)); await ctx.close();
  }
});

test('VP-04: the Overview states each separate question once; spacing between comparison cards and the clear button is real', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'overview');
  assert.deepEqual(await page.locator('[data-status]').evaluateAll(e => e.map(x => x.dataset.status)), ['integrity', 'compatibility', 'evidence', 'readiness', 'figma', 'write'], 'the six questions stay distinct');
  const t = await page.locator('.main').textContent(); assert.equal((t.match(/read-only/gi) ?? []).length <= 5, true); assert.doesNotMatch(t, /Network\s*None/); assert.doesNotMatch(t, /Document access\s*Read-only/);
  await modeCompare(page); await loadNewer(page, 'components', dirs.components); await loadNewer(page, 'tokens', dirs.tokens);
  const sp = await page.evaluate(() => { const cards = [...document.querySelectorAll('[data-slot^=newer-]')].map(e => e.getBoundingClientRect()), btn = document.querySelector('[data-testid=clear-newer]').getBoundingClientRect(), banner = document.querySelector('[data-testid=plan-out] .note').getBoundingClientRect(); return { between: cards[1].left - cards[0].right, toButton: btn.top - Math.max(...cards.map(c => c.bottom)), toBanner: banner.top - btn.bottom }; });
  assert.ok(sp.between >= 12 && sp.toButton >= 10 && sp.toBanner >= 10, JSON.stringify(sp)); await ctx.close();
});

test('VP-05: long values stay inspectable (full value on selection, title on hover) and a comparison of identical exports shows a concise state when rows are hidden', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'tokens');
  const cell = page.locator('td.val').first(); const full = await cell.getAttribute('title'); assert.ok(full && full.length > 0); await page.locator('tr[data-id]').first().focus(); await page.keyboard.press('Enter');
  assert.ok((await page.locator('.detail').textContent()).includes(full), 'the full value is reachable by keyboard');
  await modeCompare(page); await loadNewer(page, 'components', dirs.components); await loadNewer(page, 'tokens', dirs.tokens);
  const total = await page.locator('[data-testid=plan-counts] .stat-v').allTextContents(); const n = total.map(Number).reduce((a, b) => a + b, 0);
  if (n >= 80) { assert.equal(await page.locator('[data-testid=plan-table]').count(), 0, 'no empty table'); assert.match(await page.locator('[data-testid=plan-out]').textContent(), /Nothing to change\. All \d+ entries are unchanged/); }
  else assert.equal(await page.locator('[data-testid=plan-table]').count(), 1);
  await ctx.close();
});
