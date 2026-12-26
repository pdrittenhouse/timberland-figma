// REFERENCE ORACLE for the button-pair fixture. Audit-level only.
//
// This is a dependency-free statement of what a correct comparison and editorial-preservation result looks like for the synthetic
// inputs in this directory. It is NOT the production DesignIntegration resolver or a Design Sync comparison engine, it reads no
// Figma data, and passing it proves nothing about production code. Its job is to give a future implementation a precise, mutation-
// tested expectation to be held against.
import crypto from 'node:crypto';

export const BUCKETS = ['changed', 'moved', 'reparented', 'added', 'removed', 'conflicts', 'converged', 'preserved', 'acknowledged', 'skipped', 'refused', 'unsupported', 'unverified'];
export const emptyResult = () => ({ ...Object.fromEntries(BUCKETS.map((b) => [b, []])), library: null });
const SUPPORTED_CATEGORIES = new Set(['content', 'settings', 'style', 'media']);
const DEST_ID = /^[a-f0-9]{32}$/;

export const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
export const digest = (v) => crypto.createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
export const clone = (v) => JSON.parse(JSON.stringify(v));
// Capture time, display names and order anchors are not field content.
const semantic = (o) => ({ parent: o.parent, component: o.component, componentRevision: o.componentRevision, fields: o.fields, dependencies: o.dependencies });

/** Identity problems in one export. Identity refusals abort a comparison; they are never repaired silently. */
export function identityRefusals(exp) {
  const refused = []; const seen = new Set(); const dup = new Set(); const nodes = new Map();
  for (const o of exp.sync.occurrences) {
    if (!o.id) { refused.push({ reason: 'missing-occurrence-identity', id: null }); continue; }
    if (seen.has(o.id)) dup.add(o.id); seen.add(o.id);
    for (const n of Object.values(o.viewportNodes || {})) {
      if (nodes.has(n) && nodes.get(n) !== o.id) refused.push({ reason: 'viewport-node-collision', id: o.id });
      nodes.set(n, o.id);
    }
  }
  for (const id of dup) refused.push({ reason: 'duplicate-identity', id });
  return refused;
}

// ---- WordPress side -----------------------------------------------------------------------------------------------------------
function* walk(blocks, ancestors = []) {
  for (const b of blocks || []) { yield [b, ancestors]; yield* walk(b.children, [...ancestors, b]); }
}
/** The editorial state the comparison must preserve. */
export function locate(wp, taipbId) {
  const hits = [...walk(wp.children)].filter(([b]) => b.metadata?.taipbId === taipbId);
  return hits;
}
function blockedBy(block, ancestors, what) {
  if (what === 'content' && block.lock?.content) return 'locked';
  if (what === 'content' && ancestors.some((a) => a.lock?.content)) return 'locked-ancestor';
  if (what === 'remove' && block.lock?.remove) return 'locked';
  if (what === 'remove' && ancestors.some((a) => a.lock?.remove)) return 'locked-ancestor';
  if (ancestors.some((a) => a.block === 'core/block' && a.ref) || (block.block === 'core/block' && block.ref)) return 'synced-pattern';
  return null;
}
/** Destination of an occurrence: { block, ancestors } or { problem }. */
function destination(ctx, id) {
  const taipb = ctx.mapping[id];
  if (!taipb) return { problem: 'missing-mapping' };
  if (!DEST_ID.test(taipb)) return { problem: 'invalid-destination-id' };
  const hits = locate(ctx.wp, taipb);
  if (hits.length > 1) return { problem: 'duplicate-destination-id' };
  if (hits.length === 0) return { problem: (ctx.tombstones || []).includes(taipb) ? 'deleted-local-target' : 'missing-destination' };
  return { block: hits[0][0], ancestors: hits[0][1] };
}

