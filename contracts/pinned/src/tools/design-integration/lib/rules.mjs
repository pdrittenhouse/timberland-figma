// Cross-document and semantic rules. The JSON Schemas check shape; these check meaning: references, aliases, cycles, nesting, digests,
// coverage, identity. Mirrored by Validation/Rules.php: same order, same codes, same paths. Pure functions of (document, context): nothing is
// executed, nothing is read from disk or the network, and a document can name nothing the context does not already hold.
import { make } from './findings.mjs';
import { digestOf } from './canonical.mjs';
import { resolveIdentity } from './identity.mjs';
import { indexVariables, resolveVariable } from './variables.mjs';
import * as D from './digests.mjs';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const keys = o => Object.keys(o).sort(cmp);
const esc = k => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const ID = /^[a-z0-9][a-z0-9._:/-]*$/;
const ALIAS = /^\{([^{}]+)\}$/;
export const aliasTarget = v => { const m = typeof v === 'string' ? ALIAS.exec(v) : null; return m ? m[1] : null; };

// Out-degree <= 1 graphs (alias chains, parent chains): which nodes lie on a cycle.
export function functionalCycles(ids, next) {
  const onCycle = new Set(); const done = new Set();
  for (const start of ids) {
    if (done.has(start)) continue;
    const path = []; const at = new Map(); let n = start;
    while (n !== undefined && n !== null && !done.has(n) && !at.has(n)) { at.set(n, path.length); path.push(n); n = next(n); }
    if (n !== undefined && n !== null && at.has(n)) for (const m of path.slice(at.get(n))) onCycle.add(m);
    for (const m of path) done.add(m);
  }
  return onCycle;
}

