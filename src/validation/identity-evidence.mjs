// Identity-evidence adapter: turns what the Figma Plugin API can read about a node into the `identity.evidence` object of a design-export
// occurrence, and asks the pinned contract resolver what that evidence supports. It performs no Figma calls itself (a plugin collects a
// NodeReading and passes it in), so it runs in plain Node and in tests.
//
// What it must never do: treat a marker as identity, treat a recognised component as permission to change WordPress, or turn missing
// evidence into a confident state. When the reading is incomplete the evidence says so (`traversalComplete: false`, `access: partial`)
// and the resolver fails closed.
//
// @ts-check
import { resolveIdentity } from '../contracts/load.mjs';

/** @typedef {import('../contracts/types').NodeReading} NodeReading */
/** @typedef {import('../contracts/types').IdentityEvidence} IdentityEvidence */
/** @typedef {import('../contracts/types').IdentityResolution} IdentityResolution */
/** @typedef {import('../contracts/types').LibraryMap} LibraryMap */
/** @typedef {import('../contracts/types').BindingRecord} BindingRecord */

/**
 * @param {NodeReading} r
 * @returns {IdentityEvidence}
 */
export function evidenceFromReading(r) {
  const isInstance = r.type === 'INSTANCE';
  /** @type {import('../contracts/types').ComponentMapEntry} */
  const entry = !isInstance ? 'not-applicable' : r.componentKey ? 'present' : 'absent';
  const markers = {};
  if (r.markers && 'shared' in r.markers) markers.shared = r.markers.shared ?? null;
  if (r.markers && 'private' in r.markers) markers.private = r.markers.private ?? null;
  return {
    node: { id: r.id, type: r.type, componentKey: r.componentKey ?? null, componentSetKey: r.componentSetKey ?? null },
    ...(r.markers ? { markers } : {}),
    read: { access: r.mainComponentAccess, traversalComplete: r.traversalComplete, truncatedAtDepth: r.truncatedAtDepth === true, componentMapEntry: entry },
  };
}

/**
 * A row of the DS-01 identity probe (what `tools/identity-probe` posts for each node) as a NodeReading. The probe walks the whole page and
 * reads every main component, so access is `ok` and traversal complete.
 * @param {{node:string,type:string,name:string,shared:string|null,private:string|null,key:string|null}} row
 * @returns {NodeReading}
 */
export function readingFromProbeRow(row) {
  return { id: row.node, type: row.type, name: row.name, componentKey: row.key ?? null, markers: { shared: row.shared || null, private: row.private || null }, mainComponentAccess: 'ok', traversalComplete: true };
}

/**
 * The binding record a plugin would stamp for a binding of the library map.
 * @param {LibraryMap} libraryMap
 * @param {string} componentKey
 * @param {string} bindingVersion
 * @returns {BindingRecord|null}
 */
export function bindingRecordFor(libraryMap, componentKey, bindingVersion = libraryMap.bindingVersion) {
  const b = libraryMap.bindings.find(x => x.componentKey === componentKey);
  return b ? { version: bindingVersion, libraryRelease: libraryMap.library.release, mappingRevision: b.mappingRevision, schemaDigest: b.schemaDigest, logicalId: b.logicalId, componentKey } : null;
}

/**
 * Resolve identity for one reading.
 * @param {NodeReading} reading
 * @param {{libraryMap: LibraryMap, registry: object, supportedBindingVersions: string[], duplicateIds?: Set<string>, occurrenceId?: string, claimedComponent?: string|null, binding?: BindingRecord|null, priorBinding?: BindingRecord|null}} ctx
 * @returns {IdentityResolution}
 */
export function resolveReading(reading, ctx) {
  const occurrence = { id: ctx.occurrenceId ?? reading.id, component: ctx.claimedComponent ?? null, identity: { evidence: evidenceFromReading(reading), binding: ctx.binding ?? null, priorBinding: ctx.priorBinding ?? null } };
  return resolveIdentity(occurrence, { libraryMap: ctx.libraryMap, registry: ctx.registry, duplicateIds: ctx.duplicateIds ?? new Set(), supportedBindingVersions: ctx.supportedBindingVersions });
}

/**
 * Find shared markers that more than one node carries. A clone copies plugin data, so such collisions are expected after duplication and
 * mean the marker alone cannot say which node is the original. Returned for review; nothing is resolved automatically.
 * @param {NodeReading[]} readings
 * @returns {{marker:string,nodes:string[]}[]}
 */
export function markerCollisions(readings) {
  const by = new Map();
  for (const r of readings) { const m = r.markers?.shared; if (m) by.set(m, [...(by.get(m) ?? []), r.id]); }
  return [...by].filter(([, n]) => n.length > 1).map(([marker, nodes]) => ({ marker, nodes })).sort((a, b) => (a.marker < b.marker ? -1 : 1));
}
