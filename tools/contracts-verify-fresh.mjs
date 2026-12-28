#!/usr/bin/env node
// Verify the pinned contracts against a FRESH canonical export of a framework checkout (never against a cached copy).
//   node tools/contracts-verify-fresh.mjs <framework checkout>        (or TIMBERLAND_FRAMEWORK=<checkout>)
// Runs the framework's own `design-system:export` into a new temporary directory, then `contracts-verify --against` it. Also prints the
// framework commit that produced the export so the pin note can be checked by eye. Writes nothing outside the temporary directory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fw = process.argv[2] || process.env.TIMBERLAND_FRAMEWORK;
if (!fw || !fs.existsSync(path.join(fw, 'src/tools/design-integration/export.mjs'))) { console.error('usage: contracts-verify-fresh.mjs <framework checkout>'); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-fresh-export-')); const out = path.join(tmp, 'export');
const ex = spawnSync(process.execPath, [path.join(fw, 'src/tools/design-integration/export.mjs'), '--out', out], { cwd: fw, encoding: 'utf8' });
if (ex.status !== 0) { console.error(ex.stderr || ex.stdout); process.exit(1); }
const head = spawnSync('git', ['-C', fw, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
console.log(`fresh export of framework ${head || '(not a git checkout)'}: ${ex.stdout.split('\n')[0]}`);
const v = spawnSync(process.execPath, [path.join(root, 'tools/contracts-verify.mjs'), '--against', out], { encoding: 'utf8' });
process.stdout.write(v.stdout); process.stderr.write(v.stderr); process.exit(v.status ?? 1);