// ---- comparison + editorial preservation --------------------------------------------------------------------------------------
/** ctx: { wp, mapping, tombstones, acknowledged, skipFields } -- all describe the WordPress/editorial side. */
export function compare(base, next, ctx) {
  const out = emptyResult();
  const identity = identityRefusals(next);
  if (identity.length) { out.refused = identity; return out; }
  const b = new Map(base.sync.occurrences.map((o) => [o.id, o]));
  const n = new Map(next.sync.occurrences.map((o) => [o.id, o]));
  if (base.sync.source.libraryRevision !== next.sync.source.libraryRevision) out.library = { from: base.sync.source.libraryRevision ?? null, to: next.sync.source.libraryRevision ?? null };
  const skipField = (id, path) => (ctx.skipFields || []).some((s) => s.id === id && s.path === path);
  const ack = (id, path, local, design) => (ctx.acknowledged || []).some((a) => a.id === id && a.path === path && a.local === local && a.design === design);

  for (const o of next.sync.occurrences) {
    const was = b.get(o.id);
    if (!was) { out.added.push(o.id); continue; }
    if (!o.component) { out.refused.push({ reason: 'missing-component-identity', id: o.id }); continue; }
    if (o.detached) { out.refused.push({ reason: 'detached-instance', id: o.id }); continue; }
    if (o.component !== was.component) { out.refused.push({ reason: 'component-replaced', id: o.id }); continue; }
    if (was.dependencies && !o.dependencies) { out.unverified.push({ id: o.id, reason: 'missing-dependencies' }); continue; }
    const unchangedDesign = digest(semantic(was)) === digest(semantic(o));
    const dest = destination(ctx, o.id);
    if (dest.problem && dest.problem !== 'deleted-local-target') { out.refused.push({ reason: dest.problem, id: o.id }); continue; }
    if (o.parent !== was.parent) out.reparented.push({ id: o.id, from: was.parent, to: o.parent });
    const paths = [...new Set([...was.fields.map((f) => f.path), ...o.fields.map((f) => f.path)])];
    const changed = [];
    for (const path of paths) {
      const bf = was.fields.find((f) => f.path === path), nf = o.fields.find((f) => f.path === path);
      if (nf && !SUPPORTED_CATEGORIES.has(nf.category)) { out.unsupported.push({ id: o.id, path }); continue; }
      const bv = bf?.value, nv = nf?.value;
      const lv = dest.block ? dest.block.fields?.[path] : undefined;
      if (bv === nv) { if (dest.block && lv !== bv) out.preserved.push({ id: o.id, path }); continue; }
      if (skipField(o.id, path)) { out.skipped.push({ id: o.id, path, reason: 'field-skipped' }); continue; }
      if (dest.problem === 'deleted-local-target') { out.skipped.push({ id: o.id, path, reason: 'deleted-local-target' }); continue; }
      const blocked = blockedBy(dest.block, dest.ancestors, 'content');
      if (blocked) { out.skipped.push({ id: o.id, path, reason: blocked }); continue; }
      if (lv === bv) changed.push(path);
      else if (lv === nv) out.converged.push({ id: o.id, path });
      else if (ack(o.id, path, lv, nv)) out.acknowledged.push({ id: o.id, path });
      else out.conflicts.push({ id: o.id, path });
    }
    if (JSON.stringify(was.dependencies?.tokens) !== JSON.stringify(o.dependencies?.tokens)) changed.push('dependencies.tokens');
    if (changed.length) out.changed.push({ id: o.id, paths: changed });
    void unchangedDesign;
  }

  // Order is judged only among occurrences present on both sides and not re-parented.
  const reparented = new Set(out.reparented.map((r) => r.id));
  const common = (d, other) => d.sync.occurrences.map((o) => o.id).filter((id) => other.has(id) && !reparented.has(id));
  const baseOrder = common(base, n), nextOrder = common(next, b);
  if (JSON.stringify(baseOrder) !== JSON.stringify(nextOrder)) {
    const lockedMove = nextOrder.some((id) => destination(ctx, id).block?.lock?.move);
    if (lockedMove) out.skipped.push({ id: null, path: null, reason: 'locked-move' }); else out.moved = nextOrder;
  }

  // Removal is inferred only inside regions the next capture declares complete (and whose ancestors are complete).
  const regions = new Map(next.sync.regions.map((r) => [r.id, r]));
  const complete = (id) => { for (let r = regions.get(id); r; r = regions.get(r.parent)) { if (r.coverage !== 'complete') return false; if (!r.parent) return true; } return false; };
  for (const o of base.sync.occurrences) {
    if (n.has(o.id) || !complete(o.parent)) continue;
    const dest = destination(ctx, o.id);
    const blocked = dest.block ? blockedBy(dest.block, dest.ancestors, 'remove') : null;
    if (blocked) out.skipped.push({ id: o.id, path: null, reason: blocked });
    else out.removed.push(o.id);
  }
  return out;
}

/** Applies a comparison result to a copy of the WordPress tree. Only `changed` field paths are written. */
export function apply(wp, mapping, next, result) {
  const tree = clone(wp); const applied = [];
  for (const c of result.changed) {
    const hit = locate(tree, mapping[c.id])[0]; if (!hit) continue;
    const occ = next.sync.occurrences.find((o) => o.id === c.id);
    for (const p of c.paths) {
      const f = occ.fields.find((x) => x.path === p); if (p.startsWith('dependencies.')) continue;
      hit[0].fields = hit[0].fields || {};
      if (f) hit[0].fields[p] = f.value; else delete hit[0].fields[p];
      applied.push({ id: c.id, path: p });
    }
  }
  return { tree, applied };
}

