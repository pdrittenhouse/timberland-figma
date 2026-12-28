// Effective-schema projection and canonical schemaDigest. DS-04a.
//
// The DS-02 schemaDigest is digestOf(source "as given"); this module defines what the source IS for a Timberland block, so the digest
// answers one question: did anything a mapping could depend on change? It is NOT the 12-character x-tl-content-hash, which stays as the
// existing drift marker, and it carries no tier identity: the same schema content gives the same digest whoever owns it.
//
// Projection (a drop-list: a constraint this module does not know about is RETAINED, so an unfamiliar keyword changes the digest rather
// than slipping past it):
//   dropped   description, title, $comment, x-tl-order, x-tl-instructions            editorial text and field ordering metadata
//             x-tl-best-for, x-tl-avoid-when, x-tl-related, x-tl-provenance          authoring guidance
//             x-tl-acf-group, x-tl-acf-roots, x-tl-tier-root, x-tl-scope             generator / tier bookkeeping (carry paths or tier identity)
//             x-tl-content-hash, x-tl-envelope                                       the short drift hash and the envelope description
//   kept      $id, type, additionalProperties, properties, patternProperties, required, allOf/if/then, anyOf, enum, default, const,
//             x-tl-shape, x-tl-required-when, x-tl-acf-key, x-tl-acf-type, x-tl-clone-parent, x-tl-via-clone, x-tl-unmapped-acf-types
//   order     object keys are sorted by canonicalization; `required` and `enum` are sorted (set semantics); anyOf / allOf keep order
//   block     name, parent, ancestor, allowedBlocks, templateLock, inserter, jsx, usesContext, providesContext: the registration facts a
//             mapping depends on (parent and child restrictions), taken from block.json
import { digestOf } from '../lib/canonical.mjs';

export const PROJECTION = 'timberland-effective-schema/1';

const DROP = new Set([
  'description', 'title', '$comment', 'x-tl-order', 'x-tl-instructions', 'x-tl-best-for', 'x-tl-avoid-when', 'x-tl-related', 'x-tl-provenance',
  'x-tl-acf-group', 'x-tl-acf-roots', 'x-tl-tier-root', 'x-tl-scope', 'x-tl-content-hash', 'x-tl-envelope',
]);
const SET_KEYS = new Set(['required', 'enum']);

// `properties` / `patternProperties` maps hold FIELD NAMES as keys. Projection must not treat a field called "description" or "title" as
// metadata, so those two maps are projected value by value.
function projectSchema(node) {
  if (Array.isArray(node)) return node.map(projectSchema);
  if (node === null || typeof node !== 'object') return node;
  const out = {};
  for (const k of Object.keys(node).sort()) {
    if (DROP.has(k)) continue;
    const v = node[k];
    if ((k === 'properties' || k === 'patternProperties') && v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = Object.fromEntries(Object.keys(v).sort().map(f => [f, projectSchema(v[f])]));
    } else if (SET_KEYS.has(k) && Array.isArray(v)) {
      out[k] = v.map(projectSchema).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    } else out[k] = projectSchema(v);
  }
  return out;
}

/** Registration facts from block.json that constrain where and how a block can be used. */
export function blockFacts(blockJson) {
  const j = blockJson ?? {};
  const f = { name: j.name ?? null };
  for (const k of ['parent', 'ancestor', 'allowedBlocks', 'usesContext', 'providesContext']) if (j[k] !== undefined) f[k] = j[k];
  const acf = j.acf ?? {};
  f.jsx = acf.jsx === true;
  f.inserter = j.supports?.inserter !== false && acf.inserter !== false;
  const tl = j.supports?.timberlandInnerBlocks?.templateLock ?? j.templateLock;
  if (tl !== undefined) f.templateLock = tl;
  return f;
}

/**
 * @param {string} slug
 * @param {object} schema - effective generated schema (buildBlockSchema)
 * @param {object} blockJson - the defining block.json
 * @return {{schemaRef: string, source: object, schemaDigest: string}}
 */
export function schemaSource(slug, schema, blockJson) {
  const source = { projection: PROJECTION, block: blockFacts(blockJson), schema: schema ? projectSchema(schema) : null };
  return { schemaRef: `timberland/block/${slug}`, source, schemaDigest: digestOf(source) };
}

/** Count of top-level properties of the effective schema: the field-counting method used for the Button 150 / 181 comparison. */
export const fieldCount = schema => (schema?.properties ? Object.keys(schema.properties).length : 0);
