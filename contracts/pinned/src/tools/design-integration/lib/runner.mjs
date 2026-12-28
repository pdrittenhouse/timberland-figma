// Fixture-case runner shared by the tests, the mutation harness, the parity check and `design-system:validate`.
// Mirrored by Validation/CaseRunner.php. A case is data (tests/design-integration/fixtures/catalogue.json); running one yields a
// normalised `result` that both languages must produce identically, and `check` compares it to the case's written expectation.
import fs from 'node:fs';
import path from 'node:path';
import { parseStrict } from './strict-json.mjs';
import { canonicalize, digestOf } from './canonical.mjs';
import { readJsonFile, validateDocument } from './index.mjs';
import { applyPatch, clone } from './patch.mjs';
import { resolveIdentity } from './identity.mjs';
import { resolveVariable } from './variables.mjs';
import * as D from './digests.mjs';

export function openFixtures(dir) {
  const cache = new Map();
  const readDoc = rel => {
    if (!cache.has(rel)) { const r = readJsonFile(path.join(dir, 'documents', rel + '.json')); if (!r.ok) throw new Error(`${rel}: ${r.code}`); cache.set(rel, r.value); }
    return clone(cache.get(rel));
  };
  const cat = readJsonFile(path.join(dir, 'catalogue.json')); if (!cat.ok) throw new Error('catalogue: ' + cat.code);
  return { dir, readDoc, catalogue: cat.value };
}

const CTX_KEYS = ['registry', 'mapping', 'libraryMap', 'tokens', 'variableExport', 'export', 'bundle', 'schemaSources'];
function buildContext(c, fx, contracts) {
  const ctx = { contracts };
  for (const k of CTX_KEYS) if (c.context?.[k]) { let d = fx.readDoc(c.context[k]); if (c.contextPatch?.[k]) d = applyPatch(d, c.contextPatch[k]); ctx[k] = d; }
  if (c.artifacts) { ctx.artifacts = {}; for (const n of Object.keys(c.artifacts).sort()) { let d = fx.readDoc(c.artifacts[n]); if (c.artifactPatch?.[n]) d = applyPatch(d, c.artifactPatch[n]); ctx.artifacts[n] = d; } }
  return ctx;
}

// A patched document would otherwise fail its own declared digests, which would bury the finding the case is about. Cases that are
// about digests set `rehash: false`.
function rehash(doctype, doc) {
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  try {
    if (doctype === 'design-export' && plain(doc.digests)) { const d = { ...doc.digests }; for (const k of Object.keys(d)) { const f = { content: D.contentDigest, structure: D.structureDigest, semantic: D.semanticDigest, source: D.sourceDigest }[k]; if (f) d[k] = f(doc); } return { ...doc, digests: d }; }
    if (doctype === 'bundle' && plain(doc.digests) && doc.digests.semantic !== undefined) return { ...doc, digests: { ...doc.digests, semantic: D.bundleDigest(doc) } };
  } catch { /* a document too broken to digest is left as it is; the schema check reports it */ }
  return doc;
}

export function runCase(c, fx, contracts) {
  switch (c.kind) {
    case 'json': {
      const text = c.textGen ? c.textGen.prefix + c.textGen.unit.repeat(c.textGen.count) + c.textGen.suffix : c.text;
      const r = parseStrict(text);
      if (!r.ok) return { ok: false, code: r.code };
      return { ok: true, canonical: canonicalize(r.value), digest: digestOf(r.value) };
    }
    case 'validate': {
      let doc = fx.readDoc(c.base); if (c.patch) doc = applyPatch(doc, c.patch);
      if (c.patch && c.rehash !== false) doc = rehash(c.doctype, doc);
      const rep = validateDocument(c.doctype, doc, buildContext(c, fx, contracts), { artifact: c.base });
      return { accepted: rep.accepted, summary: rep.summary, findings: rep.findings };
    }
    case 'identity': {
      const ctx = buildContext(c, fx, contracts);
      const occ = c.patch ? applyPatch(clone(c.occurrence), c.patch) : clone(c.occurrence);
      return resolveIdentity(occ, { libraryMap: ctx.libraryMap, registry: ctx.registry, duplicateIds: new Set(c.duplicates ?? []), supportedBindingVersions: contracts.versions.bindingVersions.supported });
    }
    case 'variable': {
      const doc = fx.readDoc(c.doc); const r = resolveVariable(doc, c.variable, c.mode); return r;
    }
    case 'digest': {
      const a = fx.readDoc(c.base); const b = applyPatch(a, c.patch);
      const f = { content: D.contentDigest, structure: D.structureDigest, semantic: D.semanticDigest, source: D.sourceDigest }[c.digest];
      return { relation: f(a) === f(b) ? 'same' : 'different', before: f(a), after: f(b) };
    }
    default: throw new Error(`unknown case kind ${c.kind}`);
  }
}

const key = f => `${f.code}|${f.severity}|${f.path}|${f.occurrence ?? ''}`;
export function check(c, result) {
  const e = c.expect; const bad = [];
  if (c.kind === 'validate') {
    if (e.accepted !== undefined && e.accepted !== result.accepted) bad.push(`accepted: expected ${e.accepted}, got ${result.accepted}`);
    if (e.includes) {
      // Subset form (used by generated mutants): every listed code at its path must be reported; nothing else is asserted.
      for (const w of e.includes) if (!result.findings.some(f => f.code === w.code && f.path === w.path)) bad.push(`missing finding ${w.code} at ${w.path}`);
    } else {
      const want = (e.findings ?? []).map(key).sort(); const got = result.findings.map(key).sort();
      for (const w of want) if (!got.includes(w)) bad.push(`missing finding ${w}`);
      for (const g of got) if (!want.includes(g)) bad.push(`unexpected finding ${g}`);
    }
  } else {
    for (const k of Object.keys(e).sort()) if (canonicalize(e[k]) !== canonicalize(result[k] ?? null)) bad.push(`${k}: expected ${canonicalize(e[k])}, got ${canonicalize(result[k] ?? null)}`);
  }
  return bad;
}
