// DS04B1-R01 (independent review): a manifest whose contract identity is unsupported, malformed or in disagreement with its
// document must be rejected - never "full", never trusted ready counts, never an actionable plan. Run on the synthetic golden packages
// always, and on the real Natural Rose packages when TIMBERLAND_REAL_DIR is set (in-memory mutations; nothing is written).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, realEntries, REAL } from './helpers.mjs';

const dec = new TextDecoder(); const enc = new TextEncoder();
const editManifest = (entries, mutate) => entries.map(e => {
  if (e.name !== 'manifest.json') return e;
  const m = JSON.parse(dec.decode(e.bytes)); mutate(m); return { name: e.name, bytes: enc.encode(JSON.stringify(m, null, 2) + '\n') };
});
const VARIANTS = [
  ['unsupported major', m => { m.contract.version = '99.0.0'; }, 'package.contract-unsupported-version'],
  ['unsupported minor', m => { m.contract.version = '1.1.0'; }, 'package.contract-unsupported-version'],
  ['unsupported patch', m => { m.contract.version = '1.0.1'; }, 'package.contract-unsupported-version'],
  ['blank', m => { m.contract.version = ''; }, 'package.contract-malformed'],
  ['whitespace only', m => { m.contract.version = '   '; }, 'package.contract-malformed'],
  ['not semver', m => { m.contract.version = 'one'; }, 'package.contract-malformed'],
  ['v-prefixed', m => { m.contract.version = 'v1.0.0'; }, 'package.contract-malformed'],
  ['number', m => { m.contract.version = 1; }, 'package.contract-malformed'],
  ['null', m => { m.contract.version = null; }, 'package.contract-missing'],
  ['absent version', m => { delete m.contract.version; }, 'package.contract-missing'],
  ['absent contract', m => { delete m.contract; }, 'package.contract-missing'],
  ['wrong kind', m => { m.contract.kind = m.contract.kind === 'tokens' ? 'components' : 'tokens'; }, 'package.kind-mismatch'],
  ['exporter version removed', m => { delete m.exporter.version; }, 'package.exporter-metadata-missing'],
];
const sources = [['synthetic', () => baseSelection()]];
if (REAL) sources.push(['real', () => ({ tokens: realEntries('tokens'), components: realEntries('components-historical') })]);

for (const [label, make] of sources) for (const slot of ['tokens', 'components']) for (const [name, mutate, code] of VARIANTS) {
  test(`R01 ${label} ${slot} manifest: ${name} is rejected (${code})`, () => {
    const s = make(); const sel = { ...s, [slot]: editManifest(s[slot], mutate) };
    const r = core.evaluateSession(sel);
    assert.equal(r.compatibility, 'rejected');
    assert.ok(r.errors > 0);
    assert.equal(r[slot].accepted, false);
    assert.ok(r.findings.some(f => f.code === code && f.severity === 'error'), `${code} in ${[...new Set(r.findings.map(f => f.code))]}`);
    assert.equal(r.componentInventory, null, 'no trusted component counts from a rejected package');
    if (slot === 'tokens') assert.equal(r.tokenInventory, null);
    const plan = core.planApplication(r);
    assert.equal(plan.executable, false);
    assert.equal(plan.actions.length, 0, 'a rejected package yields no actionable plan');
  });
}

test('R01 positive controls: unmodified packages stay full; an exporter version different from the contract version is accepted', () => {
  for (const [, make] of sources) {
    const s = make(); const r = core.evaluateSession(s);
    assert.equal(r.compatibility, 'full'); assert.equal(r.errors, 0); assert.equal(r.componentInventory.counts.ready, 4);
    const both = { tokens: editManifest(s.tokens, m => { m.exporter.version = '7.3.2'; }), components: editManifest(s.components, m => { m.exporter.version = '7.3.2'; }) };
    const r2 = core.evaluateSession(both);
    assert.equal(r2.compatibility, 'full', 'exporter version and contract version are different things');
  }
});

test('R01 manifest/document disagreement: document version changed, manifest not (tokens)', () => {
  const s = baseSelection();
  const tokens = s.tokens.map(e => { if (e.name !== 'tokens.json') return e; const d = JSON.parse(dec.decode(e.bytes)); d.contract.version = '99.0.0'; return { name: e.name, bytes: enc.encode(JSON.stringify(d, null, 2) + '\n') }; });
  const r = core.evaluateSession({ ...s, tokens });
  assert.equal(r.compatibility, 'rejected');
});
