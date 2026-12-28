import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, entriesOf, golden } from './helpers.mjs';

const session = () => core.evaluateSession(baseSelection());
const byId = (p, id, reason) => p.actions.filter(a => a.logicalId === id && (!reason || a.reasonCode === reason));
const matching = r => ({ synthetic: true, label: 'test', tokens: Object.fromEntries(r.tokenInventory.rows.filter(t => t.supported).map(t => [t.id, { type: t.type, value: t.value }])), components: Object.fromEntries(r.componentInventory.rows.filter(c => c.state === 'ready').map(c => [c.id, { schemaDigest: c.schemaDigest, mappingRevision: c.mappingRevision }])) });

test('no destination evidence: nothing is claimed safe (no create/update/unchanged), banner says so, plan is not executable', () => {
  const p = core.planApplication(session());
  assert.equal(p.basis, 'no-destination-evidence'); assert.equal(p.executable, false); assert.equal(p.simulated, false);
  for (const a of p.actions) assert.ok(!['would-create', 'would-update', 'unchanged'].includes(a.action), `${a.logicalId} ${a.action}`);
  assert.ok(p.counts.unverified > 0); assert.match(p.banner, /No destination evidence/);
});
test('missing destination data never implies a safe update: a destination with tokens but no components leaves components unverified', () => {
  const r = session(); const p = core.planApplication(r, { synthetic: true, label: 'tokens only', tokens: {} });
  assert.ok(p.actions.filter(a => a.kind === 'token' && a.reasonCode === 'token.absent-in-destination').length > 0);
  assert.ok(p.actions.filter(a => a.kind === 'component' && a.reasonCode === 'component.destination-unknown').length === 4);
});
test('empty synthetic destination: supported tokens would be created, unsupported stay unsupported, not-ready components are blocked', () => {
  const r = session(); const p = core.planApplication(r, { synthetic: true, label: 'empty', tokens: {}, components: {} });
  assert.equal(p.simulated, true); assert.match(p.banner, /SIMULATED/);
  for (const t of r.tokenInventory.rows) { const a = byId(p, t.id)[0]; const want = !t.supported ? 'unsupported' : t.status !== 'resolved' ? 'blocked' : 'would-create'; assert.equal(a.action, want, t.id); }
  assert.ok(p.counts['would-create'] > 0 && p.counts.unsupported > 0);
  assert.equal(byId(p, 'timberland/block/button')[0].action, 'would-create');
  assert.ok(p.actions.filter(a => a.kind === 'component' && a.action === 'blocked').length > 0);
});
test('idempotency of the PLAN: a destination that already matches yields a no-op plan (nothing to create or update, nothing conflicting)', () => {
  const r = session(); const p = core.planApplication(r, matching(r));
  assert.equal(p.counts['would-create'], 0); assert.equal(p.counts['would-update'], 0); assert.equal(p.counts.conflict, 0);
  assert.ok(p.counts.unchanged > 0);
  assert.deepEqual(core.planApplication(r, matching(r)), p, 'same inputs, same plan');
});
test('drift: changed value updates, changed type conflicts, schema digest difference conflicts; destination-only items are retained, never deleted', () => {
  const r = session(); const d = matching(r); const ids = Object.keys(d.tokens).sort();
  d.tokens[ids[0]] = { ...d.tokens[ids[0]], value: 'other' }; d.tokens[ids[1]] = { type: 'gradient', value: 'x' }; delete d.tokens[ids[2]]; d.tokens['only.in.destination'] = { type: 'string', value: 'x' };
  d.components['timberland/block/button'] = { schemaDigest: 'sha256:' + '9'.repeat(64), mappingRevision: 1 }; d.components['timberland/block/ghost'] = {};
  const p = core.planApplication(r, d);
  assert.equal(byId(p, ids[0])[0].action, 'would-update'); assert.equal(byId(p, ids[1])[0].action, 'conflict'); assert.equal(byId(p, ids[2])[0].action, 'would-create');
  assert.equal(byId(p, 'timberland/block/button')[0].action, 'conflict');
  for (const id of ['only.in.destination', 'timberland/block/ghost']) { const a = byId(p, id)[0]; assert.equal(a.action, 'unverified'); assert.match(a.reasonCode, /destination-only-retained/); }
  assert.ok(!p.actions.some(a => /delete|remove/i.test(a.action)));
});
test('a component depending on an unusable token is blocked', () => {
  const g = golden(); const doc = JSON.parse(g.base.tokens['tokens.json']);
  const r = session(); const mod = structuredClone(r);
  const dep = mod.componentInventory.rows.find(c => c.slug === 'button').tokenDependencies[0].token;
  mod.tokenInventory.rows.find(t => t.id === dep).supported = false;
  const p = core.planApplication(mod, { synthetic: true, label: 'x', tokens: {}, components: {} });
  assert.equal(byId(p, 'timberland/block/button')[0].action, 'blocked'); assert.equal(byId(p, 'timberland/block/button')[0].reasonCode, 'component.token-dependency-unusable'); void doc;
});
test('comparison of identical exports is a no-op', () => {
  const r = session(); const p = core.compareExports(r, session());
  assert.equal(p.executable, false); assert.equal(p.basis, 'comparison-of-two-exports');
  for (const a of p.actions) assert.equal(a.action, 'unchanged', a.logicalId + a.reasonCode);
});
test('comparison identifies added/removed/changed tokens, alias and type changes, readiness, schema, dependency and evidence changes; removal never deletes', () => {
  const a = session(); const b = structuredClone(a);
  const rows = b.tokenInventory.rows; const ids = rows.map(r => r.id);
  const alias = rows.find(r => r.origin === 'alias'); const lit = rows.find(r => r.origin === 'literal' && r.type === 'color' && r.supported);
  rows.splice(ids.indexOf(rows.at(-1).id), 1); const removed = a.tokenInventory.rows.at(-1).id;
  rows.push({ ...lit, id: 'new.token', value: '#010101' });
  lit.value = '#999999'; alias.aliasTarget = 'color.other'; const typed = rows.find(r => r.type === 'dimension'); typed.type = 'string';
  const btn = b.componentInventory.rows.find(c => c.slug === 'button'); btn.schemaDigest = 'sha256:' + '2'.repeat(64); btn.mappingRevision = 2; btn.state = 'blocked'; btn.tokenDependencies = [];
  const acc = b.componentInventory.rows.find(c => c.slug === 'accordion'); acc.runtimeEvidence = { ...acc.runtimeEvidence, state: 'rejected' };
  b.componentInventory.rows.pop(); const gone = a.componentInventory.rows.at(-1).id;
  const p = core.compareExports(a, b); const codes = new Set(p.actions.map(x => x.reasonCode));
  for (const c of ['token.added', 'token.removed-not-deleted', 'token.value-changed', 'token.alias-changed', 'token.type-changed', 'component.schema-changed', 'component.mapping-revision-changed', 'component.readiness-changed', 'component.dependencies-changed', 'component.runtime-evidence-unverified', 'component.removed-not-deleted']) assert.ok(codes.has(c), c);
  assert.equal(byId(p, removed)[0].action, 'unverified'); assert.equal(byId(p, gone)[0].action, 'unverified');
  assert.equal(byId(p, typed.id)[0].action, 'conflict'); assert.equal(byId(p, 'timberland/block/button', 'component.readiness-changed')[0].action, 'conflict');
});
test('plans are deterministic regardless of input order; the digest changes when the plan changes', () => {
  const r = session(); const p1 = core.planApplication(r, matching(r)); const r2 = structuredClone(r); r2.tokenInventory.rows.reverse(); r2.componentInventory.rows.reverse();
  assert.equal(core.planApplication(r2, matching(r)).planDigest, p1.planDigest);
  assert.notEqual(core.planApplication(r).planDigest, p1.planDigest);
});
test('the planning module exposes no way to execute: no apply/execute/write exports in the portable core', () => {
  for (const k of Object.keys(core)) assert.ok(!/^(apply|execute|run|write|publish|commit|create(Variable|Component|Node)|delete)/i.test(k), k);
});
