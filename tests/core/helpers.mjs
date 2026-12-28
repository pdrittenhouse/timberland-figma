// Shared test helpers. Tests run against dist/core.mjs: the SAME bundle (same aliases, same SHA-256 adapter) the plugin ships.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const core = await import(path.join(root, 'dist/core.mjs'));
export const GOLDEN = path.join(root, 'fixtures/golden');
const enc = new TextEncoder();
export const golden = () => {
  const read = d => Object.fromEntries(fs.readdirSync(path.join(GOLDEN, 'base', d)).sort().map(f => [f, fs.readFileSync(path.join(GOLDEN, 'base', d, f), 'utf8')]));
  return { base: { tokens: read('tokens'), components: read('components') }, cases: JSON.parse(fs.readFileSync(path.join(GOLDEN, 'cases.json'), 'utf8')).cases };
};
export const entriesOf = (files) => Object.entries(files).map(([name, text]) => ({ name, bytes: enc.encode(text) }));
export const baseSelection = () => { const g = golden(); return { tokens: entriesOf(g.base.tokens), components: entriesOf(g.base.components) }; };
export const REAL = process.env.TIMBERLAND_REAL_DIR || '';
export const realEntries = d => fs.readdirSync(path.join(REAL, d)).sort().map(n => ({ name: n, bytes: new Uint8Array(fs.readFileSync(path.join(REAL, d, n))) }));
