#!/usr/bin/env node
// Builds the development plugin. Offline: no network, no package downloads.
//   node tools/build.mjs          production: minified, no source maps          -> dist/{code.js, ui.html, manifest.template.json}
//   node tools/build.mjs --dev    development: readable, with inline source map  -> dist/
// Also writes dist/plugin-test.mjs (controller + adapter + Figma fake, test only) and dist/core.mjs: the same portable core as an ES module for the Node test harness (identical aliases and adapters).
//
// Outputs:
//   dist/code.js   plugin controller (Figma main-thread sandbox). Contains NO validators, hashing or contract data.
//   dist/ui.html   the whole UI as one file (script and styles inlined) - Figma loads the UI from a single HTML file.
//   dist/core.mjs  portable core for tests (not shipped to Figma).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const PINNED = path.join(root, 'contracts/pinned');
const FW = path.join(PINNED, 'src/tools/design-integration');
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// The pinned contract data, embedded as TEXT and parsed with the framework's strict reader at load (duplicate keys refused, null-prototype objects).
const contractData = {
  name: 'timberland-contract-data',
  setup(b) {
    b.onResolve({ filter: /^virtual:contracts$/ }, () => ({ path: 'contracts', namespace: 'tl-contracts' }));
    b.onLoad({ filter: /.*/, namespace: 'tl-contracts' }, () => {
      const D = path.join(PINNED, 'src/DesignIntegration');
      const text = f => fs.readFileSync(path.join(D, f), 'utf8');
      const schemas = Object.fromEntries(fs.readdirSync(path.join(D, 'Contracts/schemas')).sort().filter(f => f.endsWith('.schema.json')).map(f => [f, text('Contracts/schemas/' + f)]));
      const pkg = JSON.parse(fs.readFileSync(path.join(PINNED, 'contract-package.json'), 'utf8'));
      return { loader: 'js', contents: `export default ${JSON.stringify({ versions: text('Contracts/contract-versions.json'), catalogue: text('Contracts/findings.json'), vocab: text('Mappings/transforms.json'), schemas, packageDigest: pkg.packageDigest })};` };
    });
  },
};
// The single platform seam: the framework's node:crypto SHA-256 module is replaced by the audited implementation.
const sha256Seam = {
  name: 'sha256-seam',
  setup(b) { b.onResolve({ filter: /(^|\/)sha256\.mjs$/ }, a => (a.resolveDir.startsWith(FW) ? { path: path.join(root, 'src/adapters/sha256-noble.mjs') } : undefined)); },
};
const common = { bundle: true, logLevel: 'warning', legalComments: 'none', alias: { '@framework': FW }, plugins: [contractData, sha256Seam], sourcemap: dev ? 'inline' : false, minify: !dev, define: { __DEV__: String(dev) } };

// 1. controller: main-thread sandbox. No DOM, no fetch, no Node. ES2020 per the documented sandbox.
await build({ ...common, entryPoints: [path.join(root, 'src/plugin/code.ts')], outfile: path.join(out, 'code.js'), format: 'iife', target: 'es2020', platform: 'neutral', mainFields: ['module', 'main'] });
// 2. UI: browser iframe; script and CSS inlined into one HTML file.
const ui = await build({ ...common, entryPoints: [path.join(root, 'src/ui/main.ts')], write: false, outdir: path.join(out, '_ui'), format: 'iife', target: 'es2020', platform: 'browser' });
const js = ui.outputFiles.find(f => f.path.endsWith('.js')).text;
const css = fs.readFileSync(path.join(root, 'src/ui/styles.css'), 'utf8');
let html = fs.readFileSync(path.join(root, 'src/ui/index.html'), 'utf8');
const esc = s => s.replace(/<\/(script|style)/gi, '<\\/$1');
html = html.replace('/*__STYLES__*/', () => esc(css)).replace('/*__SCRIPT__*/', () => esc(js));
fs.writeFileSync(path.join(out, 'ui.html'), html);
fs.rmSync(path.join(out, '_ui'), { recursive: true, force: true });
// 3. portable core for Node tests
await build({ ...common, entryPoints: [path.join(root, 'src/core/index.ts')], outfile: path.join(out, 'core.mjs'), format: 'esm', target: 'es2022', platform: 'neutral', mainFields: ['module', 'main'], sourcemap: false, minify: false });
await build({ ...common, entryPoints: [path.join(root, 'src/plugin/test-entry.ts')], outfile: path.join(out, 'plugin-test.mjs'), format: 'esm', target: 'es2022', platform: 'neutral', sourcemap: false, minify: false });
fs.copyFileSync(path.join(root, 'plugin/manifest.template.json'), path.join(out, 'manifest.template.json'));
// The build never creates an identity, but it keeps a configured plugin usable: dist is recreated above, so the manifest is rewritten here.
const { writeManifestIfConfigured } = await import('./make-manifest.mjs');
const manifestState = writeManifestIfConfigured(root);
const sizes = ['code.js', 'ui.html', 'core.mjs'].map(f => `${f} ${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KiB`);
console.log(`built ${dev ? 'development' : 'production'}: ${sizes.join(', ')}; manifest ${manifestState === 'written' ? 'written' : 'not written (no local plugin identity configured; see npm run manifest)'}`);
