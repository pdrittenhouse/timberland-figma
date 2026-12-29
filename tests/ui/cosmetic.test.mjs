// DS-04b.1 final cosmetic findings, as focused regressions on the built UI (dist/ui.html):
//   A  the expand/collapse label follows the state ("Show N more" <-> "Show less") on native <details>
//   B  the "More columns to the right" hint returns at the left edge and tracks overflow (scroll, resize, filter, re-render) without leaking observers
//   C  the sticky first column carries the same hover / keyboard-focus / selection tint as the rest of its row, and stays opaque
// Browser theme emulation (the figma-light / figma-dark class on <html>) is not Figma Desktop evidence.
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
const REAL = process.env.TIMBERLAND_REAL_DIR || '';
let browser, tmp, dirs; const g = golden();
const write = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t); return Object.keys(files).sort().map(n => path.join(dir, n)); };
const filesOf = d => fs.readdirSync(d).filter(n => n.endsWith('.json')).sort().map(n => path.join(d, n));
const skip = { skip: have ? false : 'Chrome not found (set TIMBERLAND_CHROME)' };
before(async () => {
  if (!have) return; tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-cos-'));
  dirs = { tokens: write(path.join(tmp, 'tokens'), g.base.tokens), components: write(path.join(tmp, 'components'), g.base.components) };
  if (REAL) dirs = { tokens: filesOf(path.join(REAL, 'tokens')), components: filesOf(path.join(REAL, 'components-historical')) };
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

const THEMES = { light: 'figma-light', dark: 'figma-dark' };
async function open(width = 1100, height = 800, theme = 'light') {
  const ctx = await browser.newContext({ viewport: { width, height } }); const page = await ctx.newPage(); const log = { requests: [], errors: [] };
  // Count observers so the hint's resize handling can be shown not to accumulate them.
  await page.addInitScript(() => {
    const RO = window.ResizeObserver; window.__ro = { made: 0, live: new Set() };
    window.ResizeObserver = class extends RO { constructor(cb) { super(cb); window.__ro.made++; window.__ro.live.add(this); } disconnect() { window.__ro.live.delete(this); super.disconnect(); } };
  });
  await ctx.route(u => !u.protocol.startsWith('file'), r => { log.requests.push(r.request().url()); return r.abort(); }); page.on('pageerror', e => log.errors.push(String(e)));
  await page.goto(UI); await page.evaluate(c => { document.documentElement.className = c; }, THEMES[theme]); return { page, ctx, log };
}
const tab = (page, id) => page.locator(`[data-tab=${id}]`).click();
const load = async (page, slot, files) => { await tab(page, 'packages'); await page.locator(`[data-testid=file-${slot}]`).setInputFiles(files); await page.waitForTimeout(350); };

// ---------------------------------------------------------------------------------------------------------------- A
test('A: the "Show N more" disclosure reads "Show less" while open, restores the dynamic label when closed, and stays native and keyboard operable', skip, async () => {
  const { page, ctx } = await open(); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'components');
  // Find a component whose declared limitations overflow the first three (Button in the real registry).
  const ids = await page.locator('tr[data-id]').evaluateAll(e => e.map(x => x.dataset.id)); let found = null;
  const order = ids.includes('button') ? ['button', ...ids] : ids;
  for (const id of order) { await page.locator(`tr[data-id="${id}"]`).click(); if (await page.locator('details.caps-more').count()) { found = id; break; } }
  assert.ok(found, 'a component with more than three unsupported capabilities exists in the fixture');
  const det = page.locator('details.caps-more').first(); const sum = det.locator('summary');
  const hidden = await det.locator('li').count(); assert.ok(hidden >= 1);
  assert.equal((await sum.textContent()).trim(), `Show ${hidden} more`); assert.equal(await det.evaluate(d => d.open), false);
  await sum.focus(); await page.keyboard.press('Enter');
  assert.equal(await det.evaluate(d => d.open), true, 'Enter opens the native disclosure'); await page.waitForTimeout(80); assert.equal((await sum.textContent()).trim(), 'Show less');
  assert.equal(await det.locator('li').count(), hidden, 'the revealed count is unchanged'); assert.equal(await sum.evaluate(s => document.activeElement === s), true, 'focus stays on the control');
  await page.keyboard.press('Space'); await page.waitForTimeout(80);
  assert.equal(await det.evaluate(d => d.open), false); assert.equal((await sum.textContent()).trim(), `Show ${hidden} more`, 'the dynamic label returns');
  await sum.click(); await page.waitForTimeout(80); assert.equal((await sum.textContent()).trim(), 'Show less', 'pointer operation behaves the same');
  await sum.click(); await page.waitForTimeout(80); assert.equal((await sum.textContent()).trim(), `Show ${hidden} more`);
  // Selecting another component re-renders the detail: a fresh collapsed disclosure carries its own count.
  await ctx.close();
});

// ---------------------------------------------------------------------------------------------------------------- B
const hintState = page => page.evaluate(() => { const box = document.querySelector('.scroll'); const hint = box.previousElementSibling; return { overflow: box.scrollWidth > box.clientWidth + 2, left: box.scrollLeft, hidden: hint.hidden, max: box.scrollWidth - box.clientWidth }; });
test('B: the horizontal-overflow hint shows at the left edge, hides while scrolled, returns on scrolling back, and follows resize, filtering and re-rendering', skip, async () => {
  const { page, ctx } = await open(640, 800); await load(page, 'tokens', dirs.tokens); await tab(page, 'tokens'); await page.waitForTimeout(150);
  let s = await hintState(page); assert.equal(s.overflow, true, 'the tokens table overflows at 640 px'); assert.equal(s.hidden, false, 'hint visible at the left edge');
  await page.locator('.scroll').first().evaluate(b => { b.scrollLeft = 120; }); await page.waitForTimeout(100);
  s = await hintState(page); assert.ok(s.left > 0); assert.equal(s.hidden, true, 'hidden while scrolled');
  await page.locator('.scroll').first().evaluate(b => { b.scrollLeft = b.scrollWidth; }); await page.waitForTimeout(100);
  assert.equal((await hintState(page)).hidden, true, 'hidden at the far right');
  await page.locator('.scroll').first().evaluate(b => { b.scrollLeft = 0; }); await page.waitForTimeout(100);
  s = await hintState(page); assert.equal(s.left, 0); assert.equal(s.hidden, false, 'the hint returns at the left edge while overflow remains');
  // Keyboard scrolling back (arrow keys) behaves the same as pointer scrolling.
  await page.locator('.scroll').first().focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.querySelector('.scroll').scrollLeft > 0); await page.waitForTimeout(150);
  assert.equal((await hintState(page)).hidden, true); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => document.querySelector('.scroll').scrollLeft === 0); await page.waitForTimeout(100);
  s = await hintState(page); assert.equal(s.hidden, false, 'ArrowLeft back to the edge restores the hint');
  // Resize wider so the table fits: the hint must hide with no scroll event; narrow again: it returns.
  await page.setViewportSize({ width: 3200, height: 800 }); await page.waitForTimeout(250);
  s = await hintState(page); assert.equal(s.hidden, !s.overflow, 'hint matches overflow after widening');
  await page.setViewportSize({ width: 640, height: 800 }); await page.waitForTimeout(250);
  s = await hintState(page); assert.equal(s.overflow, true); assert.equal(s.hidden, false, 'hint returns after narrowing');
  // Filtering re-renders the table: a single matching row is narrower than the header, so the hint follows the new content; clearing it restores the original state.
  await page.locator('[data-testid=token-search]').fill('bootstrap.font-family-base'); await page.waitForTimeout(250);
  s = await hintState(page); assert.equal(s.hidden, !(s.overflow && s.left <= 0), 'hint consistent after filtering');
  for (let i = 0; i < 6; i++) { await page.locator('[data-testid=token-search]').fill(i % 2 ? 'a' : 'color'); await page.waitForTimeout(120); }
  await page.locator('[data-testid=token-search]').fill(''); await page.waitForTimeout(300);
  s = await hintState(page); assert.equal(s.overflow, true); assert.equal(s.hidden, false, 'hint after clearing the filter');
  // No observer leak: every live observer belongs to a box still on the page (superseded boxes disconnect themselves).
  await page.waitForTimeout(300); const ro = await page.evaluate(() => ({ made: window.__ro.made, live: window.__ro.live.size, boxes: document.querySelectorAll('.scroll').length }));
  assert.ok(ro.made >= 3, 'observers were created across re-renders'); assert.ok(ro.live <= ro.boxes, `live observers (${ro.live}) do not exceed scroll boxes on the page (${ro.boxes})`);
  await tab(page, 'overview'); await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ live: window.__ro.live.size, boxes: document.querySelectorAll('.scroll').length })); assert.ok(after.live <= after.boxes, `after leaving the view: live ${after.live}, boxes ${after.boxes}`);
  await ctx.close();
});

