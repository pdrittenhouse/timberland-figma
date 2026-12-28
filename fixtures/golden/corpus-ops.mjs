// Golden-corpus case evaluation, SHARED BY THE FRAMEWORK AND THE FIGMA PLUGIN REPOSITORY. This file is exported unchanged into the corpus
// (tests/design-integration/portable/golden/) so both sides apply the same declarative mutations to the same base packages and compare what
// their inspectors decide. It imports nothing: the caller injects the inspectors and the digest helpers (the framework passes its own modules,
// the plugin passes the bundled ones), so a divergence in canonicalization, SHA-256 or validation shows up as a differing result.
//
// Base package files are plain text. A case mutates the PARSED documents with declarative ops, then (unless `repack` is false) recomputes every
// integrity and digest field of the manifests, so that only a semantic check - not a file-hash check - can reject the result.
const enc = new TextEncoder();
const NAMES = { components: 'components.json', mappings: 'mappings.json', sources: 'schema-sources.json', diagnostics: 'diagnostics.json', inventory: 'inventory.json', manifest: 'manifest.json' };
const clone = v => JSON.parse(JSON.stringify(v));
const pretty = v => JSON.stringify(v, null, 2) + '\n';

// A path segment is a string/number, or {by, is} selecting the array element whose property `by` equals `is`.
function walk(root, path) {
  let cur = root;
  for (const seg of path) {
    if (seg !== null && typeof seg === 'object') { cur = cur.find(e => e?.[seg.by] === seg.is); if (cur === undefined) throw new Error('no element ' + JSON.stringify(seg)); }
    else cur = cur[seg];
    if (cur === undefined) throw new Error('missing path segment ' + JSON.stringify(seg));
  }
  return cur;
}
function applyDocOp(docs, op) {
  const root = docs[op.doc]; if (!root) throw new Error('unknown doc ' + op.doc);
  if (op.path.length === 0 && op.op === 'set') { docs[op.doc] = clone(op.value); return; }
  const parent = walk(root, op.path.slice(0, -1)); const last = op.path[op.path.length - 1];
  const key = last !== null && typeof last === 'object' ? parent.findIndex(e => e?.[last.by] === last.is) : last;
  if (key === -1 || key === undefined) throw new Error('no target ' + JSON.stringify(last));
  switch (op.op) {
    case 'set': parent[key] = clone(op.value); break;
    case 'delete': if (Array.isArray(parent)) parent.splice(key, 1); else delete parent[key]; break;
    case 'append': parent[key].push(clone(op.value)); break;
    case 'pop': parent[key].pop(); break;
    case 'slice': parent[key] = parent[key].slice(0, op.count); break;
    default: throw new Error('unknown op ' + op.op);
  }
}
function macro(docs, op) {
  const c = slug => docs.components.components.find(x => x.id === 'timberland/block/' + slug);
  if (op.macro === 'swap-schema-refs') { const a = c(op.a), b = c(op.b); [a.schemaRef, b.schemaRef] = [b.schemaRef, a.schemaRef]; return; }
  if (op.macro === 'copy-source') { docs.sources[c(op.to).schemaRef] = clone(docs.sources[c(op.from).schemaRef]); return; }
  if (op.macro === 'delete-source') { delete docs.sources[c(op.slug).schemaRef]; return; }
  if (op.macro === 'alter-source') { docs.sources[c(op.slug).schemaRef].schema.properties.zz_extra = { type: 'string' }; return; }
  if (op.macro === 'set-source') { docs.sources[c(op.slug).schemaRef] = clone(op.value); return; }
  if (op.macro === 'add-unreferenced-source') { docs.sources['timberland://schema/orphan'] = { projection: 'timberland-effective-schema/1', block: { name: 'acf/orphan' }, schema: null }; return; }
  if (op.macro === 'first-needs-mapping') { const x = docs.components.components.find(y => y.readiness === 'needs-mapping'); op.then(x, docs); return; }
  throw new Error('unknown macro ' + op.macro);
}

