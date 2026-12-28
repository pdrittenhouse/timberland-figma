// Identity resolution: decide, from the evidence read for ONE occurrence, whether it can be treated as a recognised, compatible instance
// of a published component, and if not, exactly why. Mirrored by Validation/IdentityResolver.php.
//
// Component recognition (published component key + eligible node type) is the ONLY thing this establishes. It is never persistent
// occurrence identity, content ownership, or authorisation to change WordPress: `authorizes` is false for every capability in every
// state. Plugin data (markers) is not unique and is not used to recognise anything; it only helps tell "detached" from "unknown".
//
// States: recognized, unlinked, detached, ambiguous, contradictory, duplicate-identity, unsupported, inaccessible, stale-binding.
// Reasons are stable machine-readable strings; the full decision table is in docs/guides/design-integration.md ("Identity evidence
// decision table"). Precedence (first match wins): read integrity, duplicate id, then the INSTANCE or non-INSTANCE branch.
//
// Contradiction versus absence: a field that is ABSENT (not supplied) is never a contradiction; a field that is SUPPLIED and disagrees
// with the registry, the library map or other evidence is `contradictory`, and no contradictory occurrence is ever recognized.
//
// Detachment: under the 1.0.0 evidence contract a prior binding is self-reported plugin data. It carries no occurrence identifier and
// plugin data is copied by duplication and survives detachment (measured, DS-01), so it can never prove that THIS node was once an
// instance of THAT component. The resolver therefore never returns `detached`; a non-instance with a related prior binding is
// `ambiguous` / `suspected-detachment`. `detached` is reserved for a future contract with trustworthy history (see the guide).

export const RECOGNISABLE_NODE_TYPES = Object.freeze(['INSTANCE']);
export const NEVER = Object.freeze({ updateWordPress: false, delete: false, replace: false, relink: false, destructiveSync: false });

// `field` is an optional JSON-pointer suffix (below /identity) naming the supplied value that is at fault.
const result = (state, reason, logicalId = null, field = null) => ({ state, reason, reviewRequired: state !== 'recognized', logicalId, field, authorizes: { ...NEVER } });
// Optional identifier semantics (DS02-R05). A value is SUPPLIED when it is neither omitted (undefined) nor null. A supplied value is then
// compared as-is: an empty or whitespace-only string is never treated as absent, so it can only disagree (never silently vanish), and
// "0" is an ordinary supplied value. The schemas already reject blank identifiers; this keeps the resolver safe when called directly.
// There is deliberately no truthiness anywhere in this file (JS and PHP must agree on "", "0" and wrong types).
const present = v => v !== undefined && v !== null;
// Plugin-data markers are non-authoritative payload, not identifiers: an empty marker means "no marker data".
const hasMarker = v => typeof v === 'string' && v !== '';

