// First real project inspection. Runs only when TIMBERLAND_REAL_DIR points at a local directory holding
//   tokens/  components-historical/  components-stale-revision/
// (Natural Rose exports; kept OUTSIDE the repository and never committed). Skipped otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { core, REAL, realEntries } from './helpers.mjs';

const opts = { skip: REAL ? false : 'TIMBERLAND_REAL_DIR not set (real project exports are local only)' };
const treeHash = dirs => { const h = createHash('sha256'); for (const d of dirs) for (const f of fs.readdirSync(path.join(REAL, d)).sort()) { h.update(d + '/' + f + '\0'); h.update(fs.readFileSync(path.join(REAL, d, f))); } return h.digest('hex'); };
const ALL = ['tokens', 'components-historical', 'components-stale-revision'];

test('token inventory: 221 tokens, 39 colour slots with 24 distinct values, 14 aliases, 14 derived, 5 unsupported, 0 unresolved; digests preserved', opts, () => {
  const r = core.evaluateSession({ tokens: realEntries('tokens'), components: [] });
  assert.equal(r.tokens.accepted, true); assert.equal(r.compatibility, 'tokens-only'); const i = r.tokenInventory;
  assert.deepEqual([i.total, i.colorSlots, i.distinctColorSlotValues, i.aliases, i.derived, i.unsupported, i.unresolved], [221, 39, 24, 14, 14, 5, 0]);
  assert.equal(r.identity.tokenContentDigest, 'sha256:1ab3082e381d627c6e62231c21de65ee0dcc35e0d35fa40a2207b45a3d320af4');
  assert.equal(r.identity.tokenDocumentDigest, 'sha256:0717372f0669b99692b59ed29aedc883dc01cccfb773b0269d0bd0d8a2da5b69');
  assert.deepEqual(i.byTier, { child: 47, framework: 79, parent: 95 }); assert.equal(i.rows.filter(t => t.id.startsWith('button.')).length, 60); assert.equal(i.defaultMode, 'default');
  assert.deepEqual(i.rows.filter(t => !t.supported).map(t => t.id), ['preset.font-size.extralarge', 'preset.font-size.huge', 'preset.font-size.medium', 'preset.font-size.regular', 'preset.font-size.small']);
  for (const t of i.rows.filter(t => !t.supported)) { assert.equal(t.preview.kind, 'none'); assert.ok(t.expression.includes('calc(') || t.expression.length); }
});
test('historical evidence: 51 components - 4 ready, 3 design-only, 44 needs-mapping, 0 blocked; full compatibility with the token export', opts, () => {
  const r = core.evaluateSession({ tokens: realEntries('tokens'), components: realEntries('components-historical') });
  assert.equal(r.errors, 0); assert.equal(r.warnings, 0); assert.equal(r.compatibility, 'full'); const c = r.componentInventory;
  assert.equal(c.total, 51); assert.deepEqual(c.counts, { ready: 4, 'design-only': 3, blocked: 0, 'needs-mapping': 44 });
  assert.deepEqual(c.rows.filter(x => x.state === 'ready').map(x => x.slug).sort(), ['accordion', 'accordion-item', 'button', 'button-text']);
  assert.deepEqual(c.rows.filter(x => x.state === 'design-only').map(x => x.slug).sort(), ['regional-content', 'regional-variable', 'regional-version']);
  assert.match(c.evidenceNote, /accepted for the DECLARED revisions/); assert.ok(c.revisions.every(x => x.declaration));
  const b = c.rows.find(x => x.slug === 'button'); assert.deepEqual(b.tokenDependencies.map(d => d.token), ['button.bg', 'button.bg-hover']); assert.ok(b.tokenDependencies.every(d => d.status === 'present'));
  assert.deepEqual(b.requiredChildren, ['timberland/block/button-text']); assert.ok(b.previewOnlyProperties.includes('state')); assert.ok(b.unsupportedCapabilities.includes('dropdown'));
  const a = c.rows.find(x => x.slug === 'accordion'); assert.deepEqual(a.requiredChildren, ['timberland/block/accordion-item']); assert.equal(a.slots[0].min, 1);
  assert.equal(r.identity.componentsDigest, 'sha256:a598c7065bfc74b415a2cf5757c2ddb8f977ee8863c8541b48416981ef8932ba');
});
test('package generated against the published revision without refreshed evidence: 51 components, 0 ready, 3 design-only, 48 needs-mapping (4 of them withheld/blocked)', opts, () => {
  const r = core.evaluateSession({ tokens: realEntries('tokens'), components: realEntries('components-stale-revision') });
  assert.equal(r.errors, 0); const c = r.componentInventory;
  assert.equal(c.total, 51); assert.equal(c.counts.ready, 0); assert.equal(c.counts['design-only'], 3); assert.equal(c.counts.blocked + c.counts['needs-mapping'], 48); assert.equal(c.counts.blocked, 4);
  assert.deepEqual(c.rows.filter(x => x.state === 'blocked').map(x => x.slug).sort(), ['accordion', 'accordion-item', 'button', 'button-text']);
  assert.match(c.evidenceNote, /REJECTED for the declared revisions/); assert.match(c.evidenceNote, /never relabelled/);
  const b = c.rows.find(x => x.slug === 'button'); assert.equal(b.runtimeEvidence.state, 'rejected'); assert.ok(b.blockers.length > 0); assert.equal(b.flags.runtimeVerified, false); assert.equal(b.flags.ready, false);
  assert.ok(c.rows.every(x => !x.flags.ready && !x.flags.runtimeVerified));
});
test('the two configurations are distinguishable by the plugin (different components digests and evidence notes) and neither package is modified by inspecting it', opts, () => {
  const before = treeHash(ALL);
  const h = core.evaluateSession({ tokens: realEntries('tokens'), components: realEntries('components-historical') }), s = core.evaluateSession({ tokens: realEntries('tokens'), components: realEntries('components-stale-revision') });
  assert.notEqual(h.identity.componentsDigest, s.identity.componentsDigest); assert.notEqual(h.componentInventory.evidenceNote, s.componentInventory.evidenceNote);
  const plan = core.planApplication(h); const planS = core.planApplication(s);
  assert.ok(plan.actions.filter(a => a.kind === 'component' && a.reasonCode === 'component.destination-unknown').length === 4); assert.ok(planS.actions.filter(a => a.kind === 'component' && a.reasonCode === 'component.destination-unknown').length === 0);
  const cmp = core.compareExports(h, s); const codes = new Set(cmp.actions.map(a => a.reasonCode)); assert.ok(codes.has('component.readiness-changed')); assert.ok(codes.has('component.runtime-evidence-unverified'));
  assert.equal(treeHash(ALL), before, 'inspection left every package byte-identical');
});
test('real packages with the DS04A-R05 attack (dependency diagnostics removed, hashes recomputed) are rejected', opts, () => {
  const comps = realEntries('components-historical'); const dg = JSON.parse(new TextDecoder().decode(comps.find(e => e.name === 'diagnostics.json').bytes));
  delete dg.components['timberland/block/button'].tokenDependencies;
  const enc = new TextEncoder(); const text = JSON.stringify(dg, null, 2) + '\n'; const man = JSON.parse(new TextDecoder().decode(comps.find(e => e.name === 'manifest.json').bytes));
  man.files['diagnostics.json'] = core.digestOfText(text);
  const mutated = comps.map(e => e.name === 'diagnostics.json' ? { name: e.name, bytes: enc.encode(text) } : e.name === 'manifest.json' ? { name: e.name, bytes: enc.encode(JSON.stringify(man, null, 2) + '\n') } : e);
  const r = core.evaluateSession({ tokens: realEntries('tokens'), components: mutated });
  assert.equal(r.components.accepted, false); assert.ok(r.findings.some(f => f.code === 'token.dependency-evidence-missing')); assert.ok(!r.findings.some(f => f.code === 'package.member-modified'));
});
