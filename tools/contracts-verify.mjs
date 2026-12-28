#!/usr/bin/env node
// contracts:verify — is the vendored contract package intact, and does it still match what pin.json says (and, with --against, what the
// framework exports now)? Standalone: no dependencies, no network, reads only this repository and the directory named by --against.
//
//   node tools/contracts-verify.mjs [--against <fresh framework export dir>]     exit 0 ok, 1 drift or damage, 2 usage
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = b => 'sha256:' + crypto.createHash('sha256').update(b).digest('hex');
const rel = p => p.split(path.sep).join('/');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

// The same canonical form the framework uses for the package digest: sorted keys, no whitespace. Manifests contain only strings, integers,
// booleans, objects and arrays, so this minimal form is exact for them.
const canon = v => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v !== null && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));

export function verifyDir(dir) {
  const problems = [];
  let m; try { m = read(path.join(dir, 'contract-package.json')); } catch (e) { return { problems: [`cannot read manifest in ${dir}: ${e.message}`], manifest: null }; }
  if (m.kind !== 'timberland-design-contract-package' || m.format !== 1) problems.push('not a contract package of a format this tool reads');
  const { packageDigest, ...body } = m;
  if (sha(Buffer.from(canon(body))) !== packageDigest) problems.push('manifest does not match its own packageDigest');
  for (const [k, e] of Object.entries(m.files ?? {})) {
    const p = path.join(dir, k);
    if (!fs.existsSync(p)) problems.push(`missing ${k}`); else if (sha(fs.readFileSync(p)) !== e.digest) problems.push(`changed ${k}`);
  }
  const listed = new Set(Object.keys(m.files ?? {}));
  for (const f of walk(dir)) { const r = rel(path.relative(dir, f)); if (r !== 'contract-package.json' && !listed.has(r)) problems.push(`unlisted ${r}`); }
  return { problems, manifest: m };
}

export function verify(pinnedDir = path.join(root, 'contracts/pinned'), pinFile = path.join(root, 'contracts/pin.json'), against = null) {
  const { problems, manifest } = verifyDir(pinnedDir);
  const pin = read(pinFile);
  if (manifest) {
    if (manifest.packageDigest !== pin.packageDigest) problems.push(`pin.json expects ${pin.packageDigest} but the vendored package is ${manifest.packageDigest}`);
    if (Object.keys(manifest.files).length !== pin.fileCount) problems.push(`pin.json expects ${pin.fileCount} files, package lists ${Object.keys(manifest.files).length}`);
  }
  if (against) {
    const other = verifyDir(against);
    for (const p of other.problems) problems.push(`framework export: ${p}`);
    if (manifest && other.manifest && other.manifest.packageDigest !== manifest.packageDigest) {
      problems.push(`pinned package differs from the framework export (${manifest.packageDigest.slice(0, 19)}... vs ${other.manifest.packageDigest.slice(0, 19)}...)`);
      for (const k of new Set([...Object.keys(manifest.files), ...Object.keys(other.manifest.files)])) {
        if (!manifest.files[k]) problems.push(`framework now ships ${k}`); else if (!other.manifest.files[k]) problems.push(`framework no longer ships ${k}`); else if (manifest.files[k].digest !== other.manifest.files[k].digest) problems.push(`drift in ${k}`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const i = process.argv.indexOf('--against');
  const problems = verify(undefined, undefined, i >= 0 ? path.resolve(process.argv[i + 1]) : null);
  if (problems.length) { console.log('pinned contracts have drifted or are damaged:'); for (const p of problems) console.log('  ' + p); process.exit(1); }
  console.log('pinned contracts are intact and match pin.json' + (i >= 0 ? ' and the framework export' : ''));
}
