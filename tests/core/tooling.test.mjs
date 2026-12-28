import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { root, core } from './helpers.mjs';
import { checkTemplate, makeManifest, ALLOWED, main, readIdentity } from '../../tools/make-manifest.mjs';
/** A disposable copy of the repository (tools, plugin template, and, for real builds, sources). Never touches the real dist or .local. */
function sandbox(full) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-lifecycle-'));
  const keep = full ? ['tools', 'plugin', 'src', 'contracts', 'package.json', 'tsconfig.json', 'tsconfig.core.json', 'tsconfig.ui.json'] : ['plugin'];
  for (const k of keep) fs.cpSync(path.join(root, k), path.join(d, k), { recursive: true });
  if (full) fs.symlinkSync(path.join(root, 'node_modules'), path.join(d, 'node_modules'));
  return d;
}
import { inspectTexts } from '../../tools/inspect-bundle.mjs';

const template = () => JSON.parse(fs.readFileSync(path.join(root, 'plugin/manifest.template.json'), 'utf8'));
const code = fs.readFileSync(path.join(root, 'dist/code.js'), 'utf8'), ui = fs.readFileSync(path.join(root, 'dist/ui.html'), 'utf8');

test('manifest template: placeholder id, no permissions, no network, dynamic-page, figma editor only', () => {
  const t = template(); assert.deepEqual(checkTemplate(t), []); assert.ok(t.id.includes('__PLUGIN_ID__'));
  assert.deepEqual(Object.keys(t).filter(k => !ALLOWED.includes(k)), []); assert.deepEqual(t.networkAccess.allowedDomains, ['none']); assert.equal(t.permissions, undefined);
});
test('manifest template checks refuse permissions, capabilities, proposed API, network, a committed id and other editors (mutations)', () => {
  const m = fn => { const t = template(); fn(t); return checkTemplate(t); };
  assert.ok(m(t => { t.permissions = ['currentuser']; }).length); assert.ok(m(t => { t.capabilities = ['inspect']; }).length); assert.ok(m(t => { t.enableProposedApi = true; }).length);
  assert.ok(m(t => { t.networkAccess.allowedDomains = ['*']; }).length); assert.ok(m(t => { t.networkAccess.devAllowedDomains = ['http://localhost:3000']; }).length); assert.ok(m(t => { delete t.networkAccess; }).length);
  assert.ok(m(t => { t.id = '1234567890123456789'; }).length); assert.ok(m(t => { t.editorType = ['figma', 'dev']; }).length); assert.ok(m(t => { delete t.documentAccess; }).length); assert.ok(m(t => { t.menu = []; }).length);
});
test('makeManifest substitutes only the id and rejects malformed ids', () => {
  const t = template(); const m = makeManifest({ id: 'timberland-dev-abc123', template: t });
  assert.equal(m.id, 'timberland-dev-abc123'); assert.deepEqual({ ...m, id: t.id }, t);
  for (const bad of ['', 'a b', 'x'.repeat(65), '../x', 'short']) assert.throws(() => makeManifest({ id: bad, template: t }));
});
test('manifest generation: refuses to invent an identity, adopts a Figma-generated id, never prints it, writes a valid manifest', () => {
  const sb = sandbox(false);
  const o = []; const log = m => o.push(m);
  assert.equal(main([], sb, {}, log), 2); assert.match(o.join('\n'), /Plugins > Development > New plugin/); assert.ok(!fs.existsSync(path.join(sb, 'dist/manifest.json')), 'nothing written without an identity');
  assert.ok(!fs.existsSync(path.join(sb, '.local')), 'no identity was created silently');
  const fig = path.join(sb, 'figma-generated.json'); fs.writeFileSync(fig, JSON.stringify({ name: 'x', id: '737805260747778092', api: '1.0.0' }));
  const o2 = []; assert.equal(main(['--adopt', fig], sb, {}, m => o2.push(m)), 0);
  const m = JSON.parse(fs.readFileSync(path.join(sb, 'dist/manifest.json'), 'utf8')); assert.equal(m.id, '737805260747778092'); assert.equal(m.main, 'code.js'); assert.equal(m.networkAccess.allowedDomains[0], 'none');
  const st = []; assert.equal(main(['--status'], sb, {}, x => st.push(x)), 0); assert.ok(!st.join('').includes('737805260747778092'), 'status never prints the id'); assert.ok(!o2.join('').includes('737805260747778092'));
  assert.equal(readIdentity(sb, {}).source, 'figma-assigned');
  assert.throws(() => main(['--adopt', path.join(sb, 'plugin/manifest.template.json')], sb, {}, () => {}), /plugin id must be/, 'the placeholder id of the template is not a plugin id');
});
test('generated local identity is opt-in, labelled unverified, and never replaces an existing identity', () => {
  const sb = sandbox(false); const o = [];
  assert.equal(main(['--generate-local-id'], sb, {}, x => o.push(x)), 0);
  const id1 = readIdentity(sb, {}); assert.equal(id1.source, 'unverified-local'); assert.match(id1.id, /^timberland-dev-[0-9a-f]{16}$/);
  const st = []; main(['--status'], sb, {}, x => st.push(x)); assert.match(st.join(''), /NOT confirmed by Figma/);
  main(['--generate-local-id'], sb, {}, () => {}); assert.equal(readIdentity(sb, {}).id, id1.id, 'stable across repeated invocations');
  main([], sb, {}, () => {}); assert.equal(readIdentity(sb, {}).id, id1.id);
});
test('missing or damaged identity configuration is reported, not papered over', () => {
  const sb = sandbox(false); fs.mkdirSync(path.join(sb, '.local')); fs.writeFileSync(path.join(sb, '.local/identity.json'), '{nope');
  assert.throws(() => readIdentity(sb, {}), /not valid JSON/);
  fs.writeFileSync(path.join(sb, '.local/identity.json'), JSON.stringify({ id: 'a b' })); assert.throws(() => readIdentity(sb, {}), /no valid plugin id/);
  assert.equal(readIdentity(sandbox(false), {}), null);
  assert.equal(readIdentity(sandbox(false), { TIMBERLAND_PLUGIN_ID: 'env-plugin-id-1' }).source, 'environment');
  assert.throws(() => main(['--id', 'bad id'], sandbox(false), {}, () => {}), /plugin id must be/);
});
test('the template and every tracked file carry no plugin identifier (placeholder only; .local and dist are ignored)', () => {
  const tracked = spawnSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  assert.ok(!tracked.some(f => f.startsWith('.local/') || f.startsWith('dist/') || f === 'manifest.json'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'plugin/manifest.template.json'), 'utf8')).id, '__PLUGIN_ID__');
  for (const f of ['.local/', 'dist/']) assert.ok(fs.readFileSync(path.join(root, '.gitignore'), 'utf8').includes(f));
  const IDLIKE = /"id"\s*:\s*"(?!__PLUGIN_ID__)[0-9]{12,}"/;
  for (const f of tracked.filter(f => /\.(json|md|mjs|ts)$/.test(f) && !f.startsWith('contracts/pinned/') && !f.startsWith('fixtures/golden/') && fs.existsSync(path.join(root, f)))) assert.ok(!IDLIKE.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
test('build lifecycle (real builds in a disposable copy): builds without identity; a configured identity survives repeated production and development builds with an unchanged manifest', { timeout: 300000 }, () => {
  const sb = sandbox(true); const build = (...a) => spawnSync(process.execPath, [path.join(sb, 'tools/build.mjs'), ...a], { cwd: sb, encoding: 'utf8', env: { ...process.env, TIMBERLAND_PLUGIN_ID: '' } });
  let r = build(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /manifest not written/); assert.ok(fs.existsSync(path.join(sb, 'dist/code.js'))); assert.ok(fs.existsSync(path.join(sb, 'dist/ui.html'))); assert.ok(!fs.existsSync(path.join(sb, 'dist/manifest.json')));
  assert.ok(!fs.existsSync(path.join(sb, '.local')), 'a build never creates an identity');
  assert.equal(main(['--id', 'test-identity-0001'], sb, {}, () => {}), 0);
  const mf = () => fs.readFileSync(path.join(sb, 'dist/manifest.json'), 'utf8'); const first = mf();
  for (const args of [[], ['--dev'], [], ['--dev']]) { r = build(...args); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /manifest written/); assert.equal(mf(), first, 'identical manifest after a rebuild'); }
  assert.equal(JSON.parse(first).id, 'test-identity-0001');
  { const mm = JSON.parse(first); for (const k of ['main', 'ui']) assert.ok(fs.existsSync(path.join(sb, 'dist', mm[k])), `manifest ${k} resolves to a built file`); assert.deepEqual(mm.networkAccess.allowedDomains, ['none']); assert.ok(!('permissions' in mm) && !('enableProposedApi' in mm)); }
  const ui = fs.readFileSync(path.join(sb, 'dist/ui.html'), 'utf8'); assert.ok(!ui.includes('test-identity-0001') && !fs.readFileSync(path.join(sb, 'dist/code.js'), 'utf8').includes('test-identity-0001'), 'the id is not embedded in the shipped bundles');
});
test('shipped bundles are clean: no Node runtime, no network, no dynamic code, no HTML sinks, no document-writing API, CSP forbids connections', () => {
  const r = inspectTexts(code, ui, template()); assert.deepEqual(r.problems, []); assert.equal(r.clean, true); assert.equal(r.ui.cspForbidsConnections, true); assert.equal(r.ui.externalResourceTags, 0);
});
test('bundle inspection detects what it claims to (mutation coverage: each injected defect is reported)', () => {
  const inject = (where, snippet) => where === 'code' ? inspectTexts(code + '\n' + snippet, ui, template()) : inspectTexts(code, ui.replace('</script>', snippet + '\n</script>'), template());
  for (const s of ['require("fs")', 'import x from "y"', 'const a = process.env.HOME', 'fetch("https://x.test")', 'new XMLHttpRequest()', 'new WebSocket("wss://x")', 'eval("1")', 'new Function("return 1")', 'figma.createFrame()', 'figma.variables.createVariable()', 'node.setPluginData("a","b")', 'figma.clientStorage.setAsync("k",1)', 'n.remove()', 'figma.root.setPluginData("a","b")', 'x = "https://example.test/a"'])
    assert.equal(inject('code', s).clean, false, 'controller: ' + s);
  for (const s of ['fetch("/x")', 'navigator.sendBeacon("/x")', 'el.innerHTML = x', 'document.write("x")', 'eval("1")', 'new Worker("w.js")', 'const f = require("fs")'])
    assert.equal(inject('ui', s).clean, false, 'ui: ' + s);
  assert.equal(inspectTexts(code, ui.replace(/connect-src 'none'; /, ''), template()).clean, false);
  assert.equal(inspectTexts(code, ui.replace('<div id="app"', '<script src="https://x.test/a.js"></script><div id="app"'), template()).clean, false);
  assert.equal(inspectTexts(code, ui, { ...template(), permissions: ['teamlibrary'] }).clean, false);
});
test('the controller bundle holds no validators, hashing or contract data', () => {
  assert.ok(code.length < 8000, `${code.length} bytes`); assert.ok(!/sha256|schema|contract-versions/i.test(code));
});
test('the production UI bundle is minified; the development build is readable and carries a source map', () => {
  const dev = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-dev-')); try {
    const r = spawnSync(process.execPath, [path.join(root, 'tools/build.mjs'), '--dev'], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
    const d = fs.readFileSync(path.join(root, 'dist/code.js'), 'utf8'); assert.ok(d.includes('sourceMappingURL=data:'), 'dev build has an inline source map'); assert.ok(d.length > code.length);
  } finally { fs.rmSync(dev, { recursive: true, force: true }); spawnSync(process.execPath, [path.join(root, 'tools/build.mjs')], { cwd: root }); }
  assert.ok(!/sourceMappingURL/.test(fs.readFileSync(path.join(root, 'dist/code.js'), 'utf8')));
});
test('nothing the bundle can import comes from outside the repository: the framework code is the PINNED copy', () => {
  assert.equal(core.PINNED_PACKAGE_DIGEST, JSON.parse(fs.readFileSync(path.join(root, 'contracts/pin.json'), 'utf8')).packageDigest);
  const r = spawnSync(process.execPath, [path.join(root, 'tools/contracts-verify.mjs')], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout);
});
test('pin verification against a FRESH canonical framework export (needs TIMBERLAND_FRAMEWORK=<checkout>)', { skip: process.env.TIMBERLAND_FRAMEWORK ? false : 'TIMBERLAND_FRAMEWORK not set' }, () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/contracts-verify-fresh.mjs'), process.env.TIMBERLAND_FRAMEWORK], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /match pin\.json and the framework export/);
});
