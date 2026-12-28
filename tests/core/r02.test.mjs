// DS04B1-R02 (independent review): a rejected session can never be one side of a comparison. Run against the compiled core (dist/core.mjs),
// on synthetic packages always and on the real Natural Rose packages when TIMBERLAND_REAL_DIR is set (in-memory mutations only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, realEntries, REAL } from './helpers.mjs';

const dec = new TextDecoder(), enc = new TextEncoder();
const bump = es => es.map(e => { if (e.name !== 'manifest.json') return e; const m = JSON.parse(dec.decode(e.bytes)); m.contract.version = '99.0.0'; return { name: e.name, bytes: enc.encode(JSON.stringify(m, null, 2) + '\n') }; });
const ev = s => core.evaluateSession(s);
const zero = p => { assert.equal(p.actions.length, 0, 'no entries'); for (const k of ['would-create', 'would-update', 'unchanged', 'conflict', 'unsupported', 'blocked', 'unverified']) assert.equal(p.counts[k], 0, k); assert.equal(p.state, 'blocked'); assert.equal(p.basis, 'blocked'); assert.equal(p.executable, false); };
const sets = [['synthetic', () => baseSelection()]]; if (REAL) sets.push(['real', () => ({ tokens: realEntries('tokens'), components: realEntries('components-historical') })]);

for (const [label, make] of sets) {
  const s = make(); const good = () => ev(s);
  const rejected = { 'token package': () => ev({ ...s, tokens: bump(s.tokens) }), 'component package': () => ev({ ...s, components: bump(s.components) }) };
  for (const [what, bad] of Object.entries(rejected)) {
    test(`R02 ${label}: rejected ${what} on the newer side blocks the comparison and names the newer selection`, () => {
      const p = core.compareExports(good(), bad()); zero(p); assert.equal(p.blocked.reason, 'rejected-package'); assert.deepEqual(p.blocked.sides.map(x => x.side), ['newer']);
      assert.ok(p.blocked.sides[0].slots.length >= 1); assert.match(p.banner, /newer selection/); assert.doesNotMatch(p.banner, /earlier selection/);
    });
    test(`R02 ${label}: rejected ${what} on the earlier side blocks the comparison (no would-create) and names the earlier selection`, () => {
      const p = core.compareExports(bad(), good()); zero(p); assert.deepEqual(p.blocked.sides.map(x => x.side), ['earlier']); assert.match(p.banner, /earlier selection/);
    });
  }
  test(`R02 ${label}: both sessions rejected -> both named; diagnostics survive in the session`, () => {
    const a = rejected['token package'](), b = rejected['component package'](); const p = core.compareExports(a, b); zero(p); assert.deepEqual(p.blocked.sides.map(x => x.side), ['earlier', 'newer']);
    assert.ok(a.findings.some(f => f.code === 'package.contract-unsupported-version')); assert.ok(b.findings.some(f => f.code === 'package.contract-unsupported-version'));
  });
  test(`R02 ${label}: the same blocked behaviour holds for planApplication (selection), distinct from an empty destination`, () => {
    const p = core.planApplication(rejected['component package']()); zero(p); assert.equal(p.blocked.sides[0].side, 'selection');
    assert.notEqual(core.planApplication(good(), { synthetic: true, label: 'empty', tokens: {}, components: {} }).state, 'blocked');
  });
}

test('R02 missing input: nothing loaded on either or one side is blocked as nothing-to-compare, never "everything removed or created"', () => {
  const full = ev(baseSelection()), none = ev(core.emptySelection());
  for (const [a, b] of [[none, none], [full, none], [none, full]]) { const p = core.compareExports(a, b); zero(p); assert.equal(p.blocked.reason, 'nothing-to-compare'); }
});
test('R02 partial selections compare only equivalent accepted scopes; an omitted package implies no creation or removal', () => {
  const s = baseSelection(); const full = ev(s), tokOnly = ev({ tokens: s.tokens, components: [] });
  let p = core.compareExports(full, tokOnly);
  assert.equal(p.state, 'ready'); assert.deepEqual(p.scope, { tokens: 'compared', components: 'not-compared' });
  assert.ok(p.actions.every(a => a.kind === 'token'), 'no component entry'); assert.ok(p.actions.every(a => a.action === 'unchanged')); assert.match(p.notes.join(' '), /components package is present only in the earlier selection/);
  p = core.compareExports(tokOnly, full); assert.equal(p.counts['would-create'], 0, 'newly present components are not "created"'); assert.ok(p.actions.every(a => a.kind === 'token'));
  p = core.compareExports(tokOnly, tokOnly); assert.equal(p.state, 'ready'); assert.ok(p.actions.length > 0); assert.ok(p.actions.every(a => a.action === 'unchanged'));
});
test('R02 components without token evidence: rejected by the package rules when any component is ready (no baseline), so the comparison is blocked', () => {
  const s = baseSelection(); const noTok = ev({ tokens: [], components: s.components }); assert.equal(noTok.compatibility, 'rejected');
  zero(core.compareExports(ev(s), noTok));
});
test('R02 valid identical exports are a no-op; valid changed exports still produce a plan (positive controls)', () => {
  const a = ev(baseSelection()), b = structuredClone(a);
  let p = core.compareExports(a, ev(baseSelection())); assert.equal(p.state, 'ready'); assert.ok(p.actions.length > 0); assert.ok(p.actions.every(x => x.action === 'unchanged')); assert.deepEqual(p.scope, { tokens: 'compared', components: 'compared' });
  const lit = b.tokenInventory.rows.find(r => r.origin === 'literal' && r.type === 'color' && r.supported); lit.value = '#123456';
  p = core.compareExports(a, b); assert.equal(p.counts['would-update'], 1); assert.equal(p.actions.find(x => x.action === 'would-update').logicalId, lit.id);
});
test('R02 legitimate empty inventories compare (zero rows is not a rejection and not a blocked state)', () => {
  const a = ev(baseSelection()); const empty = structuredClone(a); empty.tokenInventory.rows = []; empty.tokenInventory.total = 0; empty.componentInventory.rows = []; empty.componentInventory.total = 0;
  const p = core.compareExports(empty, empty); assert.equal(p.state, 'ready'); assert.equal(p.actions.length, 0); assert.deepEqual(p.scope, { tokens: 'compared', components: 'compared' });
  const q = core.compareExports(empty, a); assert.equal(q.state, 'ready'); assert.ok(q.counts['would-create'] > 0, 'a real addition against a genuinely empty accepted inventory is reported');
});
test('R02 the validation report carries the blocked state and no actions', () => {
  const s = baseSelection(); const bad = ev({ ...s, tokens: bump(s.tokens) }); const p = core.compareExports(ev(s), bad);
  const r = JSON.parse(core.reportText(bad, p)); assert.equal(r.plan.state, 'blocked'); assert.equal(r.plan.blocked.reason, 'rejected-package'); assert.equal(r.plan.counts['would-create'], 0);
});
