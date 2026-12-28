// Complete DS-04a package validation. DS-04a review remediation (R02, R03).
//
// Standalone DS-02 validation checks each document against its contract. It cannot know that a schema source is MISSING (the DS-02 digest
// rule only runs for sources that are present), that a package still agrees with the token export it was built from, or that the six files
// describe one registry. This layer checks those relationships. It is a pure function over parsed documents; the CLI reads and integrity-checks
// the files first, and `generate` runs the same function over what it is about to write, so a package cannot be written that this check refuses.
import { digestOf } from '../lib/canonical.mjs';
import { schemaDigest, mappingSetDigest, inventoryDigest } from '../lib/digests.mjs';
import { PROJECTION } from './schema-source.mjs';
import { evaluateDependencies } from './tokens-check.mjs';
import { structuralFindings } from './structure.mjs';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/**
 * @param {object} p { components, mappings, sources, diagnostics, inventory, manifest, tokens?, tokenReport? }
 *   tokenReport: the DS-02 validation report of `tokens`, supplied by the caller (this module does not load contracts)
 * @return {{code: string, severity: 'error'|'warning', subject: string, detail?: object}[]} sorted
 */
export function validatePackage(p) {
  const out = [];
  const E = (code, subject, detail) => out.push({ code, severity: 'error', subject, ...(detail ? { detail } : {}) });
  const W = (code, subject, detail) => out.push({ code, severity: 'warning', subject, ...(detail ? { detail } : {}) });
  const { components, mappings, sources, diagnostics, inventory, manifest } = p;
  const comps = components.components;
  const byId = new Map(comps.map(c => [c.id, c]));

  // ---- schema sources: presence, shape, identity and digest of EVERY referenced source (R02) -------------------------------------------
  if (!isObj(sources)) E('package.sources-not-an-object', 'schema-sources.json');
  else {
    const refCount = new Map();
    for (const c of comps) refCount.set(c.schemaRef, (refCount.get(c.schemaRef) ?? 0) + 1);
    for (const c of comps) {
      const src = sources[c.schemaRef];
      if (refCount.get(c.schemaRef) > 1) E('package.duplicate-schema-ref', c.id, { schemaRef: c.schemaRef });
      if (src === undefined) { E('package.schema-source-missing', c.id, { schemaRef: c.schemaRef }); continue; }
      if (!isObj(src) || src.projection !== PROJECTION || !isObj(src.block)) { E('package.schema-source-malformed', c.id, { schemaRef: c.schemaRef, expected: `an object with projection ${PROJECTION} and a block object` }); continue; }
      if (src.block.name !== c.target.name) E('package.schema-source-mismatch', c.id, { schemaRef: c.schemaRef, reason: 'the source describes another block', sourceBlock: src.block.name ?? null, target: c.target.name });
      if (src.schema !== null && !isObj(src.schema)) { E('package.schema-source-malformed', c.id, { schemaRef: c.schemaRef, expected: 'schema is an object or null' }); continue; }
      if (isObj(src.schema) && src.schema.$id !== undefined && src.schema.$id !== c.schemaRef) E('package.schema-source-mismatch', c.id, { schemaRef: c.schemaRef, reason: 'the source $id names another schema', sourceId: src.schema.$id });
      if (src.schema === null && c.effectiveFieldCount !== undefined) E('package.schema-source-mismatch', c.id, { schemaRef: c.schemaRef, reason: 'the component records fields but the source has no schema' });
      if (isObj(src.schema) && c.effectiveFieldCount !== undefined && Object.keys(src.schema.properties ?? {}).length !== c.effectiveFieldCount) E('package.schema-source-mismatch', c.id, { schemaRef: c.schemaRef, reason: 'effectiveFieldCount does not match the retained source', expected: Object.keys(src.schema.properties ?? {}).length, actual: c.effectiveFieldCount });
      let d = null; try { d = schemaDigest(src); } catch { E('package.schema-source-malformed', c.id, { schemaRef: c.schemaRef, expected: 'canonicalizable JSON' }); continue; }
      if (d !== c.schemaDigest) E('package.schema-digest-mismatch', c.id, { expected: d, actual: c.schemaDigest });
    }
    const referenced = new Set(comps.map(c => c.schemaRef));
    for (const k of Object.keys(sources)) if (!referenced.has(k)) E('package.unreferenced-schema-source', k);
  }

  // ---- the six files describe ONE registry ----------------------------------------------------------------------------------------------
  const ids = comps.map(c => c.id);
  if (new Set(ids).size !== ids.length) E('package.duplicate-component-id', 'components.json');
  const mapIds = mappings.mappings.map(m => m.component);
  const ready = comps.filter(c => c.readiness === 'ready');
  if (!sameSet(ready.map(c => c.id), mapIds)) E('package.mapping-set-differs-from-ready-set', 'mappings.json', { ready: ready.map(c => c.id).sort(), mapped: mapIds.slice().sort() });
  if (isObj(diagnostics.components) && !sameSet(Object.keys(diagnostics.components), ids)) E('package.diagnostics-component-set-differs', 'diagnostics.json');
  if (Array.isArray(inventory?.blocks) && !sameSet(inventory.blocks.map(b => b.id), ids)) E('package.inventory-component-set-differs', 'inventory.json');
  const counts = { components: comps.length, ready: ready.length, designOnly: comps.filter(c => c.readiness === 'design-only').length, needsMapping: comps.filter(c => c.readiness === 'needs-mapping').length, mappings: mappings.mappings.length };
  for (const [k, v] of Object.entries(counts)) if (diagnostics.counts?.[k] !== v) E('package.counts-differ', 'diagnostics.json', { field: k, expected: v, actual: diagnostics.counts?.[k] ?? null });
  if (manifest) {
    const chk = (field, expected) => { if (manifest[field] !== expected) E('package.manifest-differs', 'manifest.json', { field, expected, actual: manifest[field] ?? null }); };
    try {
      chk('componentsDigest', digestOf(components)); chk('mappingSetDigest', mappingSetDigest(mappings)); chk('inventoryDigest', inventoryDigest(components));
      if (isObj(sources)) chk('schemaSourcesDigest', digestOf(sources));
    } catch { E('package.manifest-differs', 'manifest.json', { reason: 'a digest could not be recomputed' }); }
    chk('componentCount', comps.length);
    if (diagnostics.digests) {
      if (diagnostics.digests.inventory !== inventoryDigest(components)) E('package.diagnostics-digest-differs', 'diagnostics.json', { field: 'inventory' });
      if (diagnostics.digests.mappingSet !== mappingSetDigest(mappings)) E('package.diagnostics-digest-differs', 'diagnostics.json', { field: 'mappingSet' });
    }
  }

  // ---- readiness is dependency-aware in the package too, whoever edited it ---------------------------------------------------------------
  try { for (const f of structuralFindings(components, mappings)) out.push(f); } catch (e) { E('package.structure-unreadable', 'components.json', { reason: String(e?.message ?? e) }); }

  // ---- token dependencies (R03) ---------------------------------------------------------------------------------------------------------
  // Authority: components.json `tokenDependencies` is the MINIMUM enforceable statement of a ready component's token requirements.
  // diagnostics.json adds the reviewed evidence (type, digests) and must AGREE with it; it can never remove a requirement.
  const dstr = v => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);
  for (const c of ready) {
    const regIds = Array.isArray(c.tokenDependencies) ? c.tokenDependencies : [];
    const info = isObj(diagnostics.components) ? diagnostics.components[c.id] : undefined;
    const declaredDeps = isObj(info) && Array.isArray(info.tokenDependencies) ? info.tokenDependencies : null;
    const diagIds = declaredDeps ? declaredDeps.map(d => d?.token) : [];
    if (!isObj(info)) { E('token.diagnostics-record-missing', c.id, { reason: 'diagnostics.json has no record for this ready component' }); }
    else if (declaredDeps === null && regIds.length) E('token.dependency-evidence-missing', c.id, { registry: regIds.slice().sort(), reason: 'diagnostics.json carries no reviewed token dependencies for a component whose registry entry declares them' });
    else if (!sameSet(regIds, diagIds)) E('token.dependency-disagreement', c.id, { registry: regIds.slice().sort(), diagnostics: diagIds.filter(x => typeof x === 'string').sort() });
    if (!regIds.length) continue; // a ready component that legitimately declares no dependency has nothing to verify against tokens
    if (!p.tokens) { E('token.document-required', c.id, { declared: regIds.slice().sort(), reason: 'a ready component whose registry entry declares token dependencies can only be validated against a token document' }); continue; }
    // evaluate the REGISTRY ids; take the reviewed type from diagnostics when it has one
    const deps = regIds.map(id => ({ token: id, type: declaredDeps?.find(d => d?.token === id)?.type }));
    const r = evaluateDependencies(deps, p.tokens);
    for (const pr of r.problems) E(pr.code, c.id, pr);
    if (!r.ok) continue;
    if (!dstr(info?.tokenDependencyDigest)) E('token.dependency-digest-missing', c.id, { field: 'tokenDependencyDigest' });
    else if (info.tokenDependencyDigest !== r.digest) E('token.dependency-stale', c.id, { reason: 'a referenced token changed since the package was generated; regenerate', recorded: info.tokenDependencyDigest, current: r.digest });
    if (!dstr(info?.tokenClosureDigest)) E('token.dependency-digest-missing', c.id, { field: 'tokenClosureDigest' });
    else if (info.tokenClosureDigest !== r.closureDigest) E('token.dependency-stale', c.id, { reason: 'an alias target of a referenced token changed since generation; regenerate', recorded: info.tokenClosureDigest, current: r.closureDigest });
  }
  // a NON-ready component may carry incomplete evidence; it is reported, never trusted
  for (const c of comps) if (c.readiness !== 'ready' && (c.tokenDependencies ?? []).length && !isObj(diagnostics.components?.[c.id])) W('token.diagnostics-record-missing', c.id, { reason: 'not ready; no diagnostics record' });
  if (p.tokens) {
    if (p.tokenReport && !p.tokenReport.accepted) E('token.document-invalid', 'tokens', { errors: p.tokenReport.summary?.error ?? null });
    let td = null; try { td = digestOf(p.tokens); } catch { /* reported by the contract validation */ }
    if (td && manifest && manifest.tokensDocumentDigest !== td) {
      // exact project identity differs. Not a structural problem by itself: the referenced dependencies decide whether the package is stale
      W('token.document-identity-differs', 'manifest.json', { recorded: manifest.tokensDocumentDigest ?? null, supplied: td });
    }
  }
  return out.sort((a, b) => (a.code + a.subject + JSON.stringify(a.detail ?? '') < b.code + b.subject + JSON.stringify(b.detail ?? '') ? -1 : 1));
}
