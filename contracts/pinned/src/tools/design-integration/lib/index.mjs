// Entry points: load the contracts, validate one document. Mirrored by Validation/DocumentValidator.php.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from './strict-json.mjs';
import { setCatalogue, make, report, sortFindings } from './findings.mjs';
import { validateSchema } from './schema.mjs';
import { relational } from './rules.mjs';
import { indexVariables } from './variables.mjs';

export const CONTRACTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../DesignIntegration');

export function readJsonFile(file) {
  const buf = fs.readFileSync(file);
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return { ok: false, code: 'json.invalid-unicode', message: 'input is not valid UTF-8', offset: 0 }; }
  return parseStrict(text);
}
const must = file => { const r = readJsonFile(file); if (!r.ok) throw new Error(`${file}: ${r.code} ${r.message}`); return r.value; };

export function loadContracts(dir = CONTRACTS_DIR) {
  const versions = must(path.join(dir, 'Contracts/contract-versions.json'));
  const catalogue = must(path.join(dir, 'Contracts/findings.json')); setCatalogue(catalogue);
  const schemas = {};
  for (const f of fs.readdirSync(path.join(dir, 'Contracts/schemas')).sort()) if (f.endsWith('.schema.json')) schemas[f] = must(path.join(dir, 'Contracts/schemas', f));
  const vocab = must(path.join(dir, 'Mappings/transforms.json'));
  return { dir, versions, catalogue, schemas, vocab };
}

// Context documents a kind is validated against. A check that cannot run never produces an accepted result: a missing required
// document is `context.missing`; a supplied one that is malformed, of the wrong kind or of an unsupported version is `context.invalid`
// (shape and version only; relational validation of the context document is its own run).
export const REQUIRED_CONTEXT = Object.freeze({
  mapping: ['registry'], 'library-map': ['registry'], 'design-export': ['registry', 'libraryMap'],
  'page-intent': ['export', 'registry', 'mapping', 'libraryMap'], 'sync-companion': ['export', 'mapping'], bundle: ['registry'],
});
export const CONTEXT_KIND = Object.freeze({ registry: 'components', mapping: 'mapping', libraryMap: 'library-map', tokens: 'tokens', variableExport: 'variable-export', export: 'design-export', bundle: 'bundle' });
function checkContext(kind, ctx, C, so) {
  const out = []; const F = (code, k, extra) => out.push(make(code, { ...so, path: '/context/' + k, ...extra }));
  for (const k of REQUIRED_CONTEXT[kind] ?? []) if (ctx[k] === undefined || ctx[k] === null) F('context.missing', k, { expected: k, actual: 'none supplied' });
  for (const k of Object.keys(CONTEXT_KIND).sort()) {
    const d = ctx[k]; if (d === undefined || d === null) continue;
    const want = CONTEXT_KIND[k]; const entry = C.versions.kinds[want]; const c = d && typeof d === 'object' && !Array.isArray(d) ? d.contract : undefined;
    if (!c || typeof c !== 'object' || c.kind !== want) { F('context.invalid', k, { expected: want, actual: `${k}: wrong or missing contract kind` }); continue; }
    if (!entry.supported.includes(c.version)) { F('context.invalid', k, { expected: want + ' ' + entry.supported.join('|'), actual: `${k}: unsupported version ${c.version}` }); continue; }
    const shape = validateSchema(d, entry.schema, C.schemas, { artifact: null, contractVersion: c.version });
    if (shape.length > 0) F('context.invalid', k, { expected: want, actual: `${k}: ${shape[0].code} at ${shape[0].path}` });
  }
  return out;
}

// Which context documents each kind's relational rules read. A supplied document in the (transitive) closure of what the primary
// kind consumes must be SEMANTICALLY compatible, not just well-formed, before the primary document may rely on it (DS02-R04).
// Documents the kind does not read are never semantically checked and never required. Mirrored by DocumentValidator.php.
export const CONSUMES = Object.freeze({
  tokens: ['bundle'], components: ['tokens'], mapping: ['registry'], 'library-map': ['registry', 'tokens'], 'variable-export': [],
  'design-export': ['registry', 'libraryMap', 'tokens', 'variableExport'], 'page-intent': ['export', 'registry', 'mapping', 'libraryMap'],
  'sync-companion': ['export', 'mapping'], bundle: ['registry'],
});
const CONSUMES_BY_NAME = Object.freeze({ registry: CONSUMES.components, mapping: CONSUMES.mapping, libraryMap: CONSUMES['library-map'], tokens: CONSUMES.tokens,
  variableExport: CONSUMES['variable-export'], export: CONSUMES['design-export'], bundle: CONSUMES.bundle });
