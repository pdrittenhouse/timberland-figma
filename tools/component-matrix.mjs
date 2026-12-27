#!/usr/bin/env node
// Static component matrix for the DS-01 inventory: what each block is, which repository owns it, how tiers override it, and what the
// registration-relevant source declares. It reads repositories you point it at and builds nothing.
//
//   node tools/component-matrix.mjs --framework <dir> --starter <dir> --child <dir> --extended <dir> --manifest <child block-manifest.json>
//        [--ai-schemas <Starter dist/wp/ai-block-schemas.json>] [--snapshot-with <effective-snapshot.json, Extended selected>] [--snapshot-without <same, Extended installed but not selected>] [--out file]
//
// What this is NOT: runtime evidence. Whether WordPress actually registers a block, and the ACF fields active in the editor, are
// established by the disposable-WordPress runs recorded in DS-01-RUNTIME-COMPONENT-MATRIX.md; this file is their static counterpart.
import fs from 'node:fs';
import path from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? path.resolve(process.argv[i + 1]) : null; };
const roots = { framework: arg('framework'), starter: arg('starter'), child: arg('child'), extended: arg('extended') };
const manifestFile = arg('manifest'); const outFile = arg('out');
const aiSchemasFile = arg('ai-schemas');
const snapshotWith = arg('snapshot-with'); const snapshotWithout = arg('snapshot-without');
for (const [k, v] of Object.entries({ ...roots, manifest: manifestFile })) if (!v || !fs.existsSync(v)) { console.error(`missing --${k}`); process.exit(2); }

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const exists = (f) => fs.existsSync(f);
// Tier precedence for overrides: child > parent (starter) > plugin (extended) > framework.
const TIERS = [['framework', roots.framework], ['plugin', roots.extended], ['parent', roots.starter], ['child', roots.child]];
const blockDir = (root, slug) => path.join(root, 'src/templates/blocks', slug);