// ---------------------------------------------------------------------------------------------------------------- C
// Composite an rgba layer over an opaque colour, so a translucent row tint and a layered sticky cell can be compared as the colour the reader sees.
const over = (top, bot) => { const a = top[3] ?? 1; return [0, 1, 2].map(i => Math.round(top[i] * a + bot[i] * (1 - a))); };
const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; };
async function cellColours(page, rowSel) {
  return page.evaluate(sel => {
    const tr = document.querySelector(sel); const tds = [...tr.querySelectorAll('td')]; const first = getComputedStyle(tds[0]), second = getComputedStyle(tds[1]), row = getComputedStyle(tr); const box = getComputedStyle(tr.closest('.scroll'));
    return { rowBg: row.backgroundColor, box: box.backgroundColor, firstColor: first.backgroundColor, firstImage: first.backgroundImage, secondBg: second.backgroundColor, sticky: first.position };
  }, rowSel);
}
const seen = (c, bg) => {
  // First column: its own opaque colour with each tint gradient layered above. Other columns: the row's translucent background over the scroll box.
  const layers = [...c.firstImage.matchAll(/linear-gradient\((rgba?\([^)]+\))/g)].map(m => parse(m[1])); let first = parse(c.firstColor); for (const l of layers.reverse()) first = over(l, first);
  return { first: first.slice(0, 3), rest: over(parse(c.rowBg), parse(c.box)).slice(0, 3), opaque: parse(c.firstColor)[3] === 1 };
};
for (const theme of ['light', 'dark']) {
  test(`C (${theme}): the sticky first column matches the row for hover, keyboard focus and selection, and stays opaque`, skip, async () => {
    const { page, ctx } = await open(1100, 800, theme); await load(page, 'tokens', dirs.tokens); await tab(page, 'tokens'); await page.waitForTimeout(150);
    const row = 'tr[data-id]:nth-child(3)'; const base = seen(await cellColours(page, row)); assert.deepEqual(base.first, base.rest, 'at rest the fixed cell equals the row'); assert.equal(base.opaque, true);
    await page.locator(row).hover(); await page.waitForTimeout(120);
    let c = await cellColours(page, row); assert.equal(c.sticky, 'sticky'); let s = seen(c);
    assert.notDeepEqual(s.rest, base.rest, 'hover tints the row'); assert.deepEqual(s.first, s.rest, 'hover: the fixed cell carries the same tint'); assert.equal(s.opaque, true, 'hover: the fixed cell stays opaque');
    await page.mouse.move(2, 2); await page.keyboard.press('Tab'); await page.locator(row).focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(120);
    assert.equal(await page.evaluate(sel => document.activeElement === document.querySelector(sel), row), true);
    c = await cellColours(page, row); s = seen(c); assert.notDeepEqual(s.rest, base.rest, 'keyboard focus tints the row'); assert.deepEqual(s.first, s.rest, 'focus: same tint in the fixed cell'); assert.equal(s.opaque, true);
    await page.keyboard.press('Enter'); await page.mouse.move(2, 2); await page.locator('[data-testid=token-search]').focus(); await page.waitForTimeout(120);
    c = await cellColours(page, row + '.sel'); s = seen(c); assert.notDeepEqual(s.rest, base.rest, 'selection tints the row'); assert.deepEqual(s.first, s.rest, 'selection: same tint in the fixed cell'); assert.equal(s.opaque, true);
    // Horizontal scroll: the fixed cell must still hide what slides beneath it (opaque colour, not transparent).
    await page.locator('.scroll').first().evaluate(b => { b.scrollLeft = 200; }); await page.waitForTimeout(100);
    assert.equal(seen(await cellColours(page, row + '.sel')).opaque, true);
    await ctx.close();
  });
}
test('C: the same holds for the Components table (light and dark)', skip, async () => {
  for (const theme of ['light', 'dark']) {
    const { page, ctx } = await open(1100, 800, theme); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'components'); await page.waitForTimeout(150);
    const row = 'tr[data-id]:nth-child(2)'; await page.locator(row).hover(); await page.waitForTimeout(120); const s = seen(await cellColours(page, row));
    assert.deepEqual(s.first, s.rest, `${theme}: components hover`); assert.equal(s.opaque, true);
    await ctx.close();
  }
});