// ---- case construction --------------------------------------------------------------------------------------------------------
export function patchExport(base, ops = []) {
  const e = clone(base); const occ = (id) => e.sync.occurrences.find((o) => o.id === id);
  for (const op of ops) {
    switch (op.op) {
      case 'setField': { const f = occ(op.id).fields.find((x) => x.path === op.path); f.value = op.value; break; }
      case 'addField': occ(op.id).fields.push({ path: op.path, category: op.category, value: op.value }); break;
      case 'removeField': occ(op.id).fields = occ(op.id).fields.filter((x) => x.path !== op.path); break;
      case 'setOcc': occ(op.id)[op.key] = op.value; break;
      case 'delOcc': delete occ(op.id)[op.key]; break;
      case 'remove': e.sync.occurrences = e.sync.occurrences.filter((o) => o.id !== op.id); break;
      case 'add': e.sync.occurrences.push(op.occurrence); break;
      case 'clone': { const c = clone(occ(op.id)); c.id = op.newId; c.viewportNodes = op.viewportNodes || c.viewportNodes; e.sync.occurrences.push(c); break; }
      case 'duplicate': e.sync.occurrences.push(clone(occ(op.id))); break;
      case 'order': e.sync.occurrences = op.order.map((id) => occ(id)); break;
      case 'source': e.sync.source[op.key] = op.value; break;
      case 'region': e.sync.regions.find((r) => r.id === op.id).coverage = op.coverage; break;
      default: throw new Error(`unknown design op ${op.op}`);
    }
  }
  return e;
}
export function patchWordpress(scenario, ops = []) {
  const wp = clone(scenario.wordpress); const mapping = clone(scenario.mapping); const tombstones = [...(scenario.tombstones || [])];
  const blockOf = (id) => locate(wp, mapping[id])[0][0];
  for (const op of ops) {
    switch (op.op) {
      case 'setField': blockOf(op.occurrence).fields[op.path] = op.value; break;
      case 'setId': { const b = blockOf(op.occurrence); b.metadata.taipbId = op.value; mapping[op.occurrence] = op.value; break; }
      case 'removeMapping': delete mapping[op.occurrence]; break;
      case 'deleteBlock': {
        const taipb = mapping[op.occurrence];
        for (const [b, anc] of walk(wp.children)) if (b.metadata?.taipbId === taipb) { (anc.at(-1)?.children || wp.children).splice((anc.at(-1)?.children || wp.children).indexOf(b), 1); break; }
        if (op.tombstone !== false) tombstones.push(taipb); break;
      }
      case 'insertSibling': { const [b, anc] = [...walk(wp.children)].find(([x]) => x.metadata?.taipbId === mapping[op.after]); const list = anc.at(-1)?.children || wp.children; list.splice(list.indexOf(b) + 1, 0, { block: 'core/paragraph', local: true, key: op.key, text: op.text }); break; }
      case 'lock': (op.occurrence ? blockOf(op.occurrence) : [...walk(wp.children)].find(([x]) => x.key === op.key)[0]).lock = op.lock; break;
      case 'lockParent': { const hit = locate(wp, mapping[op.occurrence])[0]; hit[1].at(-1).lock = op.lock; break; }
      case 'wrapSynced': { const hit = locate(wp, mapping[op.occurrence])[0]; Object.assign(hit[1].at(-1), { block: 'core/block', ref: 42 }); break; }
      default: throw new Error(`unknown wordpress op ${op.op}`);
    }
  }
  return { wp, mapping, tombstones };
}

/** Runs a case and returns { got, tree, applied, before } -- or throws on malformed case. */
export function runCase(base, scenario, c, exportReader) {
  const next = c.export ? exportReader(c.export) : patchExport(base, c.design);
  const w = patchWordpress(scenario, c.wordpress);
  const got = compare(base, next, { wp: w.wp, mapping: w.mapping, tombstones: w.tombstones, acknowledged: c.acknowledged, skipFields: c.skipFields });
  const { tree, applied } = apply(w.wp, w.mapping, next, got);
  return { got, tree, applied, before: w.wp, mapping: w.mapping, next };
}

export function normaliseExpectation(expect) {
  const want = { ...emptyResult(), ...expect };
  const unknown = Object.keys(want).filter((k) => !BUCKETS.includes(k) && k !== 'library');
  if (unknown.length) throw new Error(`unknown expectation key(s): ${unknown.join(', ')}`);
  return want;
}
