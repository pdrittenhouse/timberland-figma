// Plugin-side contract tests (DS-02). Offline: no Figma, no network, no credentials.
// Run: node --test tests/contracts/*.test.mjs
//
// Evidence labels used in test names:
//   [measured]   the INPUT is a reading recorded from real Figma in the DS-01 identity experiment (docs/audits/figma-identity-result.json).
//                The OUTPUT is what the pinned contract derives from it; that derivation is simulated, not an observation of Figma.
//   [simulated]  the input is synthetic. These tests prove the adapter and the contract behave as written. They never change a DS-01
//                acceptance classification.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { contracts, validateDocument, openFixtures, runCase, checkCase, PINNED_DIR, PINNED_FIXTURES } from '../../src/contracts/load.mjs';
import { evidenceFromReading, readingFromProbeRow, bindingRecordFor, resolveReading, markerCollisions } from '../../src/validation/identity-evidence.mjs';
import { verify, verifyDir } from '../../tools/contracts-verify.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fx = openFixtures(PINNED_FIXTURES);
const registry = fx.readDoc('starter/components');
const libraryMap = fx.readDoc('starter/library-map');
const supported = contracts.versions.bindingVersions.supported;
const readings = JSON.parse(fs.readFileSync(path.join(root, 'fixtures/contracts/plugin-readings.synthetic.json'), 'utf8'));
const measured = JSON.parse(fs.readFileSync(path.join(root, 'docs/audits/figma-identity-result.json'), 'utf8'));

// ------------------------------------------------------------------------------------------------------------------- pinning
test('pin: the vendored package is intact and is the one pin.json names', () => { assert.deepEqual(verify(), []); });