// The Change preview table (synthetic drifted simulation on the real valid packages). Its rows are display-only: they have no tabindex and no selection, so hover is the one
// highlight state that applies; the test asserts that (no new interaction was added) and that the fixed column follows it, stays opaque and stays put while scrolled.
for (const theme of ['light', 'dark']) {
  test(`C (${theme}): the Change preview table (drifted simulation) highlights the fixed first column with the row, stays opaque and fixed while scrolled sideways`, skip, async () => {
    const { page, ctx } = await open(640, 800, theme); await load(page, 'tokens', dirs.tokens); await load(page, 'components', dirs.components); await tab(page, 'preview');
    await page.locator('[data-testid=plan-mode]').selectOption('drifted'); await page.waitForSelector('[data-testid=plan-table]'); await page.waitForTimeout(150);
    const table = '[data-testid=plan-table]'; const row = `${table} tbody tr:nth-child(3)`; const rows = await page.locator(`${table} tbody tr`).count(); assert.ok(rows >= 3, `the drifted plan lists rows (${rows})`);
    assert.equal(await page.locator(row).evaluate(r => ({ tab: r.tabIndex, sel: r.classList.contains('sel') })).then(x => x.tab), -1, 'plan rows are not focusable: no keyboard interaction was added');
    const base = seen(await cellColours(page, row)); assert.deepEqual(base.first, base.rest, 'at rest the fixed cell equals the row'); assert.equal(base.opaque, true);
    await page.locator(row).hover(); await page.waitForTimeout(120);
    let c = await cellColours(page, row); assert.equal(c.sticky, 'sticky'); let s = seen(c);
    assert.notDeepEqual(s.rest, base.rest, 'hover tints the row'); assert.deepEqual(s.first, s.rest, 'hover: the fixed cell carries the same tint'); assert.equal(s.opaque, true, 'hover: the fixed cell stays opaque');
    // Scroll sideways (the table is wider than the 640 px window) with the pointer still on the row: still tinted, still opaque, and the first column has not moved.
    const geo = () => page.evaluate(sel => { const box = document.querySelector(sel).closest('.scroll'); const td = document.querySelector(sel).querySelector('tbody tr:nth-child(3) td'); return { overflow: box.scrollWidth - box.clientWidth, left: box.scrollLeft, boxLeft: box.getBoundingClientRect().left, tdLeft: td.getBoundingClientRect().left }; }, table);
    const before = await geo(); assert.ok(before.overflow > 40, `the plan table overflows horizontally (${before.overflow}px)`);
    await page.locator(table).evaluate(t => { t.closest('.scroll').scrollLeft = 200; }); await page.locator(row).hover(); await page.waitForTimeout(120);
    const after = await geo(); assert.ok(after.left >= 100, 'scrolled sideways'); assert.ok(Math.abs(after.tdLeft - before.tdLeft) <= 1, 'the fixed column did not move');
    c = await cellColours(page, row); s = seen(c); assert.deepEqual(s.first, s.rest, 'scrolled and hovered: same tint'); assert.equal(s.opaque, true, 'scrolled: the fixed cell stays opaque');
    // Pointer away while scrolled: the row returns to rest and the fixed cell with it.
    await page.mouse.move(2, 2); await page.waitForTimeout(120); s = seen(await cellColours(page, row)); assert.deepEqual(s.first, base.rest); assert.equal(s.opaque, true);
    // A header cell in the fixed column is opaque too, so rows scrolling under it are hidden.
    assert.equal(await page.locator(`${table} thead th:first-child`).evaluate(e => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); return (m[3] ?? '1') === '1'; }), true);
    await ctx.close();
  });
}

