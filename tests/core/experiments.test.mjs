import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';
import { gates, newRecord, checkRecord } from '../../tools/experiments/record.mjs';
import { render } from '../../tools/experiments/render-cards.mjs';

const d = gates();
test('the nine gates are present in the required order, plus G-THEME, each with owner steps, measurements, acceptance and failure consequence', () => {
  assert.deepEqual(d.gates.map(g => g.title).slice(0, 9), ['Structured variable interchange', 'Genuine before-and-after instance rename', 'Duplicate frame behaviour', 'Detachment versus inaccessible identity', 'Library republish', 'Main component rename and republish', 'Variant changes', 'Component restructure', 'Nested override attribution']);
  assert.deepEqual(d.gates.map(g => g.order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); assert.equal(d.gates[9].id, 'G-THEME');
  for (const g of d.gates) { assert.ok(g.ownerSteps.length && g.measurements.length && g.acceptance && g.ifItFails && g.blocks.length, g.id); assert.ok(g.ownerSteps.every(s => s.desktop === true), g.id + ' desktop'); assert.equal(new Set(g.measurements).size, g.measurements.length); }
  assert.deepEqual(d.gates.slice(0, 9).map(g => g.legacyId), ['G9', 'G1', 'G7', 'G8', 'G3', 'G2', 'G5', 'G4', 'G6']);
});
test('no gate is pre-classified: every fresh record is not-run with null measurements, and the cards say NOT RUN', () => {
  for (const g of d.gates) { const r = newRecord(g.id); assert.equal(r.status, 'not-run'); assert.ok(Object.values(r.measurements).every(m => m.value === null)); assert.deepEqual(checkRecord(r), []); }
  assert.match(render(), /Status of every gate: NOT RUN/);
});
test('a gate cannot be classified passed or failed without observed measurements (mutations)', () => {
  const r = newRecord('E2'); r.status = 'passed'; assert.ok(checkRecord(r).some(p => /requires every measurement/.test(p)));
  r.status = 'failed'; assert.ok(checkRecord(r).length > 0);
  for (const k of Object.keys(r.measurements)) r.measurements[k] = { value: 'x', method: 'owner-observation', note: '' };
  r.status = 'passed'; assert.ok(checkRecord(r).some(p => /observedOn/.test(p)) && checkRecord(r).some(p => /figmaDesktopVersion/.test(p)));
  r.observedOn = '2027-01-02'; r.environment.figmaDesktopVersion = '1.0'; assert.deepEqual(checkRecord(r), []);
  r.measurements.nodeIdAfter.method = 'guess'; assert.ok(checkRecord(r).length > 0); r.measurements.nodeIdAfter.method = 'owner-observation';
  r.status = 'not-run'; assert.ok(checkRecord(r).some(p => /not-run but measurements/.test(p)));
  const e = newRecord('E1'); e.status = 'inconclusive'; assert.ok(checkRecord(e).length > 0);
  const c = newRecord('E1'); c.measurements.extra = { value: 1 }; assert.ok(checkRecord(c).some(p => /not defined/.test(p)));
  const t = newRecord('E1'); t.environment.plan = 'figd_abcdef'; assert.ok(checkRecord(t).some(p => /credentials/.test(p)));
});
test('owner cards are generated from the data and current; they request no credentials, file key or plugin id', () => {
  const md = fs.readFileSync(path.join(root, 'docs/experiments/owner-cards.md'), 'utf8'); assert.equal(md, render());
  assert.match(md, /No credentials are needed/); assert.ok(!/figd_|[A-Za-z0-9]{22}\/|api key/i.test(md));
});
test('synthetic themes are entirely synthetic, have two modes, use Figma default fonts, and carry no real brand values', () => {
  const t = JSON.parse(fs.readFileSync(path.join(root, 'fixtures/experiments/synthetic-themes.json'), 'utf8'));
  assert.equal(t.synthetic, true); assert.deepEqual(t.modes, ['Synthetic Alder', 'Synthetic Birch']);
  for (const v of t.variables) { assert.deepEqual(Object.keys(v.values), t.modes, v.name); }
  const fonts = t.variables.find(v => v.name === 'semantic.font-body').values; assert.deepEqual(Object.values(fonts), ['Inter', 'Roboto Mono']);
  const colours = t.variables.filter(v => v.type === 'COLOR').flatMap(v => Object.values(v.values)); assert.equal(new Set(colours).size, colours.length);
  // The Natural Rose colour values are checked against these locally (see DS04B1-EXPERIMENT-PREPARATION.md); the repository holds none of them.
});
test('G-THEME covers every investigation item the assignment names', () => {
  const g = d.gates.find(x => x.id === 'G-THEME'); const text = JSON.stringify(g).toLowerCase();
  for (const w of ['mode', 'collection', 'isolation', 'publish', 'alias', 'font', 'override', 'fallback', 'two libraries']) assert.ok(text.includes(w), w);
  for (const m of ['modeLimitObserved', 'aliasFollowsMode', 'overrideSurvivesModeSwitch', 'libraryRepublishNeededForSwitch', 'twoLibrariesSameNamesUsable', 'libraryCollectionDependenciesNotes', 'projectIsolationNotes', 'fontAvailabilityNotes']) assert.ok(g.measurements.includes(m), m);
});
