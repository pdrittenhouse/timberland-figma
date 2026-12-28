import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, baseSelection, entriesOf, golden } from './helpers.mjs';

const enc = new TextEncoder();
test('empty session: nothing loaded, read-only, no inventory', () => {
  const r = core.evaluateSession(core.emptySelection());
  assert.equal(r.compatibility, 'empty'); assert.equal(r.readOnly, true); assert.equal(r.tokenInventory, null); assert.equal(r.componentInventory, null); assert.equal(r.errors, 0);
});
test('both golden packages: full compatibility, identity recomputed from bytes', () => {
  const r = core.evaluateSession(baseSelection());
  assert.equal(r.compatibility, 'full'); assert.equal(r.errors, 0);
  const man = JSON.parse(golden().base.tokens['manifest.json']);
  assert.equal(r.identity.tokenDocumentDigest, man.documentDigest); assert.equal(r.identity.tokenContentDigest, man.contentDigest);
  assert.ok(r.identity.tokenPackageDigest.startsWith('sha256:')); assert.ok(r.identity.componentPackageDigest.startsWith('sha256:'));
  assert.equal(r.componentInventory.counts.ready, 4);
});
test('token package alone: tokens-only; component package alone: unverified-tokens and token.document-required is surfaced', () => {
  const s = baseSelection();
  assert.equal(core.evaluateSession({ tokens: s.tokens, components: [] }).compatibility, 'tokens-only');
  const r = core.evaluateSession({ tokens: [], components: s.components });
  assert.equal(r.compatibility, 'rejected', 'ready components with token dependencies cannot be verified without a token document');
  assert.ok(r.findings.some(f => f.code === 'token.document-required'));
  assert.ok(r.findings.some(f => f.code === 'session.token-evidence-absent'));
});
test('a package in the wrong slot is refused, not guessed', () => {
  const s = baseSelection(); const r = core.evaluateSession({ tokens: s.components, components: s.tokens });
  assert.equal(r.compatibility, 'rejected'); assert.equal(r.tokens.accepted, false); assert.equal(r.components.accepted, false);
  assert.ok(r.findings.some(f => f.code === 'selection.wrong-package-kind' && f.slot === 'tokens'));
  assert.equal(r.tokenInventory, null); assert.equal(r.componentInventory, null);
});
test('unrelated token change: dependencies verified, document differs, warning only', () => {
  const g = golden(); const doc = JSON.parse(g.base.tokens['tokens.json']); doc.tokens['bootstrap.body-bg'].$value = '#fefefe';
  const text = JSON.stringify(doc, null, 2) + '\n'; const man = JSON.parse(g.base.tokens['manifest.json']);
  man.files['tokens.json'] = core.digestOfText(text); man.documentDigest = core.digestOf(doc); man.contentDigest = core.digestOf({ modes: doc.modes, tokens: doc.tokens });
  const s = baseSelection(); s.tokens = entriesOf({ ...g.base.tokens, 'tokens.json': text, 'manifest.json': JSON.stringify(man, null, 2) + '\n' });
  const r = core.evaluateSession(s);
  assert.equal(r.compatibility, 'dependencies-verified-document-differs'); assert.equal(r.errors, 0); assert.ok(r.findings.some(f => f.code === 'token.document-identity-differs' && f.severity === 'warning'));
});
test('changed referenced token: rejected (token.dependency-stale) even though both packages are internally consistent', () => {
  const g = golden(); const doc = JSON.parse(g.base.tokens['tokens.json']); doc.tokens['button.bg'].$value = '#123456';
  const text = JSON.stringify(doc, null, 2) + '\n'; const man = JSON.parse(g.base.tokens['manifest.json']);
  man.files['tokens.json'] = core.digestOfText(text); man.documentDigest = core.digestOf(doc); man.contentDigest = core.digestOf({ modes: doc.modes, tokens: doc.tokens });
  const s = baseSelection(); s.tokens = entriesOf({ ...g.base.tokens, 'tokens.json': text, 'manifest.json': JSON.stringify(man, null, 2) + '\n' });
  const r = core.evaluateSession(s);
  assert.equal(r.tokens.accepted, true); assert.equal(r.components.accepted, false); assert.equal(r.compatibility, 'rejected');
  assert.ok(r.findings.some(f => f.code === 'token.dependency-stale'));
});
test('alias-target change and unsupported tokens are preserved visibly, with no invented preview', () => {
  const doc = JSON.parse(golden().base.tokens['tokens.json']);
  const inv = core.tokenInventory(doc);
  const alias = inv.rows.find(r => r.origin === 'alias'); assert.ok(alias); assert.ok(alias.aliasTarget); assert.equal(alias.aliasTargetPresent, true);
  const uns = inv.rows.filter(r => !r.supported); assert.ok(uns.length > 0);
  for (const u of uns) { assert.equal(u.preview.kind, 'none'); assert.ok(u.expression.length > 0, 'expression preserved verbatim'); }
  doc.tokens[alias.id].$value = '{color.does-not-exist}';
  const r2 = core.tokenInventory(doc).rows.find(r => r.id === alias.id); assert.equal(r2.aliasTargetPresent, false); assert.equal(r2.preview.kind, 'none');
});
test('previews: only well-formed values get one; hostile strings never reach CSS', () => {
  const P = core.previewOf;
  assert.deepEqual(P('color', '#a31a10', true, null).kind, 'color'); assert.equal(P('color', 'red; background:url(x)', true, null).kind, 'none'); assert.equal(P('color', 'expression(alert(1))', true, null).kind, 'none');
  assert.equal(P('dimension', '16px', true, null).px, 16); assert.equal(P('dimension', '2rem', true, null).px, 32); assert.equal(P('dimension', 'calc(1px)', true, null).kind, 'none');
  assert.equal(P('duration', '0.5s', true, null).ms, 500); assert.equal(P('fontWeight', 700, true, null).kind, 'fontWeight'); assert.equal(P('fontWeight', '700', true, null).kind, 'none');
  assert.equal(P('fontFamily', ['A"; x:{', 'sans-serif'], true, null).css, '"A x:", "sans-serif"'); assert.equal(P('gradient', 'x', true, null).kind, 'none'); assert.equal(P('color', '#fff', false, null).kind, 'none');
});
test('oversized, duplicate, traversal, unexpected and non-UTF8 members are rejected at the session level', () => {
  const s = baseSelection(); const big = enc.encode(' '.repeat(4 * 1024 * 1024 + 10));
  const mut = fn => { const x = { tokens: s.tokens.map(e => ({ ...e })), components: s.components.map(e => ({ ...e })) }; fn(x); return core.evaluateSession(x); };
  assert.ok(mut(x => { x.components.find(e => e.name === 'inventory.json').bytes = big; }).findings.some(f => f.code === 'package.member-too-large'));
  assert.ok(mut(x => { x.components.push({ ...x.components[0] }); }).findings.some(f => f.code === 'package.duplicate-member'));
  assert.ok(mut(x => { x.components.push({ name: '../x.json', bytes: enc.encode('{}') }); }).findings.some(f => f.code === 'package.member-name-invalid'));
  assert.ok(mut(x => { x.components.push({ name: 'extra.json', bytes: enc.encode('{}') }); }).findings.some(f => f.code === 'package.unexpected-member'));
  assert.ok(mut(x => { x.components.find(e => e.name === 'mappings.json').bytes = Uint8Array.from([0x7b, 0xff, 0x7d]); }).findings.some(f => f.code === 'package.member-malformed'));
  assert.ok(mut(x => { x.components = Array.from({ length: 13 }, (_, i) => ({ name: `f${i}.json`, bytes: enc.encode('{}') })); }).findings.some(f => f.code === 'selection.too-many-files'));
});
test('imported content is data: a document full of script-like strings is inspected, never executed or interpreted', () => {
  const g = golden(); const doc = JSON.parse(g.base.tokens['tokens.json']);
  globalThis.__pwned = false;
  doc.tokens['button.bg'].$extensions.timberland.expression = '"; globalThis.__pwned = true; //';
  doc.tokens['evil.token'] = JSON.parse(JSON.stringify(doc.tokens['button.bg'])); doc.tokens['evil.token'].$value = '</script><img src=x onerror=alert(1)>';
  const s = baseSelection(); s.tokens = entriesOf({ ...g.base.tokens, 'tokens.json': JSON.stringify(doc) });
  const r = core.evaluateSession(s); assert.equal(globalThis.__pwned, false); assert.equal(r.tokens.accepted, false);
});
test('every finding carries a plain title, explanation and action', () => {
  const s = baseSelection(); s.components = s.components.filter(e => e.name !== 'inventory.json');
  const r = core.evaluateSession(s); assert.ok(r.findings.length > 0);
  for (const f of r.findings) { assert.ok(f.title && f.explanation && f.action, f.code); assert.match(f.severity, /^(error|warning)$/); }
});
test('session evaluation is deterministic and order-independent', () => {
  const s = baseSelection(); const rev = { tokens: [...s.tokens].reverse(), components: [...s.components].reverse() };
  const a = core.evaluateSession(s), b = core.evaluateSession(rev);
  assert.deepEqual(a.identity, b.identity); assert.deepEqual(a.findings, b.findings); assert.equal(a.compatibility, b.compatibility);
  assert.equal(JSON.stringify(core.evaluateSession(s)), JSON.stringify(core.evaluateSession(s)));
});
test('no network or timers are used by inspection (fetch, XHR, WebSocket, sockets replaced by throwing stubs)', () => {
  const saved = {}; const boom = n => () => { throw new Error('network used: ' + n); };
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) { saved[k] = globalThis[k]; globalThis[k] = boom(k); }
  try { const r = core.evaluateSession(baseSelection()); assert.equal(r.errors, 0); core.planApplication(r); } finally { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k]; } }
});
