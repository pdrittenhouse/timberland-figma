// Digest definitions. Mirrored by Validation/Digests.php. Every digest is sha256 over canonical JSON (canonical.mjs) of an explicit
// projection, so what each digest covers is written here and nowhere implicit.
//
//   source          raw source evidence: the whole export minus volatile fields (capturedAt, generatedAt, generator, source.url, digests)
//   content         semantic component content: per occurrence {component, variant, fields, assets, tokens, variables, dynamic}; layer names,
//                   node ids, parents, order and slots are NOT part of it. Unordered: it is a map keyed by occurrence id
//   structure       ordered structure: per occurrence {id, parent, order, component, slots}; no field values
//   semantic        digest of {content, structure}: a rename changes neither, a move changes structure only, an edit changes content only
//   schema          a component's effective schema source, as given
//   mapping         one mapping entry; the mapping set digest is the map of mapping id to entry digest
//   tokens          the resolved token dependencies of a set of token ids
//   assets          the asset records an export actually references
//   inventory       the registry's identity-bearing columns (id, schemaDigest, mappingRevision, readiness, tier, target)
//   bundle          the bundle minus volatile fields (generatedAt, generator, digests)
import { canonicalize, digestOf } from './canonical.mjs';

const sortBy = (list, key) => list.slice().sort((a, b) => { const x = key(a); const y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
const fieldKey = f => f.path + '\u0000' + (f.viewport ?? '');

export function occurrenceContent(o) {
  const out = { component: o.component, variant: o.variant ?? {}, fields: sortBy(o.fields, fieldKey).map(f => {
    const r = { path: f.path, category: f.category, present: f.present };
    if (f.value !== undefined) r.value = f.value;
    if (f.viewport !== undefined) r.viewport = f.viewport;
    return r;
  }), assets: [...(o.assets ?? [])].sort(), tokens: [...(o.tokens ?? [])].sort(), variables: [...(o.variables ?? [])].sort() };
  if (o.dynamic) out.dynamic = o.dynamic;
  return out;
}
export function contentDigests(doc) {
  const m = {}; for (const o of doc.occurrences) m[o.id] = digestOf(occurrenceContent(o)); return m;
}
export function structureDocument(doc) {
  return sortBy(doc.occurrences, o => (o.parent ?? '') + '\u0000' + String(o.order).padStart(10, '0') + '\u0000' + o.id)
    .map(o => ({ id: o.id, parent: o.parent, order: o.order, component: o.component, slots: o.slots ?? {} }));
}
export const structureDigest = doc => digestOf(structureDocument(doc));
export const contentDigest = doc => digestOf(contentDigests(doc));
export const semanticDigest = doc => digestOf({ content: contentDigests(doc), structure: structureDocument(doc) });

const stripExport = doc => {
  const c = JSON.parse(JSON.stringify(doc));
  delete c.digests; if (c.provenance) { delete c.provenance.generatedAt; delete c.provenance.generator; }
  if (c.capture) delete c.capture.capturedAt; if (c.source) delete c.source.url;
  return c;
};
export const sourceDigest = doc => digestOf(stripExport(doc));

export const schemaDigest = schemaSource => digestOf(schemaSource);
export const mappingDigest = entry => digestOf(entry);
export const mappingSetDigest = doc => { const m = {}; for (const e of doc.mappings) m[e.id] = mappingDigest(e); return digestOf(m); };

export function tokenDependencyDigest(tokensDoc, ids) {
  return digestOf(sortBy([...new Set(ids)], x => x).map(id => {
    const t = tokensDoc.tokens[id]; if (!t) return { id, status: 'missing' };
    const ext = t.$extensions.timberland; const r = ext.resolution;
    return r.status === 'resolved' ? { id, type: t.$type, value: r.value ?? t.$value } : { id, status: r.status };
  }));
}
export function assetDependencyDigest(doc) {
  const used = new Set(); for (const o of doc.occurrences) for (const a of o.assets ?? []) used.add(a);
  return digestOf(sortBy((doc.assets ?? []).filter(a => used.has(a.id)), a => a.id));
}
export const inventoryDigest = reg => digestOf({ release: reg.release, components: sortBy(reg.components, c => c.id).map(c => ({
  id: c.id, schemaDigest: c.schemaDigest, mappingRevision: c.mappingRevision, readiness: c.readiness, tier: c.effectiveTier, target: c.target })) });

export function bundleDigest(bundle) {
  const c = JSON.parse(JSON.stringify(bundle));
  delete c.digests; if (c.provenance) { delete c.provenance.generatedAt; delete c.provenance.generator; }
  return digestOf(c);
}
export { canonicalize };
