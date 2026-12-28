#!/usr/bin/env node
// Screenshots of the built UI, for review. Writes PNGs to <out>. Offline; needs Chrome.
//   node tools/screenshots.mjs --tokens <dir> --components <dir> --out <dir> [--name <prefix>]
// Real project exports and their screenshots stay LOCAL: point --out outside the repository.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : undefined; };
const tokens = arg('tokens'), components = arg('components'), out = arg('out'), name = arg('name') ?? 'shot';
if (!tokens || !components || !out) { console.error('usage: screenshots.mjs --tokens <dir> --components <dir> --out <dir> [--name <prefix>]'); process.exit(2); }
const files = d => fs.readdirSync(d).sort().map(f => path.join(d, f));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.TIMBERLAND_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1 })).newPage();
const requests = []; await page.route(u => !u.protocol.startsWith('file'), r => { requests.push(r.request().url()); return r.abort(); });
await page.goto(pathToFileURL(path.join(root, 'dist/ui.html')).href);
const snap = async n => page.screenshot({ path: path.join(out, `${name}-${n}.png`) });
const tab = id => page.locator(`[data-tab=${id}]`).click();
await snap('01-overview-empty');
await tab('packages'); await page.locator('[data-testid=file-tokens]').setInputFiles(files(tokens)); await page.locator('[data-testid=file-components]').setInputFiles(files(components)); await page.waitForTimeout(900);
await snap('02-packages'); await tab('overview'); await snap('03-overview');
await tab('tokens'); await snap('04-tokens'); await page.locator('[data-testid=token-unsupported]').check(); await page.locator('tr.unsup').first().click(); await snap('05-tokens-unsupported'); await page.locator('[data-testid=token-unsupported]').uncheck();
await page.locator('[data-testid=token-search]').fill('color.'); await page.locator('tr[data-id]').first().click(); await snap('06-tokens-colour');
await tab('components'); await page.locator('[data-testid=open-button]').click(); await snap('07-components-button'); await page.locator('[data-testid=open-accordion]').click(); await snap('08-components-accordion');
await tab('diagnostics'); await snap('09-diagnostics');
await tab('preview'); await snap('10-preview-no-destination'); await page.locator('[data-testid=plan-mode]').selectOption('matching'); await snap('11-preview-simulated-matching'); await page.locator('[data-testid=plan-mode]').selectOption('drifted'); await snap('12-preview-simulated-drifted');
await browser.close(); console.log(`${name}: screenshots written; network requests attempted: ${requests.length}`);
