#!/usr/bin/env node
// Generates the LOCAL development manifest: dist/manifest.json, from plugin/manifest.template.json.
//   node tools/make-manifest.mjs [--id <plugin-id>]
// The plugin id is private to the machine that owns the development plugin and is never committed: it comes from --id, from the environment
// variable TIMBERLAND_PLUGIN_ID, or, when neither is given, from .local/plugin-id (created once with a random development id; gitignored).
// The template is checked first: only the fields listed below may appear, network access must be "none" and no permission may be requested.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
function resolveId(argv) {
  const i = argv.indexOf('--id'); if (i >= 0) return argv[i + 1];
  if (process.env.TIMBERLAND_PLUGIN_ID) return process.env.TIMBERLAND_PLUGIN_ID;
  const f = path.join(root, '.local/plugin-id');
  if (!fs.existsSync(f)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'timberland-dev-' + crypto.randomBytes(8).toString('hex') + '\n'); }
  return fs.readFileSync(f, 'utf8').trim();
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const template = JSON.parse(fs.readFileSync(path.join(root, 'plugin/manifest.template.json'), 'utf8'));
  const m = makeManifest({ id: resolveId(process.argv.slice(2)), template });
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist/manifest.json'), JSON.stringify(m, null, 2) + '\n');
  console.log('wrote dist/manifest.json (local only; contains this machine\'s development plugin id; gitignored)');
}
