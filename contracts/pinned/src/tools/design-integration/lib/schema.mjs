// A deliberately small JSON Schema subset interpreter, so the canonical schemas can be checked in PHP and JavaScript with no new
// dependency and with identical results. Mirrored by Validation/SchemaValidator.php.
//
// Keywords: $ref (local "#/$defs/x" or "file.schema.json#/$defs/x"), type (name or list), const, enum, required, properties,
// additionalProperties (false or a schema), items, minItems, maxItems, minLength, maxLength, pattern, minimum, maximum, oneOf.
// Everything else is documentation (title, description, $comment, $id, $schema, $defs) and is ignored. A schema keyword outside this
// list is a defect in the schema and throws, so a typo cannot silently disable a check.
// Findings: schema.type, schema.required, schema.enum, schema.const, schema.additional-property, schema.min-items, schema.max-items,
// schema.min-length, schema.max-length, schema.pattern, schema.minimum, schema.maximum, schema.oneof, limit.exceeded.
import { make } from './findings.mjs';

const KNOWN = new Set(['$ref', 'type', 'const', 'enum', 'required', 'properties', 'additionalProperties', 'items', 'minItems', 'maxItems',
  'minLength', 'maxLength', 'pattern', 'minimum', 'maximum', 'oneOf', 'title', 'description', '$comment', '$id', '$schema', '$defs', 'default', 'examples']);
export const LIMITS = Object.freeze({ maxCollection: 5000, maxNodes: 200000 });

const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);
const isType = (v, t) => (t === 'number' ? typeof v === 'number' : typeOf(v) === t);
const esc = k => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cps = s => [...s].length;

export function validateSchema(value, schemaName, schemas, o = {}) {
  const out = []; const state = { nodes: 0 };
  const resolve = (ref, from) => {
    const [file, frag] = ref.includes('#') ? ref.split('#') : [ref, ''];
    const name = file || from;
    const root = schemas[name]; if (!root) throw new Error(`unresolved schema file ${name}`);
    let node = root;
    for (const part of frag.split('/').filter(Boolean)) { node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')]; }
    if (!node) throw new Error(`unresolved $ref ${ref}`);
    return [node, name];
  };
  const add = (code, path, expected, actual) => out.push(make(code, { path, expected, actual, artifact: o.artifact, contractVersion: o.contractVersion }));

  function walk(v, schema, file, path, depthRef = 0) {
    if (++state.nodes > LIMITS.maxNodes) { if (state.nodes === LIMITS.maxNodes + 1) add('limit.exceeded', path, LIMITS.maxNodes, 'nodes'); return; }
    for (const k of Object.keys(schema)) if (!KNOWN.has(k)) throw new Error(`unsupported schema keyword ${k}`);
    if (schema.$ref) { if (depthRef > 20) throw new Error('$ref chain too deep'); const [s, f] = resolve(schema.$ref, file); return walk(v, s, f, path, depthRef + 1); }
    if (schema.type !== undefined) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (!types.some(t => isType(v, t))) { add('schema.type', path, types.join('|'), typeOf(v)); return; }
    }
    if ('const' in schema && !sameJson(schema.const, v)) add('schema.const', path, schema.const, v);
    if (schema.enum && !schema.enum.some(e => sameJson(e, v))) add('schema.enum', path, schema.enum.map(e => (e === null ? 'null' : String(e))).join('|'), v);
    if (schema.oneOf) {
      const hits = schema.oneOf.filter(s => { const keep = out.length; const n = state.nodes; walk(v, s, file, path); const ok = out.length === keep; out.length = keep; state.nodes = n; return ok; });
      if (hits.length !== 1) add('schema.oneof', path, 'exactly one variant', `${hits.length} variants match`);
    }
    if (typeof v === 'string') {
      if (schema.minLength !== undefined && cps(v) < schema.minLength) add('schema.min-length', path, schema.minLength, cps(v));
      if (schema.maxLength !== undefined && cps(v) > schema.maxLength) add('schema.max-length', path, schema.maxLength, cps(v));
      if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(v)) add('schema.pattern', path, schema.pattern, v);
    }
    if (typeof v === 'number') {
      if (schema.minimum !== undefined && v < schema.minimum) add('schema.minimum', path, schema.minimum, v);
      if (schema.maximum !== undefined && v > schema.maximum) add('schema.maximum', path, schema.maximum, v);
    }
    if (Array.isArray(v)) {
      if (v.length > LIMITS.maxCollection) { add('limit.exceeded', path, LIMITS.maxCollection, v.length); return; }
      if (schema.minItems !== undefined && v.length < schema.minItems) add('schema.min-items', path, schema.minItems, v.length);
      if (schema.maxItems !== undefined && v.length > schema.maxItems) add('schema.max-items', path, schema.maxItems, v.length);
      if (schema.items) v.forEach((item, i) => walk(item, schema.items, file, `${path}/${i}`));
    } else if (v !== null && typeof v === 'object') {
      const keys = Object.keys(v).sort();
      if (keys.length > LIMITS.maxCollection) { add('limit.exceeded', path, LIMITS.maxCollection, keys.length); return; }
      for (const r of [...(schema.required ?? [])].sort()) if (!(r in v)) add('schema.required', `${path}/${esc(r)}`, 'present', 'missing');
      const props = schema.properties ?? {};
      for (const k of Object.keys(props).sort()) if (k in v) walk(v[k], props[k], file, `${path}/${esc(k)}`);
      if (schema.additionalProperties !== undefined) {
        for (const k of keys) {
          if (k in props) continue;
          if (schema.additionalProperties === false) add('schema.additional-property', `${path}/${esc(k)}`, 'declared property', 'undeclared');
          else if (schema.additionalProperties !== true) walk(v[k], schema.additionalProperties, file, `${path}/${esc(k)}`);
        }
      }
    }
  }
  walk(value, schemas[schemaName], schemaName, '');
  return out;
}