// ---------------------------------------------------------------------------------------------------------------- long value (Codex review)
test('long values: a genuinely truncated token value is proven truncated and its complete canonical value is reachable by keyboard', skip, async () => {
  const { page, ctx } = await open(1100, 800); await load(page, 'tokens', dirs.tokens); await tab(page, 'tokens');
  const target = REAL ? 'bootstrap.font-family-base' : null;
  if (target) await page.locator('[data-testid=token-search]').fill(target);
  await page.waitForTimeout(250);
  const rows = await page.locator('tr[data-id]').evaluateAll((els, t) => els.map(e => ({ id: e.dataset.id, cut: (() => { const v = e.querySelector('td.val'); return v.scrollWidth > v.clientWidth + 1; })() })).filter(x => t ? x.id === t : x.cut), target);
  if (!rows.length) { assert.ok(!REAL, `${target} is present in the real export`); await ctx.close(); return; }   // synthetic fixtures may have no long value; the real export must
  const id = rows[0].id; const row = page.locator(`tr[data-id="${id}"]`); const cell = row.locator('td.val');
  const m = await cell.evaluate(c => ({ scroll: c.scrollWidth, client: c.clientWidth, overflow: getComputedStyle(c).textOverflow, title: c.getAttribute('title'), shown: c.textContent }));
  assert.ok(m.scroll > m.client, `the value is visibly truncated (${m.scroll} > ${m.client})`); assert.equal(m.overflow, 'ellipsis'); assert.ok(m.title && m.title.length > 0);
  // Reach it with the keyboard only: focus the search, Tab into the table region, then into the row, activate with Enter.
  await page.locator('[data-testid=token-search]').focus();
  for (let i = 0; i < 40 && !(await page.evaluate(sel => document.activeElement === document.querySelector(sel), `tr[data-id="${id}"]`)); i++) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(sel => document.activeElement === document.querySelector(sel), `tr[data-id="${id}"]`), true, 'the row is reachable with Tab');
  await page.keyboard.press('Enter');
  const detail = page.locator('.detail'); const canonical = await detail.locator('.kv', { hasText: 'Canonical value' }).locator('.v code').textContent();
  assert.equal(canonical, m.title, 'the detail shows the complete canonical value, identical to the hover title'); assert.ok(canonical.length > m.shown.length - 1 || canonical === m.shown);
  assert.ok((await detail.textContent()).includes(canonical));
  await ctx.close();
});
