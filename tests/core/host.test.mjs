// Controller, message boundary, host adapter and read-only guarantees. The controller is exercised through a minimal Figma API fake that
// throws (and records) on ANY property outside the read-only subset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { core, root } from './helpers.mjs';

// The controller as shipped: run dist/code.js itself inside a vm sandbox that has ONLY what the Figma sandbox documents (no Node globals).
function runShipped({ name } = {}) {
  const sent = [], shown = [], notes = [], touched = []; let handler, closed = 0; const resizes = [];
  const allowed = { editorType: 'figma', root: { name: name ?? 'Synthetic Sandbox' }, ui: { resize: (w, h) => resizes.push([w, h]), postMessage: m => sent.push(m), set onmessage(h) { handler = h; }, get onmessage() { return handler; } },
    showUI: (html, o) => shown.push({ html, o }), notify: t => { notes.push(t); return {}; }, closePlugin: () => { closed++; } };
  const figma = new Proxy(allowed, { get(t, k) { touched.push(String(k)); if (!(k in t)) throw new Error('figma.' + String(k) + ' outside read-only subset'); return t[k]; } });
  const sandbox = { figma, __html__: '<html>ui</html>', console: { log() {}, error() {} } };
  vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(fs.readFileSync(path.join(root, 'dist/code.js'), 'utf8'), sandbox);
  return { sent, shown, notes, touched, resizes, send: m => handler(m), get closed() { return closed; } };
}