/** @param base {tokens: {name: text}, components: {name: text}}  @param lib {digestOf, digestOfBytes, mappingSetDigest, inventoryDigest} */
export function materialize(base, spec, lib) {
  const tdocs = Object.fromEntries(Object.entries(base.tokens).map(([k, v]) => [k, JSON.parse(v)]));
  const cdocs = Object.fromEntries(Object.entries(NAMES).map(([k, f]) => [k, JSON.parse(base.components[f])]));
  for (const op of spec.tokenOps ?? []) applyDocOp({ tokens: tdocs['tokens.json'], diagnostics: tdocs['diagnostics.json'], manifest: tdocs['manifest.json'] }, op);
  for (const op of spec.ops ?? []) (op.macro ? macro : applyDocOp)(cdocs, op);
  const tokText = { 'tokens.json': pretty(tdocs['tokens.json']), 'diagnostics.json': pretty(tdocs['diagnostics.json']) };
  const tm = tdocs['manifest.json'];
  if (spec.repack !== false) {
    tm.files = Object.fromEntries(Object.entries(tokText).map(([f, t]) => [f, lib.digestOfBytes(enc.encode(t))]));
    tm.documentDigest = lib.digestOf(tdocs['tokens.json']); tm.contentDigest = lib.digestOf({ modes: tdocs['tokens.json'].modes, tokens: tdocs['tokens.json'].tokens }); tm.tokenCount = Object.keys(tdocs['tokens.json'].tokens).length;
  }
  const cText = Object.fromEntries(['components', 'mappings', 'sources', 'diagnostics', 'inventory'].map(k => [NAMES[k], pretty(cdocs[k])]));
  const cm = cdocs.manifest;
  if (spec.repack !== false) {
    cm.files = Object.fromEntries(Object.entries(cText).map(([f, t]) => [f, lib.digestOfBytes(enc.encode(t))]));
    cm.componentsDigest = lib.digestOf(cdocs.components); cm.mappingSetDigest = lib.mappingSetDigest(cdocs.mappings); cm.inventoryDigest = lib.inventoryDigest(cdocs.components); cm.schemaSourcesDigest = lib.digestOf(cdocs.sources);
  }
  const members = { tokens: { ...tokText, 'manifest.json': pretty(tm) }, components: { ...cText, 'manifest.json': pretty(cdocs.manifest) } };
  const bytes = { tokens: Object.fromEntries(Object.entries(members.tokens).map(([k, v]) => [k, enc.encode(v)])), components: Object.fromEntries(Object.entries(members.components).map(([k, v]) => [k, enc.encode(v)])) };
  // member-level (byte) operations
  for (const m of spec.memberOps ?? []) {
    const set = bytes[m.package];
    if (m.op === 'drop') delete set[m.name];
    else if (m.op === 'replace-text') set[m.name] = enc.encode(m.text);
    else if (m.op === 'replace-bytes') set[m.name] = Uint8Array.from(m.bytes);
    else if (m.op === 'oversize') set[m.name] = enc.encode(new TextDecoder().decode(set[m.name]) + ' '.repeat(m.pad));
    else if (m.op === 'edit-text') set[m.name] = enc.encode(new TextDecoder().decode(set[m.name]).replace(m.find, m.replace));
    else if (m.op === 'rename') { set[m.to] = set[m.name]; delete set[m.name]; }
    else if (m.op === 'add') set[m.name] = enc.encode(m.text);
    else throw new Error('unknown member op ' + m.op);
  }
  const entries = pkg => [...Object.entries(bytes[pkg]).map(([name, b]) => ({ name, bytes: b })), ...(spec.duplicates ?? []).filter(d => d.package === pkg).map(d => ({ name: d.name, bytes: bytes[pkg][d.name] ?? enc.encode('{}') }))];
  return { entries, tokenDoc: tdocs['tokens.json'] };
}

const keyOf = f => `${f.severity} ${f.code} ${f.subject}`;
/** Evaluate a case with injected inspectors. Returns the comparable verdict: acceptance and the sorted finding keys of both packages. */
export function evaluate(base, spec, lib, inspect) {
  const m = materialize(base, spec, lib);
  const contracts = inspect.contracts;
  const tokenResult = inspect.inspectTokenPackage({ entries: m.entries('tokens'), contracts });
  const supplied = spec.tokens === 'none' ? undefined : tokenResult.accepted ? tokenResult.documents.tokens : undefined;
  const comp = inspect.inspectComponentPackage({ entries: m.entries('components'), contracts, tokens: supplied });
  return { tokenPackage: { accepted: tokenResult.accepted, findings: tokenResult.findings.map(keyOf).sort() }, componentPackage: { accepted: comp.accepted, findings: comp.findings.map(keyOf).sort(), tokenEvidence: comp.tokenEvidence } };
}