test('pin: a hand-edited, deleted or extra file in the vendored copy is detected', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds02-pin-'));
  try {
    fs.cpSync(PINNED_DIR, tmp, { recursive: true });
    fs.appendFileSync(path.join(tmp, 'src/DesignIntegration/Mappings/transforms.json'), ' ');
    fs.rmSync(path.join(tmp, 'src/DesignIntegration/Contracts/schemas/tokens.schema.json'));
    fs.writeFileSync(path.join(tmp, 'stray.json'), '{}');
    const p = verifyDir(tmp).problems.join('\n');
    assert.match(p, /changed src\/DesignIntegration\/Mappings\/transforms\.json/);
    assert.match(p, /missing src\/DesignIntegration\/Contracts\/schemas\/tokens\.schema\.json/);
    assert.match(p, /unlisted stray\.json/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('pin: drift from a newer framework export is reported file by file', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds02-drift-'));
  try {
    fs.cpSync(PINNED_DIR, tmp, { recursive: true });
    const f = path.join(tmp, 'src/DesignIntegration/Contracts/contract-versions.json');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"bundle": { "current": "1.0.0"', '"bundle": { "current": "1.1.0"'));
    // rewrite the manifest honestly so the copy is internally consistent: this is what a real newer export looks like
    const sha = b => 'sha256:' + crypto.createHash('sha256').update(b).digest('hex');
    const canon = v => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v !== null && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
    const mp = path.join(tmp, 'contract-package.json'); const m = JSON.parse(fs.readFileSync(mp, 'utf8'));
    m.files['src/DesignIntegration/Contracts/contract-versions.json'] = { digest: sha(fs.readFileSync(f)), bytes: fs.statSync(f).size };
    const { packageDigest, ...body } = m; m.packageDigest = sha(Buffer.from(canon(body))); fs.writeFileSync(mp, JSON.stringify(m));
    assert.deepEqual(verifyDir(tmp).problems, [], 'the newer export is internally consistent');
    const drift = verify(undefined, undefined, tmp);
    assert.ok(drift.some(p => /differs from the framework export/.test(p)));
    assert.ok(drift.some(p => p === 'drift in src/DesignIntegration/Contracts/contract-versions.json'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('pin: the vendored package runs on its own, from a copy, with no framework checkout [simulated fixtures]', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds02-solo-'));
  try {
    fs.cpSync(PINNED_DIR, tmp, { recursive: true });
    const r = spawnSync(process.execPath, [path.join(tmp, 'src/tools/design-integration/validate.mjs'), '--fixtures', path.join(tmp, 'tests/design-integration/fixtures')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /cases match their written expectations \(simulated coverage/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('pinned fixture catalogue passes with the pinned validators [simulated]', () => {
  const bad = fx.catalogue.cases.map(c => [c.id, checkCase(c, runCase(c, fx, contracts))]).filter(([, b]) => b.length);
  assert.deepEqual(bad, []);
  assert.ok(fx.catalogue.cases.length >= 200);
  assert.ok(fx.catalogue.cases.every(c => c.evidence === 'simulated'), 'every pinned case is labelled simulated');
});

test('pin: the package is labelled provisional and synthetic', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PINNED_DIR, 'contract-package.json'), 'utf8'));
  assert.equal(m.status, 'provisional'); assert.equal(m.synthetic, true);
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'contracts/pin.json'), 'utf8'));
  assert.equal(pin.status, 'provisional'); assert.equal(pin.synthetic, true);
});

// ---------------------------------------------------------------------------------------------- measured input (DS-01 probe)
const consumer = measured.files.consumer.probes;
const keyOf = label => measured.files.library.probes.find(p => p.probe === label && p.type === 'COMPONENT').component_key_plugin_api;
const asReading = (p, id) => ({ id, type: p.type, name: p.name_plugin_api, componentKey: p.component_key_plugin_api, markers: { shared: p.plugin_api_shared, private: p.plugin_api_private }, mainComponentAccess: 'ok', traversalComplete: true });
// A synthetic library map that binds the MEASURED button key to the synthetic button component.
const measuredMap = JSON.parse(JSON.stringify(libraryMap));
measuredMap.bindings[0].componentKey = keyOf('button');
const ctx = extra => ({ libraryMap: measuredMap, registry, supportedBindingVersions: supported, ...extra });
const probe = (label, nth = 0) => consumer.filter(p => p.probe === label)[nth];

test('[measured] a renamed instance resolves exactly like the unrenamed one: the name is not identity', () => {
  const a = resolveReading(asReading(probe('first'), '1:1'), ctx());
  const b = resolveReading(asReading(probe('second'), '1:2'), ctx());
  assert.equal(probe('second').name_plugin_api, 'Renamed');
  assert.deepEqual([a.state, a.reason, a.logicalId], ['recognized', 'compatible', 'timberland/block/button']);
  assert.deepEqual([b.state, b.reason, b.logicalId], [a.state, a.reason, a.logicalId]);
});

test('[measured] a moved instance still resolves by component key', () => {
  assert.equal(resolveReading(asReading(probe('moved'), '1:3'), ctx()).state, 'recognized');
});

test('[measured] a clone copies markers: the collision is surfaced for review and recognition does not depend on it', () => {
  const rs = consumer.filter(p => p.type === 'INSTANCE' && p.component_key_plugin_api === keyOf('button')).map((p, i) => asReading(p, `2:${i}`));
  const collisions = markerCollisions(rs);
  assert.ok(collisions.some(c => c.marker === 'first' && c.nodes.length === 2), 'the clone shares the original marker');
  const noMarkers = rs.map(r => ({ ...r, markers: undefined }));
  for (let i = 0; i < rs.length; i++) assert.equal(resolveReading(rs[i], ctx()).state, resolveReading(noMarkers[i], ctx()).state);
});

test('[measured] a detached instance keeps its marker but not its component: never confirmed as detached, only suspected, and only for review', () => {
  const d = asReading(probe('second', 1), '3:1');
  assert.equal(d.type, 'FRAME'); assert.equal(d.componentKey, null); assert.equal(d.markers.shared, 'second');
  const alone = resolveReading(d, ctx());
  assert.deepEqual([alone.state, alone.reason, alone.reviewRequired], ['ambiguous', 'insufficient-detachment-evidence', true]);
  const prior = bindingRecordFor(measuredMap, keyOf('button'));
  const withPrior = resolveReading(d, ctx({ priorBinding: prior }));
  // A prior binding is plugin data: it is copied by duplication and survives detachment (measured), and carries no occurrence id, so it can
  // raise a question but never confirm detachment. The pinned contract reserves `detached` and never returns it.
  assert.deepEqual([withPrior.state, withPrior.reason, withPrior.reviewRequired], ['ambiguous', 'suspected-detachment', true]);
  for (const r of [alone, withPrior]) assert.ok(Object.values(r.authorizes).every(v => v === false));
});

test('[measured] instances of components absent from the library map are unsupported, never guessed', () => {
  const r = resolveReading(asReading(probe('Circle'), '4:1'), ctx());
  assert.deepEqual([r.state, r.reason], ['unsupported', 'unrecognized-component']);
});

test('[measured] a probe row converts to a reading the same way as the recorded probe', () => {
  const row = { node: '5:5', type: 'INSTANCE', name: 'Probe/Button', shared: 'first', private: 'first', key: keyOf('button') };
  const r = readingFromProbeRow(row);
  assert.deepEqual(evidenceFromReading(r).read, { access: 'ok', traversalComplete: true, truncatedAtDepth: false, componentMapEntry: 'present' });
});

test('[measured] what the DS-01 result does and does not support is not widened here', () => {
  const s = measured.files.consumer.summary;
  assert.equal(s.operations.rename.name_changed, true);
  // Single-run observation: the rename was applied BEFORE the marker was set in the probe, so continuity across a rename is Uncertain in
  // the DS-01 classification. This suite resolves by component key and so does not depend on that question.
  assert.equal(typeof s.operations.duplicate.note, 'string');
  assert.equal(measured.files.library.rest_statuses.variables_local, 403, 'REST Variables was blocked: the contracts must not require it');
});

// ------------------------------------------------------------------------------------------------------- simulated readings
const fixtureCtx = c => ({ libraryMap, registry, supportedBindingVersions: supported,
  claimedComponent: c.claimedComponent ?? null,
  binding: c.withBinding ? { ...bindingRecordFor(libraryMap, readings.componentKeys.button), ...(c.bindingOverride ?? {}) } : null,
  priorBinding: c.withPriorBinding ? { ...bindingRecordFor(libraryMap, readings.componentKeys.button), ...(c.priorBindingOverride ?? {}) } : null });
for (const c of readings.cases) {
  test(`[simulated] ${c.id}`, () => {
    const r = resolveReading(c.reading, fixtureCtx(c));
    assert.deepEqual([r.state, r.reason], [c.expect.state, c.expect.reason]);
    assert.equal(r.reviewRequired, c.expect.state !== 'recognized');
    assert.ok(Object.values(r.authorizes).every(v => v === false));
  });
}

test('[simulated] adapter output is valid design-export evidence and the export validates', () => {
  const doc = fx.readDoc('starter/button.export');
  const reading = readings.cases[0].reading;
  doc.occurrences[0].identity.evidence = evidenceFromReading({ ...reading, markers: { shared: 'hero-cta-01', private: 'hero-cta-01' } });
  doc.occurrences[0].nodes = { desktop: '10:101', tablet: '20:101', mobile: '30:101' };
  const ctxFull = { contracts, registry, libraryMap, tokens: fx.readDoc('starter/tokens'), variableExport: fx.readDoc('starter/variables') };
  const rep = validateDocument('design-export', doc, ctxFull, { artifact: 'adapter-output' });
  assert.deepEqual(rep.findings.filter(f => f.code.startsWith('identity.') || f.code.startsWith('schema.')), []);
});

test('unresolved evidence is never promoted: every non-recognised state needs review and authorises nothing', () => {
  const states = new Set();
  for (const c of readings.cases) { const r = resolveReading(c.reading, fixtureCtx(c)); states.add(r.state); if (r.state !== 'recognized') assert.equal(r.reviewRequired, true); }
  for (const s of ['recognized', 'unsupported', 'inaccessible', 'unlinked', 'ambiguous', 'contradictory', 'stale-binding']) assert.ok(states.has(s), `state ${s} exercised`);
  assert.ok(!states.has('detached'), 'confirmed detachment is not obtainable under the 1.0.0 evidence contract');
});

// --------------------------------------------------------------------------------------------------------------- types
test('plugin-side types name every identity state and reason the pinned contract can produce', () => {
  const ts = fs.readFileSync(path.join(root, 'src/contracts/types.ts'), 'utf8');
  for (const c of fx.catalogue.cases.filter(x => x.kind === 'identity')) {
    assert.ok(ts.includes(`'${c.expect.state}'`), `state ${c.expect.state} missing from types.ts`);
    assert.ok(ts.includes(`'${c.expect.reason}'`), `reason ${c.expect.reason} missing from types.ts`);
  }
  for (const code of Object.keys(contracts.catalogue.findings).filter(k => k.startsWith('identity.'))) assert.ok(ts.includes(`'${code.slice('identity.'.length)}'`), code);
});

// ------------------------------------------------------------------------------------- DS02-R04 / R05 (pinned validator behaviour)
test('[simulated] the pinned validator refuses an export that consumes a semantically incompatible library map', () => {
  const doc = fx.readDoc('starter/button.export');
  const ctx = lm => ({ contracts, registry, libraryMap: lm, mapping: fx.readDoc('starter/mapping'), tokens: fx.readDoc('starter/tokens'), variableExport: fx.readDoc('starter/variables') });
  assert.equal(validateDocument('design-export', doc, ctx(libraryMap), {}).accepted, true, 'control');
  const bad = [{ ...libraryMap, bindingVersion: '9.0.0' }, { ...libraryMap, library: { ...libraryMap.library, retired: [libraryMap.library.release] } }];
  for (const lm of bad) {
    const r = validateDocument('design-export', doc, ctx(lm), {});
    assert.equal(r.accepted, false);
    assert.ok(r.findings.some(f => f.code === 'context.incompatible' && f.path.startsWith('/context/libraryMap/')));
  }
});

test('[simulated] the pinned validator rejects a blank optional identifier and keeps "0" as an ordinary value', () => {
  const run = (path_, value) => {
    const doc = JSON.parse(JSON.stringify(fx.readDoc('starter/button.export')));
    doc.occurrences[0].identity.binding.componentKey = value;
    return validateDocument('design-export', doc, { contracts, registry, libraryMap, mapping: fx.readDoc('starter/mapping'), tokens: fx.readDoc('starter/tokens'), variableExport: fx.readDoc('starter/variables') }, {});
  };
  for (const blank of ['', ' ', '\t', '\u00a0']) assert.ok(run('', blank).findings.some(f => f.code === 'schema.pattern' && f.path.endsWith('/binding/componentKey')), JSON.stringify(blank));
  assert.ok(run('', '0').findings.some(f => f.code === 'identity.contradictory'), '"0" is supplied and conflicts');
});