test('shipped controller runs in a sandbox with no Node globals and shows the UI once', () => {
  const c = runShipped(); assert.equal(c.shown.length, 1); assert.equal(c.shown[0].html, '<html>ui</html>');
  assert.equal(c.shown[0].o.themeColors, true); assert.ok(c.shown[0].o.title.includes('read-only'));
});
test('ui.ready is answered with read-only host facts that the UI-side validator accepts; no write capability is claimed', () => {
  const c = runShipped({ name: 'My Sandbox' }); c.send({ type: 'ui.ready' });
  const p = core.parseHostMessage(c.sent[0]); assert.equal(p.ok, true); assert.equal(p.message.readOnly, true); assert.equal(p.message.writesEnabled, false); assert.equal(p.message.documentName, 'My Sandbox');
});
test('invalid messages are rejected with host.error and never thrown on', () => {
  const c = runShipped();
  for (const bad of [null, undefined, 5, 'x', [], {}, { type: 5 }, { type: 'ui.nope' }, { type: 'ui.ready', extra: 1 }, { type: 'ui.resize', width: 5, height: 5 }, { type: 'ui.resize', width: 'a', height: 500 }, { type: 'ui.summary', compatibility: 'full' },
    { type: 'ui.summary', compatibility: 'bogus', errors: 0, warnings: 0, tokens: 0, components: 0 }, { type: 'ui.summary', compatibility: 'full', errors: -1, warnings: 0, tokens: 0, components: 0 }, { type: 'apply', plan: {} }, { type: 'figma.createFrame' }]) {
    const before = c.sent.length; assert.doesNotThrow(() => c.send(bad)); assert.equal(c.sent.length, before + 1); assert.equal(c.sent.at(-1).type, 'host.error'); assert.equal(c.sent.at(-1).code, 'message.rejected');
  }
  assert.equal(c.notes.length, 0); assert.equal(c.resizes.length, 0); assert.equal(c.closed, 0);
});
test('valid summary, resize and close are acted on exactly as specified', () => {
  const c = runShipped(); c.send({ type: 'ui.summary', compatibility: 'full', errors: 0, warnings: 1, tokens: 221, components: 51 }); assert.match(c.notes[0], /221 tokens, 51 components, 0 errors, 1 warnings \(read-only\)/);
  c.send({ type: 'ui.resize', width: 800, height: 600 }); assert.deepEqual(c.resizes, [[800, 600]]); c.send({ type: 'ui.close' }); assert.equal(c.closed, 1);
});
test('NO DOCUMENT MUTATION: across every valid and invalid message the controller touches only the read-only figma subset', () => {
  const c = runShipped();
  for (const m of [{ type: 'ui.ready' }, { type: 'ui.request-host-info' }, { type: 'ui.summary', compatibility: 'rejected', errors: 3, warnings: 0, tokens: 0, components: 0 }, { type: 'ui.resize', width: 700, height: 500 }, { type: 'bogus' }, { type: 'apply' }, null]) c.send(m);
  const allowed = new Set(['editorType', 'root', 'ui', 'showUI', 'notify', 'closePlugin']);
  assert.deepEqual([...new Set(c.touched)].filter(k => !allowed.has(k)), []);
});
test('the host adapter interface exposes no write method (structural check on the shipped source)', () => {
  const src = fs.readFileSync(path.join(root, 'src/plugin/host.ts'), 'utf8');
  const iface = src.slice(src.indexOf('export interface HostApi'), src.indexOf('/** Subset'));
  for (const m of iface.matchAll(/^\s+([A-Za-z]+)\(/gm)) assert.ok(['editorType', 'documentName', 'showUI', 'resizeUI', 'postToUI', 'onUIMessage', 'notify', 'closePlugin'].includes(m[1]), m[1]);
});
test('message validators: host messages cannot claim write capability; field limits hold', () => {
  const ok = { type: 'host.info', editorType: 'figma', documentName: 'x', readOnly: true, writesEnabled: false, pluginVersion: '1' };
  assert.equal(core.parseHostMessage(ok).ok, true);
  assert.equal(core.parseHostMessage({ ...ok, writesEnabled: true }).ok, false); assert.equal(core.parseHostMessage({ ...ok, readOnly: false }).ok, false);
  assert.equal(core.parseHostMessage({ ...ok, documentName: 'x'.repeat(301) }).ok, false); assert.equal(core.parseHostMessage({ ...ok, extra: 1 }).ok, false);
  assert.equal(core.parseHostMessage({ type: 'host.error', code: 'message.rejected', detail: 'd' }).ok, true); assert.equal(core.parseHostMessage({ type: 'host.error', code: 'other', detail: 'd' }).ok, false);
  assert.equal(core.parseHostMessage({ type: 'x' }).ok, false);
  assert.equal(core.parseUiMessage({ type: 'ui.resize', width: 320, height: 240 }).ok, true); assert.equal(core.parseUiMessage({ type: 'ui.resize', width: 1601, height: 240 }).ok, false); assert.equal(core.parseUiMessage({ type: 'ui.resize', width: 400.5, height: 300 }).ok, false);
});

// ---- the same controller through the TypeScript Figma fake (dist/plugin-test.mjs) ----
const T = await import(path.join(root, 'dist/plugin-test.mjs'));
test('fake Figma: controller + production host adapter answer ui.ready and record only read-only subset use', () => {
  const f = T.createFakeFigma({ name: 'Fake Doc' }); T.createController(T.figmaHost(f.figma), '<html></html>');
  assert.equal(f.shown.length, 1); assert.equal(f.shown[0].options.themeColors, true);
  f.send({ type: 'ui.ready' }); assert.equal(f.sent[0].documentName, 'Fake Doc'); assert.equal(f.sent[0].pluginVersion, T.PLUGIN_VERSION);
  f.send({ type: 'ui.close' }); assert.equal(f.closed, 1);
  const allowed = new Set(['ok:editorType', 'ok:root', 'ok:ui', 'ok:showUI', 'ok:notify', 'ok:closePlugin', 'set:onmessage']);
  assert.deepEqual([...new Set(f.touched)].filter(k => !allowed.has(k)), []);
});
test('fake Figma: any attempt to reach outside the subset (e.g. creating a node) throws and is recorded', () => {
  const f = T.createFakeFigma(); assert.throws(() => f.figma.createFrame(), /outside the read-only subset/); assert.throws(() => f.figma.variables, /outside/); assert.ok(f.touched.includes('createFrame'));
});
