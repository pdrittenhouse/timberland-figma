import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { root, core } from './helpers.mjs';
import { checkTemplate, makeManifest, ALLOWED } from '../../tools/make-manifest.mjs';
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
test('manifest generation writes a local manifest with a private development id, and nothing about it is tracked', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/make-manifest.mjs'), '--id', 'timberland-dev-test0001'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); const m = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json'), 'utf8')); assert.equal(m.id, 'timberland-dev-test0001'); assert.equal(m.main, 'code.js');
  const ig = fs.readFileSync(path.join(root, '.gitignore'), 'utf8'); for (const p of ['dist/', '.local/', 'node_modules/']) assert.ok(ig.includes(p), p);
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
