#!/usr/bin/env node
// DS-01 Figma identity experiment: authorized, READ-ONLY REST comparison against the two approved synthetic files (DS01 Library, DS01 Consumer).
// It never writes to Figma, never prints the token, and records only counts and per-probe results (no node dumps, no file content).
//
//   FIGMA_ACCESS_TOKEN=... node tools/figma-identity-rest.mjs \
//     --library-file <key> --consumer-file <key> --plugin-id <assigned development plugin id> \
//     --library-readings library.json --consumer-readings consumer.json --out result.json
//
// The two readings files are the JSON the specimen plugin's "Read probe identities" command shows in its panel (Plugin API view of each probe node).
// `--self-test` exercises only the comparison logic on built-in synthetic payloads; it is NOT identity evidence and prints that it is not.
import fs from 'node:fs';

const NS = 'timberlandAudit';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]]] : a), []));
const arg = name => { const v = args[name]; if (!v || v === true) throw new Error(`--${name} is required`); return v; };

// ---- comparison logic (pure) -------------------------------------------------------------------------------------------------------
export function indexNodes(doc) {
  const byId = new Map();
  (function walk(n, parent) { if (!n || typeof n !== 'object') return; if (n.id) byId.set(n.id, { node: n, parent }); for (const c of n.children || []) walk(c, n); })(doc?.document ?? doc, null);
  return byId;
}
export function channelsFor(row, restNodes, components, pluginId) {
  const hit = restNodes.default.get(row.node)?.node, shared = restNodes.shared.get(row.node)?.node, own = restNodes.plugin.get(row.node)?.node;
  const sharedValue = shared?.sharedPluginData?.[NS]?.identity ?? null;
  const ownValue = own?.pluginData?.[pluginId]?.identity ?? null;
  const key = hit?.componentId ? (components[hit.componentId]?.key ?? null) : null;
  return {
    probe: row.shared ?? row.private ?? null, type: row.type, name_plugin_api: row.name, name_rest: hit?.name ?? null,
    present_in_rest: !!hit,
    default_rest_carries_plugin_data: !!(hit?.pluginData || hit?.sharedPluginData),
    shared_plugin_data_rest: sharedValue, plugin_specific_data_rest: ownValue,
    plugin_api_shared: row.shared || null, plugin_api_private: row.private || null,
    shared_survives: !!row.shared && row.shared === sharedValue,
    private_survives: !!row.private && row.private === ownValue,
    component_key_plugin_api: row.key ?? null, component_key_rest: key,
    component_key_matches: !!row.key && row.key === key,
    overrides_rest: Array.isArray(hit?.overrides) ? hit.overrides.length : 0,
    bound_variables_plugin_api: row.bindings ? Object.keys(row.bindings).length : 0,
    bound_variables_rest: hit?.boundVariables ? Object.keys(hit.boundVariables).length : 0,
  };
}
export function classify(rows) {
  // Which identity channel could be relied on per operation; a channel is reliable only when it survives AND is unique across the probes.
  const by = f => rows.filter(f);
  const dupShared = (() => { const m = new Map(); for (const r of rows) if (r.plugin_api_shared) m.set(r.plugin_api_shared, (m.get(r.plugin_api_shared) || 0) + 1); return [...m].filter(([, n]) => n > 1).map(([k]) => k); })();
  const get = p => rows.find(r => r.probe === p);
  const ops = {
    rename: get('second') && { name_changed: get('second').name_plugin_api !== 'Probe/Button', shared_survives: get('second').shared_survives, key_matches: get('second').component_key_matches },
    move: get('moved') && { shared_survives: get('moved').shared_survives, key_matches: get('moved').component_key_matches },
    duplicate: { colliding_shared_identities: dupShared, note: 'a clone copies plugin data, so a shared marker alone cannot distinguish the original from the copy' },
    detach: rows.find(r => r.name_plugin_api === 'Detached') && { type_after: rows.find(r => r.name_plugin_api === 'Detached').type, key_after: rows.find(r => r.name_plugin_api === 'Detached').component_key_rest, shared_survives: rows.find(r => r.name_plugin_api === 'Detached').shared_survives },
  };
  return {
    shared_data_requires_explicit_query: by(r => r.shared_survives).length > 0 && by(r => r.default_rest_carries_plugin_data).length === 0,
    plugin_specific_requires_plugin_id: by(r => r.private_survives).length > 0,
    component_keys_resolve_in_rest: by(r => r.type === 'INSTANCE' && r.component_key_matches).length,
    instances_total: by(r => r.type === 'INSTANCE').length,
    operations: ops,
  };
}