// Counts every ACF field, descending into sub_fields and layouts; layout/tab/message are structure, not data.
function countFields(fields = []) {
  let total = 0; let data = 0; const types = {};
  const walk = (list) => { for (const f of list || []) {
    total += 1; types[f.type] = (types[f.type] || 0) + 1;
    if (!['tab', 'message', 'accordion'].includes(f.type)) data += 1;
    walk(f.sub_fields); if (f.layouts) for (const l of Array.isArray(f.layouts) ? f.layouts : Object.values(f.layouts)) walk(l.sub_fields);
  } };
  walk(fields); return { total, data, clones: types.clone || 0 };
}
function acfGroup(root, slug) {
  const f = path.join(root, 'src/acf-json', `block-${slug}.json`);
  if (!exists(f)) return null;
  const g = readJson(f);
  const loc = JSON.stringify(g.location || []);
  return { file: path.relative(root, f), key: g.key, active: g.active !== false, ...countFields(g.fields), appliesTo: [...loc.matchAll(/"value":"(acf\/[^"]+)"/g)].map((m) => m[1]) };
}

const manifest = readJson(manifestFile).blocks;
const slugs = new Set(Object.keys(manifest));
for (const [, root] of TIERS) { const d = path.join(root, 'src/templates/blocks'); if (exists(d)) for (const n of fs.readdirSync(d)) if (exists(path.join(d, n, 'block.json'))) slugs.add(n); }

const rows = [...slugs].sort().map((slug) => {
  const tiers = TIERS.filter(([, root]) => exists(blockDir(root, slug))).map(([t]) => t);
  const owner = tiers[0];
  const effectiveTier = tiers[tiers.length - 1];
  const effRoot = Object.fromEntries(TIERS)[effectiveTier];
  const bj = exists(path.join(blockDir(effRoot, slug), 'block.json')) ? readJson(path.join(blockDir(effRoot, slug), 'block.json')) : null;
  const fwBj = exists(path.join(blockDir(roots.framework, slug), 'block.json')) ? readJson(path.join(blockDir(roots.framework, slug), 'block.json')) : null;
  const m = manifest[slug];
  const groups = Object.fromEntries(TIERS.map(([t, root]) => [t, acfGroup(root, slug)]).filter(([, g]) => g));
  const effGroupTier = Object.keys(groups).reverse()[0] || null;
  const twigTier = [...tiers].reverse().find((t) => fs.readdirSync(blockDir(Object.fromEntries(TIERS)[t], slug)).some((f) => f.endsWith('.twig'))) || null;
  const schemaTiers = tiers.filter((t) => exists(path.join(blockDir(Object.fromEntries(TIERS)[t], slug), `${slug}.schema.json`)));
  const supports = bj?.supports || {};
  return {
    slug,
    registeredName: bj?.name || fwBj?.name || null,
    owner: owner === 'plugin' ? 'timberland-extended' : owner,
    kind: owner === 'plugin' ? 'extended-new' : (tiers.includes('plugin') ? 'framework+extended-override' : (tiers.length > 1 ? 'framework+override' : 'framework')),
    tiers,
    manifestLocation: m?.location ?? null,
    manifestOverrides: m?.overrides ? Object.keys(m.overrides) : [],
    inManifest: Boolean(m),
    requiresPlugin: tiers.includes('plugin') ? 'timberland-extended' : null,
    sourceDirs: tiers.map((t) => `${t === 'plugin' ? 'timberland-extended' : t}:src/templates/blocks/${slug}`),
    inserter: { supportsInserter: supports.inserter !== false, parent: bj?.parent ?? null, ancestor: bj?.ancestor ?? null, allowedBlocks: bj?.allowedBlocks ?? null, category: bj?.category ?? null },
    templateLock: supports.timberlandInnerBlocks?.templateLock ?? null,
    effectiveTwigTier: twigTier,
    hasCss: tiers.some((t) => exists(path.join(blockDir(Object.fromEntries(TIERS)[t], slug), 'style.css'))),
    hasJs: tiers.some((t) => fs.readdirSync(blockDir(Object.fromEntries(TIERS)[t], slug)).some((f) => /\.m?js$/.test(f) && !f.endsWith('.test.js'))),
    schemaTiers,
    acfGroups: groups,
    acfEffectiveTier: effGroupTier,
    acfFieldWidening: groups.plugin && groups.framework ? { framework: groups.framework.data, plugin: groups.plugin.data, sameKey: groups.plugin.key === groups.framework.key } : null,
    blockJsonDiffersFromFramework: fwBj && bj && effectiveTier !== 'framework' ? JSON.stringify(fwBj) !== JSON.stringify(bj) : null,
  };
});

// Runtime join: what a disposable WordPress actually reported (the isolated catalogue snapshot's editor.blocks).
const runtime = (file) => { if (!file) return null; const blocks = Object.values(readJson(file).editor.blocks); return new Map(blocks.map((b) => [b.name, b])); };
const withExt = runtime(snapshotWith), withoutExt = runtime(snapshotWithout);
const view = (map, name) => { if (!map) return undefined; const b = map.get(name); return b ? { registered: true, fieldCount: b.field_count ?? null, inserter: b.inserter, parent: b.parent, ancestor: b.ancestor, allowedBlocks: (b.allowed_blocks || []).length, sourceRoot: b.source?.root ?? null } : { registered: false }; };
for (const r of rows) { if (withExt) r.runtimeExtendedSelected = view(withExt, r.registeredName); if (withoutExt) r.runtimeExtendedNotSelected = view(withoutExt, r.registeredName); }

// Schema property counts: the committed baseline beside the component, and the install-resolved contract when the block is listed there.
// Distinct dotted field paths (repeater sub-fields included), so a nested `items` schema is not counted twice.
const propCount = (o) => { const seen = new Set(); const w = (x, p) => { for (const [k, v] of Object.entries(x?.properties || {})) { seen.add(p + k); w(v, `${p}${k}.`); if (v?.items?.properties) w(v.items, `${p}${k}.`); } }; w(o, ''); return seen.size; };
const resolved = aiSchemasFile ? readJson(aiSchemasFile) : null;
for (const r of rows) {
  const t = r.schemaTiers[r.schemaTiers.length - 1];
  const f = t ? path.join(blockDir(Object.fromEntries(TIERS)[t], r.slug), `${r.slug}.schema.json`) : null;
  r.schema = { baselineTier: t ?? null, baselineProperties: f ? propCount(readJson(f)) : null,
    installResolvedProperties: resolved?.schemas?.[r.slug] ? propCount(resolved.schemas[r.slug]) : null, listedAsOverridden: resolved ? resolved.overridden.includes(r.slug) : null };
}

const out = { format: 'component-matrix-1', generatedFrom: Object.fromEntries(Object.entries(roots).map(([k, v]) => [k, path.basename(v)])), counts: {
  total: rows.length, inManifest: rows.filter((r) => r.inManifest).length,
  byKind: rows.reduce((a, r) => { a[r.kind] = (a[r.kind] || 0) + 1; return a; }, {}),
  ...(withExt ? { registeredExtendedSelected: rows.filter((r) => r.runtimeExtendedSelected?.registered).length } : {}),
  ...(withoutExt ? { registeredExtendedNotSelected: rows.filter((r) => r.runtimeExtendedNotSelected?.registered).length } : {}) }, rows };
const text = JSON.stringify(out, null, 2) + '\n';
if (outFile) fs.writeFileSync(outFile, text); else process.stdout.write(text);