// ctx: { libraryMap, registry, duplicateIds:Set<string>, supportedBindingVersions:string[] }
export function resolveIdentity(occurrence, ctx) {
  const ev = occurrence.identity?.evidence; const rec = occurrence.identity?.binding ?? null; const prior = occurrence.identity?.priorBinding ?? null;
  if (!ev || !ev.read || !ev.node) return result('inaccessible', 'incomplete-traversal');
  const { node, read } = ev;
  if (read.access === 'inaccessible') return result('inaccessible', 'inaccessible-component');
  if (read.access === 'partial' || read.traversalComplete !== true || read.truncatedAtDepth === true) return result('inaccessible', 'incomplete-traversal');
  if (ctx.duplicateIds.has(occurrence.id)) return result('duplicate-identity', 'duplicate-occurrence-id');
  const lm = ctx.libraryMap; const registry = ctx.registry;
  const logicalKnown = id => (lm.bindings ?? []).some(b => b.logicalId === id) && (registry.components ?? []).some(c => c.id === id);
  const supported = v => ctx.supportedBindingVersions.includes(v);
  const entry = read.componentMapEntry;

  // ------------------------------------------------------------------ non-INSTANCE nodes
  if (node.type !== 'INSTANCE') {
    if (entry !== 'not-applicable') return result('contradictory', 'non-instance-component-map-entry', null, '/evidence/read/componentMapEntry');
    if (rec) return result('contradictory', 'binding-on-non-instance', null, '/binding');
    if (prior) {
      if (!supported(prior.version)) return result('unsupported', 'prior-binding-unsupported-version', null, '/priorBinding/version');
      if (!present(prior.logicalId)) return result('ambiguous', 'prior-binding-unattributed', null, '/priorBinding');
      if (!logicalKnown(prior.logicalId)) return result('ambiguous', 'prior-binding-unrecognized-component', null, '/priorBinding/logicalId');
      if (occurrence.component !== null && occurrence.component !== prior.logicalId) return result('contradictory', 'prior-binding-conflict', prior.logicalId, '/priorBinding/logicalId');
      const pb = lm.bindings.find(b => b.logicalId === prior.logicalId); const comp = registry.components.find(c => c.id === prior.logicalId);
      if (present(prior.componentKey) && prior.componentKey !== pb.componentKey) return result('contradictory', 'prior-binding-conflict', prior.logicalId, '/priorBinding/componentKey');
      if (prior.libraryRelease !== lm.library.release || prior.mappingRevision !== comp.mappingRevision || prior.schemaDigest !== comp.schemaDigest) return result('stale-binding', 'stale-prior-binding', prior.logicalId, '/priorBinding');
      return result('ambiguous', 'suspected-detachment', prior.logicalId, '/priorBinding');
    }
    if (present(node.componentKey)) return result('ambiguous', 'non-instance-with-component-key', null, '/evidence/node/componentKey');
    const m = ev.markers ?? {};
    if (hasMarker(m.shared) || hasMarker(m.private)) return result('ambiguous', 'insufficient-detachment-evidence');
    return result('unlinked', 'unlinked');
  }

  // ------------------------------------------------------------------ INSTANCE nodes: component-map evidence against the supplied key
  if (entry === 'not-applicable') return result('contradictory', 'component-map-evidence-contradiction', null, '/evidence/read/componentMapEntry');
  if (entry === 'absent') return present(node.componentKey) ? result('contradictory', 'component-key-without-map-entry', null, '/evidence/node/componentKey') : result('inaccessible', 'missing-component-map-entry');
  if (!present(node.componentKey)) return result('inaccessible', 'missing-component-key');
  const hits = (lm.bindings ?? []).filter(b => b.componentKey === node.componentKey && b.nodeTypes.includes(node.type));
  if (hits.length === 0) return result('unsupported', 'unrecognized-component');
  if (hits.length > 1) return result('ambiguous', 'multiple-bindings');
  const b = hits[0];
  if (occurrence.component !== null && occurrence.component !== b.logicalId) return result('ambiguous', 'component-disagreement', b.logicalId);
  const comp = (registry.components ?? []).find(c => c.id === b.logicalId);
  if (!comp) return result('unsupported', 'unrecognized-component', b.logicalId);
  if (b.mappingRevision !== comp.mappingRevision) return result('contradictory', 'registry-library-map-conflict', b.logicalId, '/binding');
  if (rec) {
    if (!supported(rec.version)) return result('unsupported', 'unsupported-binding-version', b.logicalId, '/binding/version');
    if (present(rec.logicalId) && rec.logicalId !== b.logicalId) return result('contradictory', 'binding-logical-id-mismatch', b.logicalId, '/binding/logicalId');
    if (present(rec.componentKey) && rec.componentKey !== node.componentKey) return result('contradictory', 'binding-component-key-mismatch', b.logicalId, '/binding/componentKey');
    if (rec.libraryRelease !== lm.library.release) return result('stale-binding', 'stale-library-release', b.logicalId, '/binding/libraryRelease');
    if (rec.mappingRevision !== comp.mappingRevision) return result('stale-binding', 'stale-mapping-revision', b.logicalId, '/binding/mappingRevision');
    if (rec.schemaDigest !== comp.schemaDigest) return result('unsupported', 'schema-incompatible', b.logicalId, '/binding/schemaDigest');
  }
  if (prior) {
    if (!supported(prior.version)) return result('unsupported', 'prior-binding-unsupported-version', b.logicalId, '/priorBinding/version');
    if (present(prior.logicalId) && prior.logicalId !== b.logicalId) return result('ambiguous', 'prior-binding-differs', b.logicalId, '/priorBinding/logicalId');
    if (present(prior.componentKey) && prior.componentKey !== node.componentKey) return result('ambiguous', 'prior-binding-differs', b.logicalId, '/priorBinding/componentKey');
  }
  if (b.schemaDigest !== comp.schemaDigest) return result('unsupported', 'schema-incompatible', b.logicalId);
  return result('recognized', 'compatible', b.logicalId);
}