// ---- REST (GET only) ---------------------------------------------------------------------------------------------------------------
async function get(path, token) {
  const r = await fetch('https://api.figma.com' + path, { method: 'GET', redirect: 'error', headers: { 'X-Figma-Token': token } });
  const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch { /* keep null */ }
  return { status: r.status, body };
}
async function readFile(fileKey, pluginId, token) {
  const q = s => `/v1/files/${encodeURIComponent(fileKey)}?${s}`;
  const [def, shared, own, comps, vars] = await Promise.all([
    get(q('depth=6'), token), get(q('depth=6&plugin_data=shared'), token), get(q(`depth=6&plugin_data=${encodeURIComponent(pluginId)}`), token),
    get(`/v1/files/${encodeURIComponent(fileKey)}/components`, token), get(`/v1/files/${encodeURIComponent(fileKey)}/variables/local`, token)]);
  const compMap = {}; for (const c of comps.body?.meta?.components || []) compMap[c.node_id] = { key: c.key, name: c.name };
  return {
    statuses: { default: def.status, shared: shared.status, plugin: own.status, components: comps.status, variables_local: vars.status },
    restNodes: { default: indexNodes(def.body?.document), shared: indexNodes(shared.body?.document), plugin: indexNodes(own.body?.document) },
    compMap, componentsById: Object.fromEntries(Object.entries(def.body?.components || {}).map(([id, c]) => [id, { key: c.key, name: c.name }])),
    variables: vars.status === 200 ? { collections: Object.keys(vars.body?.meta?.variableCollections || {}).length, variables: Object.keys(vars.body?.meta?.variables || {}).length } : null,
  };
}

function selfTest() {
  const mk = (id, extra) => ({ document: { id: '0:0', children: [{ id, ...extra }] } });
  const rest = { default: indexNodes(mk('1:1', { name: 'Renamed', componentId: 'c1' })), shared: indexNodes(mk('1:1', { sharedPluginData: { [NS]: { identity: 'second' } } })), plugin: indexNodes(mk('1:1', { pluginData: { PID: { identity: 'second' } } })) };
  const row = { node: '1:1', type: 'INSTANCE', name: 'Renamed', shared: 'second', private: 'second', key: 'K', bindings: null };
  const c = channelsFor(row, rest, { c1: { key: 'K' } }, 'PID');
  const ok = c.shared_survives && c.private_survives && c.component_key_matches && !c.default_rest_carries_plugin_data && c.name_rest === 'Renamed';
  console.log(ok ? 'self-test: comparison logic ok' : 'self-test: FAILED', '\nThis exercised built-in synthetic payloads only. It is NOT Figma identity evidence.');
  process.exit(ok ? 0 : 1);
}

async function main() {
  if (args['self-test']) return selfTest();
  const token = process.env.FIGMA_ACCESS_TOKEN; if (!token) throw new Error('Set FIGMA_ACCESS_TOKEN in your own shell (never paste it into chat or a file).');
  const pluginId = arg('plugin-id'); const out = arg('out');
  const result = { generated: new Date().toISOString(), read_only: true, files: {} };
  for (const [label, fileArg, readingsArg] of [['library', 'library-file', 'library-readings'], ['consumer', 'consumer-file', 'consumer-readings']]) {
    const rows = JSON.parse(fs.readFileSync(arg(readingsArg), 'utf8'));
    const f = await readFile(arg(fileArg), pluginId, token);
    const comps = { ...f.componentsById };
    const probes = rows.map(r => channelsFor(r, f.restNodes, comps, pluginId));
    result.files[label] = { rest_statuses: f.statuses, variables_local: f.variables, nodes_read_by_plugin_api: rows.length, probes, summary: classify(probes) };
  }
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  console.log('wrote', out, 'statuses:', JSON.stringify(Object.fromEntries(Object.entries(result.files).map(([k, v]) => [k, v.rest_statuses]))));
}
if (import.meta.url === new URL(`file://${fs.realpathSync(process.argv[1])}`).href) main().catch(e => { console.error(String(e.message || e)); process.exit(1); });