export function urlProblem(u, schemes) {
  if (typeof u !== 'string' || u === '' || [...u].length > 2048) return true;
  if (/[\u0000-\u0020\u007f]/.test(u)) return true;
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(u);
  if (!m) return !/^(\/(?!\/)|#|\?)/.test(u);
  if (!schemes.includes(m[1].toLowerCase())) return true;
  return /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*@/.test(u);
}

export function relational(kind, doc, ctx, o) {
  const out = []; const ver = doc.contract.version;
  const F = (code, path, extra = {}) => out.push(make(code, { path, artifact: o.artifact, contractVersion: ver, ...extra }));
  const fn = { tokens, components, mapping, 'library-map': libraryMap, 'variable-export': variableExport, 'design-export': designExport,
    'page-intent': pageIntent, 'sync-companion': companion, bundle }[kind];
  if (fn) fn(doc, ctx, F);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- tokens
function tokens(doc, ctx, F) {
  const modeIds = doc.modes.map(m => m.id);
  if (new Set(modeIds).size !== modeIds.length) F('ref.duplicate-id', '/modes', { actual: 'duplicate mode id' });
  if (doc.modes.length > 1 && doc.modes.filter(m => m.default === true).length !== 1) F('token.modes-invalid', '/modes', { expected: 'exactly one default mode', actual: doc.modes.filter(m => m.default === true).length });
  const tiers = ctx.bundle ? ctx.bundle.tiers.map(t => t.id) : null;
  const names = keys(doc.tokens); const base = '/tokens/';
  const next = n => aliasTarget(doc.tokens[n].$value) ?? undefined;
  const cyc = functionalCycles(names.filter(n => aliasTarget(doc.tokens[n].$value)), n => { const t = next(n); return t !== undefined && t in doc.tokens ? t : undefined; });
  for (const n of names) {
    const t = doc.tokens[n]; const ext = t.$extensions.timberland; const p = base + esc(n);
    if (!ID.test(n) || n.length > 128) F('token.invalid-key', p, { expected: 'lowercase dotted token path', actual: n });
    const a = aliasTarget(t.$value);
    if (ext.origin === 'alias' && !a) F('token.origin-mismatch', `${p}/$extensions/timberland/origin`, { expected: 'alias reference in $value', actual: 'literal' });
    if (ext.origin !== 'alias' && a) F('token.origin-mismatch', `${p}/$extensions/timberland/origin`, { expected: 'alias', actual: ext.origin });
    if (ext.origin === 'unsupported' && ext.resolution.status !== 'unsupported') F('token.origin-mismatch', `${p}/$extensions/timberland/resolution/status`, { expected: 'unsupported', actual: ext.resolution.status });
    if (ext.resolution.status !== 'resolved' && 'value' in ext.resolution) F('token.unresolved-literalized', `${p}/$extensions/timberland/resolution/value`, { expected: 'no value while ' + ext.resolution.status, actual: 'value present' });
    if (a !== null) {
      if (!(a in doc.tokens)) F('token.alias-missing', `${p}/$value`, { expected: 'existing token', actual: a });
      else {
        if (doc.tokens[a].$type !== t.$type) F('token.alias-type-mismatch', `${p}/$value`, { expected: t.$type, actual: doc.tokens[a].$type });
        if (cyc.has(n)) F('token.alias-cycle', `${p}/$value`, { actual: a });
      }
    }
    if (tiers && !tiers.includes(ext.tier)) F('token.unknown-tier', `${p}/$extensions/timberland/tier`, { expected: tiers.join('|'), actual: ext.tier });
    for (const m of keys(ext.modes ?? {})) {
      if (!modeIds.includes(m)) F('token.unsupported-mode', `${p}/$extensions/timberland/modes/${esc(m)}`, { expected: modeIds.join('|'), actual: m });
      const ma = aliasTarget(ext.modes[m].$value);
      if (ma !== null && !(ma in doc.tokens)) F('token.alias-missing', `${p}/$extensions/timberland/modes/${esc(m)}/$value`, { expected: 'existing token', actual: ma });
    }
  }
}

// ------------------------------------------------------------------------------------------------------------- components
function components(doc, ctx, F) {
  const seen = new Map(); const ids = new Set(doc.components.map(c => c.id));
  doc.components.forEach((c, i) => {
    const p = `/components/${i}`;
    if (seen.has(c.id)) F('ref.duplicate-id', `${p}/id`, { actual: c.id }); else seen.set(c.id, i);
    for (const rel of ['parents', 'ancestors', 'children']) (c[rel] ?? []).forEach((x, j) => { if (!ids.has(x)) F('registry.unknown-reference', `${p}/${rel}/${j}`, { expected: 'registered component', actual: x }); });
    c.slots.forEach((s, j) => (s.allowedChildren ?? []).forEach((x, k) => { if (!ids.has(x)) F('registry.unknown-reference', `${p}/slots/${j}/allowedChildren/${k}`, { expected: 'registered component', actual: x }); }));
    const slotIds = c.slots.map(s => s.id); if (new Set(slotIds).size !== slotIds.length) F('ref.duplicate-id', `${p}/slots`, { actual: 'duplicate slot id' });
    c.slots.forEach((s, j) => { if (s.max !== null && s.max < s.min) F('registry.slot-invalid', `${p}/slots/${j}`, { expected: 'max >= min', actual: `${s.min}..${s.max}` }); });
    const propIds = c.properties.map(x => x.id); if (new Set(propIds).size !== propIds.length) F('ref.duplicate-id', `${p}/properties`, { actual: 'duplicate property id' });
    const fieldNames = c.schemaFields ? c.schemaFields.map(f => f.name) : null;
    c.properties.forEach((x, j) => {
      const pp = `${p}/properties/${j}`;
      if (x.type === 'enum' && !x.values) F('registry.property-invalid', `${pp}/values`, { expected: 'values for an enum property', actual: 'missing' });
      if (x.field !== undefined && fieldNames && !fieldNames.includes(x.field)) F('registry.unknown-field', `${pp}/field`, { expected: 'a field of the effective schema', actual: x.field });
      if (x.conditionalOn && !propIds.includes(x.conditionalOn.property)) F('ref.missing', `${pp}/conditionalOn/property`, { expected: 'property of this component', actual: x.conditionalOn.property });
    });
    if (c.readiness === 'ready' && !(c.registration.state === 'runtime-verified' && c.registration.evidence)) F('registry.ready-without-runtime-evidence', `${p}/readiness`, { expected: 'runtime-verified registration with evidence', actual: c.registration.state });
    if (ctx.schemaSources && c.schemaRef in ctx.schemaSources && D.schemaDigest(ctx.schemaSources[c.schemaRef]) !== c.schemaDigest) F('registry.stale-schema-digest', `${p}/schemaDigest`, { expected: D.schemaDigest(ctx.schemaSources[c.schemaRef]), actual: c.schemaDigest });
    if (ctx.tokens) (c.tokenDependencies ?? []).forEach((t, j) => { if (!(t in ctx.tokens.tokens)) F('ref.missing', `${p}/tokenDependencies/${j}`, { expected: 'existing token', actual: t }); });
  });
}

// ----------------------------------------------------------------------------------------------------------------- mapping
const byId = list => { const m = new Map(); for (const x of list) if (!m.has(x.id)) m.set(x.id, x); return m; };
function mapping(doc, ctx, F) {
  const vocab = ctx.vocab; const reg = ctx.registry; const comps = byId(reg.components);
  const targetToComp = new Map(); for (const c of reg.components) if (!targetToComp.has(c.target.name)) targetToComp.set(c.target.name, c);
  if (doc.vocabularyVersion !== vocab.version) F('mapping.unknown-vocabulary-version', '/vocabularyVersion', { expected: vocab.version, actual: doc.vocabularyVersion });
  const ids = new Set(); const comp2 = new Set();
  doc.mappings.forEach((m, i) => {
    const p = `/mappings/${i}`;
    if (ids.has(m.id)) F('ref.duplicate-id', `${p}/id`, { actual: m.id }); ids.add(m.id);
    if (comp2.has(m.component)) F('mapping.duplicate-component', `${p}/component`, { actual: m.component }); comp2.add(m.component);
    const c = comps.get(m.component);
    if (!c) { F('mapping.unknown-component', `${p}/component`, { expected: 'registered component', actual: m.component }); return; }
    if (m.componentSchemaDigest !== c.schemaDigest) F('mapping.stale-schema-digest', `${p}/componentSchemaDigest`, { expected: c.schemaDigest, actual: m.componentSchemaDigest });
    if (m.revision !== c.mappingRevision) F('mapping.revision-mismatch', `${p}/revision`, { expected: c.mappingRevision, actual: m.revision });
    if (c.readiness !== 'ready') F('mapping.component-not-ready', `${p}/component`, { expected: 'ready', actual: c.readiness });
    if (m.kind === 'one-to-one' && (m.recipe.children ?? []).length > 0) F('mapping.kind-mismatch', `${p}/kind`, { expected: 'one-to-many', actual: 'one-to-one' });
    const props = new Map(c.properties.map(x => [x.id, x])); const mapped = new Set();
    const excl = new Set(m.exclusions ?? []); const prev = new Set(m.previewOnly ?? []);
    const slotsSeen = new Set();
    const visit = (node, np, isRoot, parentComp) => {
      if (slotsSeen.has(node.slot)) F('mapping.duplicate-slot', `${np}/slot`, { actual: node.slot }); slotsSeen.add(node.slot);
      const bc = targetToComp.get(node.block);
      if (isRoot) { if (node.block !== c.target.name) F('mapping.unknown-target', `${np}/block`, { expected: c.target.name, actual: node.block }); }
      else if (node.wrapper === true) { if (!vocab.wrapperBlocks.includes(node.block)) F('mapping.unknown-target', `${np}/block`, { expected: vocab.wrapperBlocks.join('|'), actual: node.block }); }
      else if (!bc) F('mapping.unknown-target', `${np}/block`, { expected: 'a registered block target or allowlisted wrapper', actual: node.block });
      else if ((bc.parents ?? []).length > 0 && !bc.parents.includes(parentComp.id)) F('mapping.invalid-child', `${np}/block`, { expected: bc.parents.join('|'), actual: parentComp.id });
      if (node.repeatFor !== undefined && !parentComp.slots.some(s => s.id === node.repeatFor)) F('mapping.unknown-slot', `${np}/repeatFor`, { expected: 'slot of ' + parentComp.id, actual: node.repeatFor });
      const own = isRoot ? c : (bc ?? null);
      for (const kindName of ['fields', 'attributes']) (node[kindName] ?? []).forEach((b, j) => {
        const bp = `${np}/${kindName}/${j}`;
        const src = ['property', 'slot', 'literal'].filter(k => k in b.from); const dst = ['field', 'attribute'].filter(k => k in b.to);
        if (src.length !== 1 || dst.length !== 1) F('mapping.invalid-binding', bp, { expected: 'one source and one destination', actual: `${src.length} source, ${dst.length} destination` });
        if ('property' in b.from) {
          const pr = props.get(b.from.property); mapped.add(b.from.property);
          if (!pr) F('mapping.unknown-property', `${bp}/from/property`, { expected: 'property of ' + c.id, actual: b.from.property });
          else {
            if (pr.previewOnly === true || prev.has(b.from.property)) F('mapping.preview-only-mapped', `${bp}/from/property`, { actual: b.from.property });
            if (pr.unsupported === true) F('mapping.unsupported-property-mapped', `${bp}/from/property`, { actual: b.from.property });
            if (excl.has(b.from.property)) F('mapping.excluded-mapped', `${bp}/from/property`, { actual: b.from.property });
            if (b.transform.name === 'enum' && b.transform.args && b.transform.args.map && pr.values) for (const mk of keys(b.transform.args.map)) if (!pr.values.includes(mk)) F('mapping.invalid-enum-map', `${bp}/transform/args/map/${esc(mk)}`, { expected: pr.values.join('|'), actual: mk });
          }
        }
        if ('field' in b.to && own && own.schemaFields) {
          const f = own.schemaFields.find(x => x.name === b.to.field);
          if (!f) F('mapping.invalid-field', `${bp}/to/field`, { expected: 'a field of the effective schema of ' + own.id, actual: b.to.field });
          else if (b.to.subkey !== undefined && !(f.subkeys ?? []).includes(b.to.subkey)) F('mapping.invalid-field', `${bp}/to/subkey`, { expected: (f.subkeys ?? []).join('|') || 'no subkeys', actual: b.to.subkey });
        }
        const tdef = vocab.transforms[b.transform.name];
        if (!tdef) F('mapping.unknown-transform', `${bp}/transform/name`, { expected: keys(vocab.transforms).join('|'), actual: b.transform.name });
        else {
          for (const ak of keys(b.transform.args ?? {})) if (!tdef.args.includes(ak)) F('mapping.unknown-transform-arg', `${bp}/transform/args/${esc(ak)}`, { expected: tdef.args.join('|') || 'none', actual: ak });
          if (b.transform.name === 'url' && Array.isArray(b.transform.args?.schemes)) b.transform.args.schemes.forEach((s, k) => { if (!vocab.urlSchemes.includes(s)) F('mapping.unsafe-url-scheme', `${bp}/transform/args/schemes/${k}`, { expected: vocab.urlSchemes.join('|'), actual: s }); });
        }
      });
      (node.children ?? []).forEach((ch, j) => visit(ch, `${np}/children/${j}`, false, own ?? parentComp));
    };
    visit(m.recipe, `${p}/recipe`, true, c);
    for (const x of c.properties) if (x.required && !x.previewOnly && !x.unsupported && !x.conditionalOn && !mapped.has(x.id) && !excl.has(x.id)) F('mapping.required-property-unmapped', `${p}/recipe`, { expected: 'a binding for ' + x.id, actual: 'unmapped' });
  });
}

// ------------------------------------------------------------------------------------------------------------- library map
function libraryMap(doc, ctx, F) {
  const vocab = ctx.vocab; const reg = ctx.registry; const comps = byId(reg.components);
  if (!ctx.versions.bindingVersions.supported.includes(doc.bindingVersion)) F('binding.unsupported-version', '/bindingVersion', { expected: ctx.versions.bindingVersions.supported.join('|'), actual: doc.bindingVersion });
  if ((doc.library.retired ?? []).includes(doc.library.release)) F('binding.retired-release', '/library/release', { actual: doc.library.release });
  const keysSeen = new Map();
  doc.bindings.forEach((b, i) => {
    const p = `/bindings/${i}`;
    if (keysSeen.has(b.componentKey)) F('binding.duplicate-key', `${p}/componentKey`, { actual: b.componentKey }); else keysSeen.set(b.componentKey, i);
    b.nodeTypes.forEach((t, j) => { if (!vocab.nodeTypes.bindable.includes(t)) F('binding.node-type-ineligible', `${p}/nodeTypes/${j}`, { expected: vocab.nodeTypes.bindable.join('|'), actual: t }); });
    const c = comps.get(b.logicalId);
    if (!c) { F('binding.unknown-logical-id', `${p}/logicalId`, { expected: 'registered component', actual: b.logicalId }); return; }
    if (b.schemaDigest !== c.schemaDigest) F('binding.stale-schema-digest', `${p}/schemaDigest`, { expected: c.schemaDigest, actual: b.schemaDigest });
    if (b.mappingRevision !== c.mappingRevision) F('binding.stale-mapping-revision', `${p}/mappingRevision`, { expected: c.mappingRevision, actual: b.mappingRevision });
    (b.properties ?? []).forEach((x, j) => { if (!c.properties.some(q => q.id === x.property)) F('binding.unknown-property', `${p}/properties/${j}/property`, { expected: 'property of ' + c.id, actual: x.property }); });
    (b.nestedBindings ?? []).forEach((x, j) => {
      if (!c.slots.some(s => s.id === x.slot)) F('binding.invalid-nested', `${p}/nestedBindings/${j}/slot`, { expected: 'slot of ' + c.id, actual: x.slot });
      if (!comps.has(x.logicalId)) F('binding.invalid-nested', `${p}/nestedBindings/${j}/logicalId`, { expected: 'registered component', actual: x.logicalId });
    });
    if (ctx.tokens) (b.variableBindings ?? []).forEach((x, j) => { if (!(x.token in ctx.tokens.tokens)) F('ref.missing', `${p}/variableBindings/${j}/token`, { expected: 'existing token', actual: x.token }); });
  });
}

// ----------------------------------------------------------------------------------------------------------- variable export
function variableExport(doc, ctx, F) {
  const cids = new Set(); const vids = new Set();
  doc.collections.forEach((c, i) => {
    const p = `/collections/${i}`;
    if (cids.has(c.id)) F('ref.duplicate-id', `${p}/id`, { actual: c.id }); cids.add(c.id);
    const mids = c.modes.map(m => m.id);
    if (!mids.includes(c.defaultMode)) F('variable.mode-missing', `${p}/defaultMode`, { expected: mids.join('|'), actual: c.defaultMode });
    if (c.accessible === false && !(doc.coverage.status === 'partial' && (doc.coverage.inaccessibleCollections ?? []).includes(c.id))) F('variable.coverage-inconsistent', `${p}/accessible`, { expected: 'partial coverage listing this collection', actual: doc.coverage.status });
    c.variables.forEach((v, j) => {
      const vp = `${p}/variables/${j}`;
      if (vids.has(v.id)) F('ref.duplicate-id', `${vp}/id`, { actual: v.id }); vids.add(v.id);
      for (const m of keys(v.values)) if (!mids.includes(m)) F('variable.mode-missing', `${vp}/values/${esc(m)}`, { expected: mids.join('|'), actual: m });
      if (c.accessible === false) for (const m of keys(v.values)) if (v.values[m].kind !== 'unresolved') F('variable.unresolved-literalized', `${vp}/values/${esc(m)}`, { expected: 'unresolved while the collection is inaccessible', actual: v.values[m].kind });
    });
  });
  for (const k of keys(doc.selectedModes)) {
    const c = doc.collections.find(x => x.id === k);
    if (!c) F('ref.missing', `/selectedModes/${esc(k)}`, { expected: 'collection', actual: k });
    else if (!c.modes.some(m => m.id === doc.selectedModes[k])) F('variable.mode-missing', `/selectedModes/${esc(k)}`, { expected: c.modes.map(m => m.id).join('|'), actual: doc.selectedModes[k] });
  }
  for (const k of doc.coverage.inaccessibleCollections ?? []) if (!cids.has(k)) F('ref.missing', '/coverage/inaccessibleCollections', { expected: 'collection', actual: k });
  const index = indexVariables(doc);
  doc.collections.forEach((c, i) => c.variables.forEach((v, j) => {
    for (const m of keys(v.values)) {
      if (!c.modes.some(x => x.id === m)) continue;
      const vp = `/collections/${i}/variables/${j}/values/${esc(m)}`; const r = resolveVariable(doc, v.id, m, index);
      if (r.status === 'cycle') F('variable.alias-cycle', vp, { actual: v.id });
      else if (r.status === 'missing-variable') F('variable.alias-missing', vp, { expected: 'existing variable', actual: r.chain[r.chain.length - 1] });
      else if (r.status === 'missing-mode' && v.values[m].kind === 'alias') F('variable.mode-missing', vp, { actual: m });
      else if (r.status === 'resolved' && v.values[m].kind === 'alias') {
        const last = index.vars.get(r.chain[r.chain.length - 1]);
        if (last && last.variable.type !== v.type) F('variable.alias-type-mismatch', vp, { expected: v.type, actual: last.variable.type });
      } else if (r.status === 'unresolved' && c.accessible !== false && doc.coverage.status === 'complete') F('variable.coverage-inconsistent', vp, { expected: 'partial coverage', actual: 'complete' });
    }
  }));
}

// ------------------------------------------------------------------------------------------------------------ design export
function designExport(doc, ctx, F) {
  const reg = ctx.registry; const comps = byId(reg.components); const vocab = ctx.vocab;
  if (doc.exportSchemaVersion !== undefined && !ctx.versions.exportSchemaVersions.supported.includes(doc.exportSchemaVersion)) F('export.unsupported-export-schema', '/exportSchemaVersion', { expected: ctx.versions.exportSchemaVersions.supported.join('|'), actual: doc.exportSchemaVersion });
  if (doc.bindingVersion !== undefined && !ctx.versions.bindingVersions.supported.includes(doc.bindingVersion)) F('binding.unsupported-version', '/bindingVersion', { expected: ctx.versions.bindingVersions.supported.join('|'), actual: doc.bindingVersion });
  const vps = new Set(doc.viewports.map(v => v.id));
  if (vps.size !== doc.viewports.length) F('ref.duplicate-id', '/viewports', { actual: 'duplicate viewport id' });
  // coverage
  const regionIds = new Set(doc.coverage.regions.map(r => r.id));
  doc.coverage.regions.forEach((r, i) => {
    const incomplete = (r.omittedNodes ?? []).length > 0 || (r.missingDependencies ?? []).length > 0 || (r.unsupportedProperties ?? []).length > 0;
    if (r.status === 'complete' && incomplete) F('export.coverage-inconsistent', `/coverage/regions/${i}/status`, { expected: 'partial', actual: 'complete' });
  });
  if (doc.coverage.status === 'complete' && doc.coverage.regions.some(r => r.status !== 'complete')) F('export.coverage-inconsistent', '/coverage/status', { expected: 'partial', actual: 'complete' });
  if (doc.coverage.status === 'partial') F('export.incomplete-coverage', '/coverage/status', { actual: 'partial' });
  doc.capture.selectedRegions.forEach((r, i) => { if (!regionIds.has(r)) F('ref.missing', `/capture/selectedRegions/${i}`, { expected: 'coverage region', actual: r }); });
  // occurrences
  const occ = new Map(); const dupIds = new Set(); const nodeOwner = new Map();
  doc.occurrences.forEach((o, i) => {
    if (occ.has(o.id)) { dupIds.add(o.id); F('export.duplicate-occurrence', `/occurrences/${i}/id`, { occurrence: o.id, actual: o.id }); } else occ.set(o.id, { o, i });
    for (const v of keys(o.nodes)) {
      if (!vps.has(v)) F('export.invalid-viewport', `/occurrences/${i}/nodes/${esc(v)}`, { occurrence: o.id, expected: [...vps].sort(cmp).join('|'), actual: v });
      const nid = o.nodes[v];
      if (nodeOwner.has(nid) && nodeOwner.get(nid) !== o.id) F('export.duplicate-node', `/occurrences/${i}/nodes/${esc(v)}`, { occurrence: o.id, actual: nid }); else nodeOwner.set(nid, o.id);
    }
    if (doc.viewports.length > 1 && o.lock !== 'local') {
      const missing = doc.viewports.filter(v => !(v.id in o.nodes)).map(v => v.id);
      if (missing.length > 0 && keys(o.nodes).length > 0) F('export.incomplete-viewport-coverage', `/occurrences/${i}/nodes`, { occurrence: o.id, expected: doc.viewports.map(v => v.id).join('|'), actual: keys(o.nodes).join('|') });
    }
  });
  const idsInOrder = doc.occurrences.map(o => o.id);
  const parentOf = id => { const e = occ.get(id); return e && e.o.parent !== null ? e.o.parent : undefined; };
  const cyc = functionalCycles([...new Set(idsInOrder)].sort(cmp), n => { const p = parentOf(n); return p !== undefined && occ.has(p) ? p : undefined; });
  const siblings = new Map();
  doc.occurrences.forEach((o, i) => {
    const p = `/occurrences/${i}`; const E = { occurrence: o.id };
    if (o.parent !== null && !occ.has(o.parent)) F('export.missing-parent', `${p}/parent`, { ...E, expected: 'existing occurrence', actual: o.parent });
    else if (o.parent !== null && cyc.has(o.id)) F('export.parent-cycle', `${p}/parent`, { ...E, actual: o.parent });
    const sk = o.parent ?? '\u0000root'; const sib = siblings.get(sk) ?? new Map(); siblings.set(sk, sib);
    if (sib.has(o.order)) F('export.duplicate-order', `${p}/order`, { ...E, actual: o.order }); else sib.set(o.order, o.id);
    const c = o.component === null ? null : comps.get(o.component);
    if (o.component !== null && !c) F('export.unknown-component', `${p}/component`, { ...E, expected: 'registered component', actual: o.component });
    const parentOcc = o.parent !== null && occ.has(o.parent) ? occ.get(o.parent).o : null;
    const pc = parentOcc && parentOcc.component !== null ? comps.get(parentOcc.component) : null;
    if (c) {
      if (o.parent === null && (c.parents ?? []).length > 0) F('export.orphan', `${p}/parent`, { ...E, expected: c.parents.join('|'), actual: 'null' });
      if (pc) {
        if ((c.parents ?? []).length > 0 && !c.parents.includes(pc.id)) F('export.invalid-parent', `${p}/parent`, { ...E, expected: c.parents.join('|'), actual: pc.id });
        if (pc.children !== undefined && !pc.children.includes(c.id)) F('export.invalid-child', `${p}/parent`, { ...E, expected: pc.children.join('|') || 'no children', actual: c.id });
      }
      if ((c.ancestors ?? []).length > 0) {
        const chain = []; let cur = o.parent; const guard = new Set();
        while (cur !== null && occ.has(cur) && !guard.has(cur)) { guard.add(cur); const e = occ.get(cur).o; if (e.component !== null) chain.push(e.component); cur = e.parent; }
        if (!c.ancestors.some(a => chain.includes(a))) F('export.invalid-ancestor', `${p}/parent`, { ...E, expected: c.ancestors.join('|'), actual: chain.join('|') || 'none' });
      }
      // variants
      for (const vk of keys(o.variant ?? {})) {
        const def = (c.variants ?? []).find(x => x.id === vk);
        if (!def || !def.values.includes(o.variant[vk])) F('export.unsupported-variant', `${p}/variant/${esc(vk)}`, { ...E, expected: def ? def.values.join('|') : 'declared variant', actual: o.variant[vk] });
      }
      // slots of this occurrence
      for (const sk2 of keys(o.slots ?? {})) {
        const def = c.slots.find(s => s.id === sk2);
        if (!def) { F('export.unknown-slot', `${p}/slots/${esc(sk2)}`, { ...E, expected: c.slots.map(s => s.id).join('|') || 'no slots', actual: sk2 }); continue; }
        o.slots[sk2].forEach((cid, k) => {
          const ch = occ.get(cid);
          if (!ch) F('ref.missing', `${p}/slots/${esc(sk2)}/${k}`, { ...E, expected: 'existing occurrence', actual: cid });
          else {
            if (ch.o.parent !== o.id) F('export.slot-mismatch', `${p}/slots/${esc(sk2)}/${k}`, { ...E, expected: o.id, actual: String(ch.o.parent) });
            if (def.allowedChildren && ch.o.component !== null && !def.allowedChildren.includes(ch.o.component)) F('export.invalid-child', `${p}/slots/${esc(sk2)}/${k}`, { ...E, expected: def.allowedChildren.join('|'), actual: ch.o.component });
          }
        });
      }
      for (const s of c.slots) {
        const n = (o.slots?.[s.id] ?? []).length;
        if (n < s.min) F('export.missing-required-child', `${p}/slots/${esc(s.id)}`, { ...E, expected: `>= ${s.min}`, actual: n });
        if (s.max !== null && n > s.max) F('export.slot-cardinality', `${p}/slots/${esc(s.id)}`, { ...E, expected: `<= ${s.max}`, actual: n });
      }
      // fields
      const seenField = new Map(); const present = new Map();
      o.fields.forEach((f, k) => {
        const fp = `${p}/fields/${k}`; const root = f.path.split('.')[0]; const key = f.path + '\u0000' + (f.viewport ?? '');
        if (seenField.has(key)) F('export.duplicate-field', `${fp}/path`, { ...E, actual: f.path }); seenField.set(key, f);
        if (f.viewport !== undefined && !vps.has(f.viewport)) F('export.invalid-viewport', `${fp}/viewport`, { ...E, expected: [...vps].sort(cmp).join('|'), actual: f.viewport });
        if (!f.present && 'value' in f) F('export.field-inconsistent', `${fp}/present`, { ...E, expected: 'value absent when present is false', actual: 'value present' });
        const pr = c.properties.find(x => x.id === root);
        if (!pr) { F('export.unsupported-property', `${fp}/path`, { ...E, expected: 'declared property', actual: f.path }); return; }
        if (f.present) present.set(root, f);
        if (pr.previewOnly === true && f.present) F('export.preview-only-exported', `${fp}/path`, { ...E, actual: f.path });
        if (pr.unsupported === true && f.present && f.value !== pr.default) F('export.unsupported-property', `${fp}/value`, { ...E, expected: 'unsupported property left at its default', actual: f.value });
        if (f.present && 'value' in f) {
          const val = f.value;
          if (pr.type === 'url' && urlProblem(val, vocab.urlSchemes)) F('export.invalid-url', `${fp}/value`, { ...E, expected: 'http, https, mailto, tel or a relative URL without credentials', actual: typeof val === 'string' ? val : typeof val });
          if (pr.type === 'boolean' && typeof val !== 'boolean') F('export.invalid-value', `${fp}/value`, { ...E, expected: 'boolean', actual: val });
          if ((pr.type === 'string' || pr.type === 'text' || pr.type === 'richtext') && typeof val !== 'string') F('export.invalid-value', `${fp}/value`, { ...E, expected: 'string', actual: val });
          if (pr.type === 'number' && typeof val !== 'number') F('export.invalid-value', `${fp}/value`, { ...E, expected: 'number', actual: val });
          if (pr.type === 'enum' && !(pr.values ?? []).includes(val)) F('export.invalid-value', `${fp}/value`, { ...E, expected: (pr.values ?? []).join('|'), actual: val });
        }
      });
      c.properties.forEach(pr => {
        const cond = pr.conditionalOn;
        const trig = cond ? present.get(cond.property) : null;
        const condTrue = cond ? (trig && trig.value === cond.equals) : true;
        if (cond && present.has(pr.id) && !condTrue) F('export.unsupported-conditional-field', `${p}/fields`, { ...E, expected: `${cond.property} = ${cond.equals}`, actual: pr.id });
        if (pr.required && !pr.previewOnly && !pr.unsupported && condTrue && !present.has(pr.id)) F('export.missing-required-field', `${p}/fields`, { ...E, expected: pr.id, actual: 'missing' });
      });
    }
    if (o.dynamic && o.dynamic.status === 'unresolved') F('export.unsupported-dynamic', `${p}/dynamic`, { ...E, expected: 'an approved binding', actual: o.dynamic.kind });
    for (const a of o.assets ?? []) if (!(doc.assets ?? []).some(x => x.id === a)) F('export.invalid-asset-ref', `${p}/assets`, { ...E, expected: 'declared asset', actual: a });
    (o.tokens ?? []).forEach((t, k) => { if (ctx.tokens && !(t in ctx.tokens.tokens)) F('ref.missing', `${p}/tokens/${k}`, { ...E, expected: 'existing token', actual: t }); });
    (o.variables ?? []).forEach((vid, k) => {
      if (!ctx.variableExport) { F('export.missing-dependency', `${p}/variables/${k}`, { ...E, expected: 'a structured variable export', actual: 'none supplied' }); return; }
      const index = ctx.variableIndex; const hit = index.vars.get(vid);
      if (!hit) { F('export.unresolved-variable', `${p}/variables/${k}`, { ...E, expected: 'exported variable', actual: vid }); return; }
      const mode = ctx.variableExport.selectedModes[hit.collection.id] ?? hit.collection.defaultMode;
      const r = resolveVariable(ctx.variableExport, vid, mode, index);
      if (r.status !== 'resolved') F('export.unresolved-variable', `${p}/variables/${k}`, { ...E, expected: 'resolved', actual: r.status });
    });
  });
  // fields repeated across viewports with different content
  doc.occurrences.forEach((o, i) => {
    const byPath = new Map();
    o.fields.forEach(f => { if (f.category === 'content' && f.present && f.viewport !== undefined) { const l = byPath.get(f.path) ?? []; l.push(f); byPath.set(f.path, l); } });
    for (const pth of [...byPath.keys()].sort(cmp)) { const l = byPath.get(pth); if (new Set(l.map(f => JSON.stringify(f.value))).size > 1) F('export.conflicting-responsive-content', `/occurrences/${i}/fields`, { occurrence: o.id, expected: 'one value across viewports', actual: pth }); }
  });
  // identity
  const lm = ctx.libraryMap;
  doc.occurrences.forEach((o, i) => {
    const r = resolveIdentity(o, { libraryMap: lm, registry: reg, duplicateIds: dupIds, supportedBindingVersions: ctx.versions.bindingVersions.supported });
    if (r.state !== 'recognized') F('identity.' + r.state, `/occurrences/${i}/identity${r.field ?? ''}`, { occurrence: o.id, expected: 'recognized', actual: r.reason });
    const nt = o.identity.evidence.node.type;
    if (o.component !== null && !vocab.nodeTypes.recognisable.includes(nt)) F('export.unsupported-node-type', `/occurrences/${i}/identity/evidence/node/type`, { occurrence: o.id, expected: vocab.nodeTypes.recognisable.join('|'), actual: nt });
  });
  // external assets
  (doc.assets ?? []).forEach((a, i) => { if (a.source.kind === 'external') F('export.unsupported-external-asset', `/assets/${i}/source/kind`, { actual: a.source.ref }); });
  const aids = (doc.assets ?? []).map(a => a.id); if (new Set(aids).size !== aids.length) F('ref.duplicate-id', '/assets', { actual: 'duplicate asset id' });
  // removals: a missing occurrence in an incomplete export is never a deletion; only explicit evidence inside a complete region counts
  (doc.removals ?? []).forEach((r, i) => {
    const reg2 = doc.coverage.regions.find(x => x.id === r.evidence.region);
    if (!reg2 || reg2.status !== 'complete') F('export.removal-without-evidence', `/removals/${i}/evidence/region`, { occurrence: r.occurrence, expected: 'a region with complete coverage', actual: reg2 ? reg2.status : 'unknown region' });
    if (occ.has(r.occurrence)) F('export.removal-conflict', `/removals/${i}/occurrence`, { occurrence: r.occurrence, expected: 'absent from the export', actual: 'present' });
  });
  // design-sync extension
  if (doc.sync) {
    const s = doc.sync;
    if (!ctx.versions.extensions['design-sync'].supported.includes(s.version)) F('contract.unsupported-version', '/sync/version', { expected: ctx.versions.extensions['design-sync'].supported.join('|'), actual: s.version });
    s.scope.regions.forEach((r, i) => { if (!regionIds.has(r)) F('ref.missing', `/sync/scope/regions/${i}`, { expected: 'coverage region', actual: r }); });
    s.anchors.forEach((a, i) => {
      const e = occ.get(a.occurrence);
      if (!e) { F('ref.missing', `/sync/anchors/${i}/occurrence`, { expected: 'occurrence', actual: a.occurrence }); return; }
      for (const side of ['before', 'after']) if (a[side] !== null) { const t = occ.get(a[side]); if (!t || t.o.parent !== e.o.parent) F('export.invalid-anchor', `/sync/anchors/${i}/${side}`, { occurrence: a.occurrence, expected: 'sibling occurrence', actual: a[side] }); }
    });
    s.fieldPaths.forEach((fp, i) => {
      const e = occ.get(fp.occurrence);
      if (!e) F('ref.missing', `/sync/fieldPaths/${i}/occurrence`, { expected: 'occurrence', actual: fp.occurrence });
      else if (!e.o.fields.some(f => f.path === fp.path)) F('export.invalid-field-path', `/sync/fieldPaths/${i}/path`, { occurrence: fp.occurrence, expected: 'a field of the occurrence', actual: fp.path });
    });
    if (s.dependencies.libraryMapDigest && lm && s.dependencies.libraryMapDigest !== digestOf(lm)) F('digest.mismatch', '/sync/dependencies/libraryMapDigest', { expected: digestOf(lm), actual: s.dependencies.libraryMapDigest });
  }
  // declared digests
  const dg = doc.digests ?? {};
  const calc = { source: () => D.sourceDigest(doc), semantic: () => D.semanticDigest(doc), structure: () => D.structureDigest(doc), content: () => D.contentDigest(doc) };
  for (const k of keys(dg)) if (calc[k] && calc[k]() !== dg[k]) F('digest.mismatch', `/digests/${esc(k)}`, { expected: calc[k](), actual: dg[k] });
}

// ---------------------------------------------------------------------------------------------------------------- page intent
function pageIntent(doc, ctx, F) {
  const ex = ctx.export; const reg = ctx.registry; const comps = byId(reg.components); const vocab = ctx.vocab;
  const targets = new Map(reg.components.map(c => [c.id, c.target.name]));
  const mappings = new Set((ctx.mapping?.mappings ?? []).map(m => m.component));
  const regions = new Map(doc.regions.map(r => [r.id, r]));
  const exOcc = new Map((ex?.occurrences ?? []).map(o => [o.id, o]));
  if (ex && doc.exportRef.digest !== D.semanticDigest(ex) && doc.exportRef.digest !== D.sourceDigest(ex)) F('digest.mismatch', '/exportRef/digest', { expected: D.semanticDigest(ex), actual: doc.exportRef.digest });
  const ids = new Set(); const byNode = new Map();
  doc.nodes.forEach((n, i) => { if (ids.has(n.id)) F('ref.duplicate-id', `/nodes/${i}/id`, { actual: n.id }); ids.add(n.id); if (!byNode.has(n.id)) byNode.set(n.id, n); });
  const cyc = functionalCycles([...ids].sort(cmp), n => { const p = byNode.get(n).parent; return p !== null && byNode.has(p) ? p : undefined; });
  const excluded = new Set((doc.excluded ?? []).map(x => x.occurrence)); const unsupported = new Set((doc.unsupported ?? []).map(x => x.occurrence));
  const identityState = new Map();
  if (ex && ctx.libraryMap) { const dup = new Set(); const seen = new Set(); for (const o of ex.occurrences) { if (seen.has(o.id)) dup.add(o.id); seen.add(o.id); }
    for (const o of ex.occurrences) identityState.set(o.id, resolveIdentity(o, { libraryMap: ctx.libraryMap, registry: reg, duplicateIds: dup, supportedBindingVersions: ctx.versions.bindingVersions.supported })); }
  doc.nodes.forEach((n, i) => {
    const p = `/nodes/${i}`; const E = { occurrence: n.occurrence };
    const c = comps.get(n.component);
    if (!c) { F('export.unknown-component', `${p}/component`, { ...E, expected: 'registered component', actual: n.component }); return; }
    if (n.block !== c.target.name && !vocab.wrapperBlocks.includes(n.block)) F('intent.unknown-block', `${p}/block`, { ...E, expected: c.target.name, actual: n.block });
    if (!mappings.has(n.component)) F('intent.missing-mapping', `${p}/mapping`, { ...E, expected: 'a mapping for ' + n.component, actual: n.mapping });
    const r = regions.get(n.region);
    if (!r) F('ref.missing', `${p}/region`, { ...E, expected: 'region', actual: n.region });
    else {
      const chrome = vocab.chromeClassifications.includes(c.classification);
      if (chrome && r.kind === 'content') F('intent.chrome-in-content', `${p}/region`, { ...E, expected: 'a chrome region', actual: r.kind });
      if (!chrome && r.kind === 'chrome') F('intent.content-in-chrome', `${p}/region`, { ...E, expected: 'a content region', actual: r.kind });
      if (r.kind === 'excluded') F('intent.node-in-excluded-region', `${p}/region`, { ...E, actual: n.region });
    }
    if (n.parent !== null) { const pn = byNode.get(n.parent); if (!pn) F('ref.missing', `${p}/parent`, { ...E, expected: 'node', actual: n.parent }); else if (cyc.has(n.id)) F('intent.parent-cycle', `${p}/parent`, { ...E, actual: n.parent }); else if (pn.region !== n.region) F('intent.parent-region-mismatch', `${p}/parent`, { ...E, expected: n.region, actual: pn.region }); }
    if (ex && !exOcc.has(n.occurrence)) F('ref.missing', `${p}/occurrence`, { ...E, expected: 'export occurrence', actual: n.occurrence });
    if (excluded.has(n.occurrence) || unsupported.has(n.occurrence)) F('intent.excluded-node-present', `${p}/occurrence`, { ...E, actual: n.occurrence });
    const st = identityState.get(n.occurrence);
    if (st && st.state !== 'recognized' && n.reviewRequired !== true) F('intent.review-not-flagged', `${p}/reviewRequired`, { ...E, expected: 'true', actual: st.state });
    if (ex) for (const a of n.assets ?? []) if (!(ex.assets ?? []).some(x => x.id === a)) F('export.invalid-asset-ref', `${p}/assets`, { ...E, expected: 'declared asset', actual: a });
  });
}

// -------------------------------------------------------------------------------------------------------- sync companion
function companion(doc, ctx, F) {
  const ex = ctx.export; const mp = ctx.mapping; const occ = new Map((ex?.occurrences ?? []).map(o => [o.id, o]));
  const taipb = new Map(); const live = new Set();
  doc.entries.forEach((e, i) => e.blocks.forEach((b, j) => {
    const p = `/entries/${i}/blocks/${j}`;
    if (taipb.has(b.taipbId)) F('companion.duplicate-taipb-id', `${p}/taipbId`, { occurrence: e.occurrence, actual: b.taipbId }); else taipb.set(b.taipbId, e.occurrence);
    live.add(b.taipbId);
  }));
  doc.entries.forEach((e, i) => {
    const p = `/entries/${i}`; const o = occ.get(e.occurrence);
    if (ex && !o) { F('companion.unknown-occurrence', `${p}/occurrence`, { occurrence: e.occurrence, expected: 'export occurrence', actual: e.occurrence }); return; }
    e.blocks.forEach((b, j) => { if (b.parent !== null && !live.has(b.parent)) F('companion.missing-parent', `${p}/blocks/${j}/parent`, { occurrence: e.occurrence, expected: 'block in this companion', actual: b.parent }); });
    if (o && mp) {
      const m = mp.mappings.find(x => x.component === o.component);
      if (m) {
        const slots = new Map(); const walk = n => { if (n.repeatFor === undefined) slots.set(n.slot, n.block); (n.children ?? []).forEach(walk); }; walk(m.recipe);
        e.blocks.forEach((b, j) => {
          if (!slots.has(b.recipeSlot)) F('companion.unknown-recipe-slot', `${p}/blocks/${j}/recipeSlot`, { occurrence: e.occurrence, expected: [...slots.keys()].sort(cmp).join('|'), actual: b.recipeSlot });
          else if (slots.get(b.recipeSlot) !== b.block) F('companion.block-mismatch', `${p}/blocks/${j}/block`, { occurrence: e.occurrence, expected: slots.get(b.recipeSlot), actual: b.block });
        });
        for (const s of [...slots.keys()].sort(cmp)) if (!e.blocks.some(b => b.recipeSlot === s)) F('companion.missing-recipe-slot', `${p}/blocks`, { occurrence: e.occurrence, expected: s, actual: 'absent' });
      }
    }
  });
  (doc.tombstones ?? []).forEach((t, i) => { if (live.has(t.taipbId)) F('companion.tombstone-conflict', `/tombstones/${i}/taipbId`, { occurrence: t.occurrence, actual: t.taipbId }); });
}

// ---------------------------------------------------------------------------------------------------------------- bundle
function bundle(doc, ctx, F) {
  const tierIds = doc.tiers.map(t => t.id); const ranks = doc.tiers.map(t => t.rank);
  if (new Set(tierIds).size !== tierIds.length || new Set(ranks).size !== ranks.length) F('bundle.invalid-tiers', '/tiers', { expected: 'unique ids and ranks', actual: 'duplicate' });
  for (const k of ['parent', 'child']) if (doc[k] != null && !tierIds.includes(doc[k])) F('bundle.invalid-tiers', `/${k}`, { expected: tierIds.join('|'), actual: doc[k] });
  if ((doc.project.kind === 'synthetic') !== (doc.provenance.synthetic === true)) F('bundle.synthetic-mislabelled', '/provenance/synthetic', { expected: String(doc.project.kind === 'synthetic'), actual: String(doc.provenance.synthetic) });
  const names = new Set();
  doc.artifacts.forEach((a, i) => {
    const p = `/artifacts/${i}`;
    if (names.has(a.name)) F('ref.duplicate-id', `${p}/name`, { actual: a.name }); names.add(a.name);
    const art = ctx.artifacts?.[a.name];
    if (!art) F('bundle.missing-artifact', `${p}/name`, { expected: 'artifact supplied', actual: a.name });
    else if (digestOf(art) !== a.digest) F('bundle.artifact-digest-mismatch', `${p}/digest`, { expected: digestOf(art), actual: a.digest });
  });
  const need = doc.requires?.capabilities ?? []; const have = doc.capabilities ?? [];
  need.forEach((c, i) => { if (!have.includes(c)) F('bundle.unsupported-capability', `/requires/capabilities/${i}`, { expected: have.join('|') || 'none', actual: c }); });
  if (ctx.registry && ctx.registry.release !== doc.releases.componentLibrary) F('bundle.release-mismatch', '/releases/componentLibrary', { expected: ctx.registry.release, actual: doc.releases.componentLibrary });
  const dg = doc.digests ?? {};
  if (dg.semantic !== undefined && dg.semantic !== D.bundleDigest(doc)) F('digest.mismatch', '/digests/semantic', { expected: D.bundleDigest(doc), actual: dg.semantic });
}