// Subject documents (a design export, a bundle) are bound to their consumers by digest and read for ids only; their own relational
// validity is their own run, so they are not semantically re-checked as context (see the guide, "Validation context").
const SUBJECT = new Set(['export', 'bundle']);
const runtimeCtx = (c, C) => { const rc = { ...c, vocab: C.vocab, versions: C.versions }; if (rc.variableExport) rc.variableIndex = indexVariables(rc.variableExport); return rc; };

// Semantic stage. Each supplied, shape-valid context document in the closure is checked ONCE, against only the context it itself
// consumes (no recursion into that document's own context checks, so no loops). Its own error findings become `context.incompatible`
// at /context/<name><inner path>, naming the inner code. If the document's own required context is not supplied its compatibility
// cannot be established: `context.unverifiable` (a warning; never proof of compatibility).
function contextSemantics(kind, ctx, C, so) {
  const out = []; const closure = new Set(); const todo = [...(CONSUMES[kind] ?? [])];
  while (todo.length) { const n = todo.shift(); if (closure.has(n) || SUBJECT.has(n)) continue; closure.add(n); for (const m of CONSUMES_BY_NAME[n] ?? []) todo.push(m); }
  for (const n of [...closure].sort()) {
    const d = ctx[n]; if (d === undefined || d === null) continue;
    const k = CONTEXT_KIND[n]; const sub = {};
    for (const m of CONSUMES_BY_NAME[n] ?? []) if (ctx[m] !== undefined && ctx[m] !== null) sub[m] = ctx[m];
    if (ctx.schemaSources) sub.schemaSources = ctx.schemaSources;
    if (n === 'bundle' && ctx.artifacts) sub.artifacts = ctx.artifacts;
    const missing = (REQUIRED_CONTEXT[k] ?? []).filter(m => sub[m] === undefined);
    if (missing.length > 0) { out.push(make('context.unverifiable', { ...so, path: '/context/' + n, expected: missing.join('|'), actual: `${n}: semantic compatibility not established, ${missing.join('|')} not supplied` })); continue; }
    for (const f of relational(k, d, runtimeCtx(sub, C), { artifact: null })) if (f.severity === 'error')
      out.push(make('context.incompatible', { ...so, path: '/context/' + n + f.path, expected: f.code }));
  }
  return out;
}

export function validateDocument(kind, doc, ctx, o = {}) {
  const C = ctx.contracts; const artifact = o.artifact ?? null;
  const entry = C.versions.kinds[kind];
  const mk = (code, extra = {}) => report(kind, doc?.contract?.version ?? null, artifact, [make(code, { artifact, contractVersion: doc?.contract?.version ?? null, path: '/contract', ...extra })]);
  if (!entry) return mk('contract.unknown-kind', { actual: kind });
  const c = doc && typeof doc === 'object' && !Array.isArray(doc) ? doc.contract : undefined;
  if (c && typeof c === 'object' && typeof c.kind === 'string' && typeof c.version === 'string') {
    if (c.kind !== kind) return mk('contract.kind-mismatch', { path: '/contract/kind', expected: kind, actual: c.kind });
    if (!entry.supported.includes(c.version)) return mk('contract.unsupported-version', { path: '/contract/version', expected: entry.supported.join('|'), actual: c.version });
  }
  const so = { artifact, contractVersion: c?.version ?? null };
  const shape = validateSchema(doc, entry.schema, C.schemas, so);
  if (shape.length > 0) return report(kind, c?.version ?? null, artifact, shape);
  const bad = checkContext(kind, ctx, C, so);
  if (bad.length > 0) return report(kind, c.version, artifact, bad);
  const sem = contextSemantics(kind, ctx, C, so);
  return report(kind, c.version, artifact, [...sem, ...relational(kind, doc, runtimeCtx(ctx, C), { artifact })]);
}
export { sortFindings };
