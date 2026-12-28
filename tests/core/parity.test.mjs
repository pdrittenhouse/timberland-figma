// Behavioural parity with the framework: the plugin bundle must reach the framework's verdict on every golden case, and its SHA-256 must be
// byte-identical to Node's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { core, golden, GOLDEN } from './helpers.mjs';

const { evaluate } = await import(pathToFileURL(path.join(GOLDEN, 'corpus-ops.mjs')).href);
const g = golden();
const lib = { digestOf: core.digestOf, digestOfBytes: core.digestOfBytes, mappingSetDigest: core.mappingSetDigest, inventoryDigest: core.inventoryDigest };
const inspect = { contracts: core.contracts(), inspectTokenPackage: core.inspectTokenPackage, inspectComponentPackage: core.inspectComponentPackage };

test('SHA-256 adapter (noble) is byte-identical to node:crypto for strings, bytes, lone surrogates and random lengths 0..300', () => {
  for (const s of ['', 'abc', 'é€😀', '\ud800', 'a\udc00b', 'x'.repeat(100001)]) assert.equal(core.digestOfText(s), 'sha256:' + createHash('sha256').update(s).digest('hex'));
  for (let n = 0; n <= 300; n++) { const b = randomBytes(n); assert.equal(core.digestOfBytes(b), 'sha256:' + createHash('sha256').update(b).digest('hex'), `len ${n}`); }
});
test('canonical digests: digestOf reproduces framework digests recorded in the golden base packages', () => {
  const m = JSON.parse(g.base.tokens['manifest.json']); const doc = JSON.parse(g.base.tokens['tokens.json']);
  assert.equal(core.digestOf(doc), m.documentDigest); assert.equal(core.digestOf({ modes: doc.modes, tokens: doc.tokens }), m.contentDigest);
  const cm = JSON.parse(g.base.components['manifest.json']);
  assert.equal(core.digestOf(JSON.parse(g.base.components['components.json'])), cm.componentsDigest);
  assert.equal(core.digestOf(JSON.parse(g.base.components['schema-sources.json'])), cm.schemaSourcesDigest);
  assert.equal(core.mappingSetDigest(JSON.parse(g.base.components['mappings.json'])), cm.mappingSetDigest);
  for (const f of ['components.json', 'mappings.json', 'schema-sources.json', 'diagnostics.json', 'inventory.json']) assert.equal(core.digestOfBytes(new TextEncoder().encode(g.base.components[f])), cm.files[f], f);
});
test('the pinned contract data is the pinned package (digest recorded in the bundle equals contracts/pin.json)', async () => {
  const pin = JSON.parse((await import('node:fs')).readFileSync(path.join(GOLDEN, '../../contracts/pin.json'), 'utf8'));
  assert.equal(core.PINNED_PACKAGE_DIGEST, pin.packageDigest);
});

for (const c of g.cases) {
  test(`golden case ${c.id} [${c.family}]: plugin verdict equals the framework verdict`, () => {
    const v = evaluate(g.base, c, lib, inspect);
    assert.deepEqual(v, c.verdict);
    for (const code of c.expectCodes ?? []) assert.ok([...v.tokenPackage.findings, ...v.componentPackage.findings].some(f => f.split(' ')[1] === code), `${code} raised`);
  });
}
test('the golden corpus includes the DS04A-R05 scenario (dependency diagnostics removed, file hashes recomputed) and it is REJECTED by the plugin', () => {
  const c = g.cases.find(x => x.id === 'r05-missing-dependency-diagnostics');
  const v = evaluate(g.base, c, lib, inspect);
  assert.equal(c.repack, undefined, 'hashes are recomputed (repack is the default)');
  assert.equal(v.componentPackage.accepted, false);
  assert.ok(v.componentPackage.findings.includes('error token.dependency-evidence-missing timberland/block/button'));
  assert.ok(!v.componentPackage.findings.some(f => f.includes('package.member-modified')), 'rejected by the semantic check, not by file-hash detection');
});
test('every baseline case is accepted and every non-baseline case without expectAccepted is rejected', () => {
  for (const c of g.cases) {
    const ok = evaluate(g.base, c, lib, inspect).componentPackage.accepted;
    const shouldAccept = c.id === 'valid-with-token-package' || c.expectAccepted === true;
    assert.equal(ok, shouldAccept, c.id);
  }
});
