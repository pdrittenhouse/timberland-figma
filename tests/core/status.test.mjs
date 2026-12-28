// The six status concepts stay separate: integrity, compatibility, runtime-evidence freshness, readiness, Figma availability, write availability.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, realEntries, REAL } from './helpers.mjs';

const by = rows => Object.fromEntries(rows.map(r => [r.id, r]));
const ids = ['integrity', 'compatibility', 'evidence', 'readiness', 'figma', 'write'];

test('status: always six rows in a fixed order; Figma and write availability never claim anything', () => {
  for (const sel of [core.emptySelection(), baseSelection()]) {
    const rows = core.statusRows(core.evaluateSession(sel)); assert.deepEqual(rows.map(r => r.id), ids);
    const m = by(rows); assert.match(m.figma.value, /Nothing from this project exists in Figma yet/); assert.match(m.write.value, /Unavailable/); assert.equal(m.write.kind, 'muted');
  }
});
test('status: empty -> everything muted/not assessed', () => {
  const m = by(core.statusRows(core.evaluateSession(core.emptySelection())));
  assert.equal(m.integrity.kind, 'muted'); assert.equal(m.compatibility.kind, 'muted'); assert.match(m.evidence.value, /Not assessed/); assert.match(m.readiness.value, /Not assessed/);
});
test('status: full synthetic packages -> good integrity and compatibility, evidence supports ready entries, readiness counted', () => {
  const m = by(core.statusRows(core.evaluateSession(baseSelection())));
  assert.equal(m.integrity.kind, 'good'); assert.equal(m.compatibility.kind, 'good'); assert.match(m.evidence.value, /4 ready entries are supported by recorded framework runtime evidence/); assert.match(m.readiness.value, /^4 ready/);
  assert.match(m.integrity.detail, /unsupported|Files match/);
});
test('status: token-only inspection -> components not assessed, compatibility informational', () => {
  const s = baseSelection(); const m = by(core.statusRows(core.evaluateSession({ tokens: s.tokens, components: [] })));
  assert.equal(m.compatibility.kind, 'info'); assert.match(m.evidence.value, /Not assessed/); assert.match(m.integrity.value, /Components: not loaded/);
});
test('status: components without token evidence are not trusted (rejected), and the integrity row says which package', () => {
  const s = baseSelection(); const m = by(core.statusRows(core.evaluateSession({ tokens: [], components: s.components })));
  assert.equal(m.integrity.kind, 'bad'); assert.match(m.integrity.value, /Components: REJECTED/); assert.match(m.integrity.value, /Tokens: not loaded/); assert.match(m.evidence.value, /Not assessed/);
});
test('status: rejected package -> compatibility not established, no readiness figures', () => {
  const s = baseSelection(); const bad = s.tokens.map(e => e.name === 'manifest.json' ? { ...e, bytes: new TextEncoder().encode(new TextDecoder().decode(e.bytes).replace('"1.0.0"', '"99.0.0"')) } : e);
  const m = by(core.statusRows(core.evaluateSession({ tokens: bad, components: s.components })));
  assert.equal(m.integrity.kind, 'bad'); assert.equal(m.compatibility.kind, 'bad'); assert.match(m.readiness.value, /Not assessed/);
});
test('status: stale runtime evidence is a freshness issue, worded apart from token validity (synthetic inventory)', () => {
  const base = core.evaluateSession(baseSelection());
  const rows = base.componentInventory.rows.map((r, i) => i < 4 ? { ...r, state: 'blocked', runtimeEvidence: { state: 'rejected', id: null, why: ['source revisions differ from the declared revisions'] } } : r);
  const counts = { ...base.componentInventory.counts, ready: 0, blocked: 4 };
  const m = by(core.statusRows({ ...base, componentInventory: { ...base.componentInventory, rows, counts } }));
  assert.equal(m.evidence.kind, 'warn'); assert.match(m.evidence.value, /4 reviewed mappings need refreshed runtime verification/); assert.match(m.evidence.detail, /says nothing about the token data, which is valid/);
  assert.match(m.readiness.value, /^0 ready · 4 blocked/); assert.equal(m.compatibility.kind, 'good'); assert.equal(m.integrity.kind, 'good');
});
const opts = { skip: REAL ? false : 'TIMBERLAND_REAL_DIR not set' };
test('status on the real Natural Rose packages: historical -> 4 ready under historical evidence; stale revision -> 4 mappings need refreshed verification, compatible, 0 ready', opts, () => {
  const t = realEntries('tokens');
  const h = by(core.statusRows(core.evaluateSession({ tokens: t, components: realEntries('components-historical') })));
  assert.match(h.evidence.value, /4 ready entries/); assert.match(h.readiness.value, /^4 ready · 0 blocked · 44 need mapping · 3 design-only \(of 51\)/); assert.equal(h.compatibility.kind, 'good');
  const s = by(core.statusRows(core.evaluateSession({ tokens: t, components: realEntries('components-stale-revision') })));
  assert.equal(s.compatibility.kind, 'good'); assert.equal(s.integrity.kind, 'good'); assert.match(s.evidence.value, /4 reviewed mappings need refreshed runtime verification/); assert.match(s.readiness.value, /^0 ready · 4 blocked · 44 need mapping · 3 design-only/);
});
