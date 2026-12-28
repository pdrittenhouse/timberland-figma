#!/usr/bin/env node
// Generates the LOCAL development manifest: dist/manifest.json, from plugin/manifest.template.json.
//   node tools/make-manifest.mjs                        write dist/manifest.json from the configured local identity
//   node tools/make-manifest.mjs --status               report whether an identity is configured (never prints the id)
//   node tools/make-manifest.mjs --adopt <manifest>     take the id from a manifest Figma generated (Plugins > Development > New plugin)
//   node tools/make-manifest.mjs --id <id>              store this id (an id Figma assigned to you)
//   node tools/make-manifest.mjs --generate-local-id    OPT-IN: invent a random id; Figma Desktop acceptance of it is UNVERIFIED
// The plugin id is private to the machine that owns the development plugin and is never committed. Figma's documentation says the id "will be
// assigned to you by Figma" (created with Plugins > Development > New plugin); whether Figma Desktop also accepts an invented id is NOT stated, so
// this tool never invents one silently. The identity lives in .local/identity.json (gitignored) or TIMBERLAND_PLUGIN_ID, survives every build,
// and `build` re-writes dist/manifest.json from it, so a rebuild never leaves a configured plugin without its manifest.
// The template is checked first: only the fields listed below may appear, network access must be "none" and no permission may be requested.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ALLOWED = ['name', 'id', 'api', 'main', 'ui', 'editorType', 'documentAccess', 'networkAccess'];
export function checkTemplate(t) {
  const problems = [];
  for (const k of Object.keys(t)) if (!ALLOWED.includes(k)) problems.push(`manifest field "${k}" is not allowed in this phase (permissions, capabilities, proposed or private APIs, menus and parameters are all refused)`);
  if (t.documentAccess !== 'dynamic-page') problems.push('documentAccess must be "dynamic-page"');
  if (JSON.stringify(t.networkAccess?.allowedDomains) !== '["none"]') problems.push('networkAccess.allowedDomains must be exactly ["none"]');
  if (t.networkAccess && Object.keys(t.networkAccess).some(k => !['allowedDomains', 'reasoning'].includes(k))) problems.push('networkAccess may hold only allowedDomains and reasoning (no devAllowedDomains)');
  if (JSON.stringify(t.editorType) !== '["figma"]') problems.push('editorType must be ["figma"]');
  if (t.main !== 'code.js' || t.ui !== 'ui.html') problems.push('main must be code.js and ui must be ui.html');
  if (typeof t.id !== 'string' || !t.id.includes('__PLUGIN_ID__')) problems.push('the committed template must carry the __PLUGIN_ID__ placeholder, never a real id');
  return problems;
}
export function makeManifest({ id, template }) {
  const problems = checkTemplate(template); if (problems.length) throw new Error(problems.join('\n'));
  if (!/^[A-Za-z0-9._-]{6,64}$/.test(id)) throw new Error('plugin id must be 6-64 characters of letters, digits, dot, dash or underscore');
  return { ...template, id };
}
export const ID_PATTERN = /^[A-Za-z0-9._-]{6,64}$/;
const isPlaceholder = id => id.includes('__PLUGIN_ID__');
const identityFile = root => path.join(root, '.local/identity.json');
/** The configured identity, or null. Order: TIMBERLAND_PLUGIN_ID, then .local/identity.json. Never creates anything. */
export function readIdentity(root = defaultRoot, env = process.env) {
  if (env.TIMBERLAND_PLUGIN_ID) return { id: env.TIMBERLAND_PLUGIN_ID, source: 'environment' };
  const f = identityFile(root); if (!fs.existsSync(f)) return null;
  let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { throw new Error('.local/identity.json is not valid JSON; fix or remove it'); }
  if (typeof j?.id !== 'string' || !ID_PATTERN.test(j.id)) throw new Error('.local/identity.json holds no valid plugin id');
  return { id: j.id, source: j.source ?? 'unknown' };
}
export function storeIdentity(root, id, source) {
  if (!ID_PATTERN.test(id) || isPlaceholder(id)) throw new Error('plugin id must be 6-64 characters of letters, digits, dot, dash or underscore (and not the template placeholder)');
  fs.mkdirSync(path.join(root, '.local'), { recursive: true });
  fs.writeFileSync(identityFile(root), JSON.stringify({ id, source }, null, 2) + '\n');
}
export const NEEDS_IDENTITY = 'No development plugin identity is configured. The build output is complete without one; only dist/manifest.json needs it.\n'
  + 'Owner step (supported by Figma): in Figma Desktop choose Plugins > Development > New plugin, create any plugin, then run\n'
  + '  npm run manifest -- --adopt <path to the manifest.json Figma created>\n'
  + 'Alternative (UNVERIFIED that Figma accepts it): npm run manifest -- --generate-local-id';
/** Write dist/manifest.json when an identity is configured. Returns 'written' | 'no-identity'. Never invents an identity. */
export function writeManifestIfConfigured(root = defaultRoot, env = process.env) {
  const ident = readIdentity(root, env); if (!ident) return 'no-identity';
  const template = JSON.parse(fs.readFileSync(path.join(root, 'plugin/manifest.template.json'), 'utf8'));
  const m = makeManifest({ id: ident.id, template });
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist/manifest.json'), JSON.stringify(m, null, 2) + '\n');
  return 'written';
}
export function main(argv, root = defaultRoot, env = process.env, log = console.log) {
  const arg = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  if (argv.includes('--status')) { const i = readIdentity(root, env); log(i ? `identity configured (source: ${i.source}${i.source === 'unverified-local' ? ', NOT confirmed by Figma' : ''})` : 'no identity configured'); return i ? 0 : 2; }
  if (argv.includes('--adopt')) {
    const f = arg('--adopt'); if (!f) { log('--adopt needs the path of a manifest.json'); return 1; }
    const m = JSON.parse(fs.readFileSync(f, 'utf8')); if (typeof m.id !== 'string') { log('that manifest has no id'); return 1; }
    storeIdentity(root, m.id, 'figma-assigned');
  } else if (arg('--id')) storeIdentity(root, arg('--id'), 'supplied');
  else if (argv.includes('--generate-local-id')) {
    if (readIdentity(root, env)) { log('an identity is already configured; not replacing it'); } else storeIdentity(root, 'timberland-dev-' + crypto.randomBytes(8).toString('hex'), 'unverified-local');
  }
  const r = writeManifestIfConfigured(root, env);
  if (r === 'no-identity') { log(NEEDS_IDENTITY); return 2; }
  log("wrote dist/manifest.json (local only; contains this machine's development plugin id; gitignored)");
  return 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
