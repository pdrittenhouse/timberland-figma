// DS04B1-R03: the comparison selection's findings are part of the diagnostics and the report, labelled by selection, never double-counted and
// never presented as an empty inventory. Runs on the synthetic golden packages always, and on the real Natural Rose packages when TIMBERLAND_REAL_DIR is set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, realEntries, REAL } from './helpers.mjs';

const dec = new TextDecoder(), enc = new TextEncoder();
const bump = es => es.map(e => { if (e.name !== 'manifest.json') return e; const m = JSON.parse(dec.decode(e.bytes)); m.contract.version = '99.0.0'; return { name: e.name, bytes: enc.encode(JSON.stringify(m, null, 2) + '\n') }; });
const ev = s => core.evaluateSession(s);
const sets = [['synthetic', () => baseSelection()]]; if (REAL) sets.push(['real', () => ({ tokens: realEntries('tokens'), components: realEntries('components-historical') })]);
const rep = (a, plan, b) => JSON.parse(core.reportText(a, plan, b));
const key = f => [f.selection, f.code, f.slot, f.subject, f.path].join('|');

for (const [label, make] of sets) {
  const s = make();
  test(`R03 ${label}: the Desktop sequence (valid earlier, valid newer components, newer tokens at contract 99.0.0) reports the newer errors under the newer selection`, () => {
    const a = ev(s), n = ev({ tokens: bump(s.tokens), components: s.components }); const plan = core.compareExports(a, n);
    assert.equal(plan.state, 'blocked'); assert.equal(plan.actions.length, 0); assert.deepEqual(plan.blocked.sides.map(x => x.side), ['newer']);
    const r = rep(a, plan, n);
    assert.equal(r.totals.errors, 0, 'the loaded packages stay clean'); assert.equal(r.findings.length, 0);
    assert.equal(r.comparison.status, 'blocked'); assert.deepEqual(r.comparison.blockedBy.map(x => x.selection), ['newer']);
    assert.equal(r.comparison.totals.errors, 3); assert.equal(r.totalsAllSelections.errors, 3);
    const codes = r.comparison.findings.filter(f => f.severity === 'error').map(f => f.code).sort();
    assert.deepEqual(codes, ['package.contract-disagreement', 'package.contract-unsupported-version', 'token.document-required']);
    assert.ok(r.comparison.findings.every(f => f.selection === 'newer'));
    assert.equal(r.comparison.packages.tokens.accepted, false); assert.equal(r.comparison.packages.components.accepted, false);
  });
  test(`R03 ${label}: earlier-only, newer-only and both rejected are each named, and no finding is counted twice`, () => {
    const good = ev(s), badT = () => ev({ tokens: bump(s.tokens), components: s.components }), badC = () => ev({ tokens: s.tokens, components: bump(s.components) });
    const cases = { 'newer only': [good, badT(), ['newer']], 'earlier only': [badC(), good, ['loaded']], 'both': [badC(), badT(), ['loaded', 'newer']] };
    for (const [name, [a, b, who]] of Object.entries(cases)) {
      const plan = core.compareExports(a, b); assert.equal(plan.state, 'blocked', name); assert.equal(plan.actions.length, 0, name);
      const r = rep(a, plan, b);
      assert.deepEqual([...new Set(r.comparison.blockedBy.map(x => x.selection))].sort(), who.slice().sort(), name);
      const loaded = r.findings, newer = r.comparison.findings;
      assert.equal(loaded.length, a.findings.length, name); assert.equal(newer.length, b.findings.length, name);
      assert.equal(r.totals.errors, a.errors, name); assert.equal(r.comparison.totals.errors, b.errors, name); assert.equal(r.totalsAllSelections.errors, a.errors + b.errors, name);
      assert.equal(r.totalsAllSelections.warnings, a.warnings + b.warnings, name);
      assert.equal(new Set([...loaded, ...newer].map(key)).size, loaded.length + newer.length, `${name}: the same finding is never listed under both selections`);
      assert.ok(loaded.every(f => f.selection === 'loaded') && newer.every(f => f.selection === 'newer'), name);
    }
  });
  test(`R03 ${label}: a valid comparison reports status "compared" with zero newer findings; without a comparison the section is null and /1 members are unchanged`, () => {
    const a = ev(s), b = ev(s); const plan = core.compareExports(a, b);
    const r = rep(a, plan, b); assert.equal(r.comparison.status, 'compared'); assert.equal(r.comparison.totals.errors, 0); assert.deepEqual(r.comparison.blockedBy, []); assert.equal(r.plan.state, 'ready');
    const solo = rep(a, null, null); assert.equal(solo.comparison, null); assert.equal(solo.totalsAllSelections.errors, a.errors);
    assert.equal(solo.format, 'timberland-plugin-validation-report/1'); assert.equal(solo.schemaRevision, 2);
    for (const k of ['readOnly', 'compatibility', 'compatibilityNote', 'identity', 'packages', 'inventory', 'totals', 'findings', 'plan']) assert.ok(k in solo, `/1 member ${k} kept`);
    const picked = rep(a, null, b); assert.equal(picked.comparison.status, 'selected', 'a newer selection without a plan is reported as selected, not compared');
  });
}
test('R03: report privacy holds for the comparison selection (file names that look like workstation paths are scrubbed)', () => {
  const s = baseSelection(); const n = { tokens: s.tokens.map(e => ({ ...e, name: e.name === 'manifest.json' ? e.name : '/Users/someone/private folder/' + e.name })), components: [] };
  const a = ev(s), b = ev(n); const text = core.reportText(a, core.compareExports(a, b), b);
  assert.doesNotMatch(text, /\/Users\/|\/private\/|\/home\/|C:\\/); assert.match(text, /"comparison"/);
});
test('R03: replacing the comparison selection changes the report; two evaluations of the same bytes are byte-identical (no clock)', () => {
  const s = baseSelection(); const a = ev(s);
  const bad = ev({ tokens: bump(s.tokens), components: s.components }), good = ev(s);
  assert.notEqual(core.reportText(a, core.compareExports(a, bad), bad), core.reportText(a, core.compareExports(a, good), good));
  assert.equal(core.reportText(a, core.compareExports(a, bad), bad), core.reportText(a, core.compareExports(a, ev({ tokens: bump(s.tokens), components: s.components })), ev({ tokens: bump(s.tokens), components: s.components })));
});
test('UI-04 core: property provenance comes from the reviewed mapping recipe: a child-slot hand-off for the label, fields for the rest, nothing for preview-only', () => {
  const inv = ev(baseSelection()).componentInventory; const b = inv.rows.find(r => r.slug === 'button'); const by = Object.fromEntries(b.properties.map(p => [p.id, p]));
  assert.equal(by.label.field, null); assert.equal(by.label.sources.length, 1); assert.equal(by.label.sources[0].kind, 'child');
  assert.equal(by.label.sources[0].slot, 'label'); assert.equal(by.label.sources[0].childName, 'Button Text'); assert.equal(by.label.sources[0].childBlock, 'acf/button-text');
  assert.equal(by.destination.sources[0].kind, 'field'); assert.equal(by.destination.sources[0].field, 'link'); assert.equal(by.destination.sources[0].subkey, 'url');
  assert.equal(by.newTab.sources[0].subkey, 'target'); assert.equal(by.state.sources.length, 0); assert.equal(by.state.previewOnly, true); assert.equal(by.dropdown.sources.length, 0);
});
