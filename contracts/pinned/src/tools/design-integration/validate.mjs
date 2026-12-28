#!/usr/bin/env node
/**
 * design-system:validate - validate design-integration contract documents, or the shared synthetic fixture catalogue, offline and read-only.
 *
 * design-system:validate — validate design-integration contract documents offline.
 *
 *   node src/tools/design-integration/validate.mjs                       run the shared synthetic fixture catalogue (default)
 *   node src/tools/design-integration/validate.mjs --document <file> --kind <kind> [context options] [--json]
 *
 * Context options (each a path to a JSON document of the matching kind): --registry --mapping --library-map --tokens --variables
 * --export --bundle. Exit codes: 0 accepted / all cases pass, 1 rejected / a case fails, 2 usage or unreadable input.
 * Offline and read-only: no WordPress, no Figma, no network, no model, and nothing is written.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, validateDocument, readJsonFile, CONTRACTS_DIR } from './lib/index.mjs';
import { openFixtures, runCase, check } from './lib/runner.mjs';
import { canonicalize } from './lib/canonical.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const flag = n => args.includes(`--${n}`);
const usage = () => { console.error('usage: validate.mjs [--fixtures <dir>] | --document <file> --kind <kind> [--registry f --mapping f --library-map f --tokens f --variables f --export f --bundle f] [--json]'); process.exit(2); };
if (flag('help')) usage();

const contracts = loadContracts(CONTRACTS_DIR);
const load = f => { const r = readJsonFile(path.resolve(f)); if (!r.ok) { console.error(`${f}: ${r.code}: ${r.message}`); process.exit(2); } return r.value; };

if (opt('document')) {
  const kind = opt('kind'); if (!kind) usage();
  const ctx = { contracts };
  for (const [o, k] of [['registry', 'registry'], ['mapping', 'mapping'], ['library-map', 'libraryMap'], ['tokens', 'tokens'], ['variables', 'variableExport'], ['export', 'export'], ['bundle', 'bundle']]) if (opt(o)) ctx[k] = load(opt(o));
  const rep = validateDocument(kind, load(opt('document')), ctx, { artifact: path.basename(opt('document')) });
  if (flag('json')) console.log(canonicalize(rep));
  else {
    console.log(`${kind}: ${rep.accepted ? 'accepted' : 'REJECTED'} (${rep.summary.error} errors, ${rep.summary.warning} warnings, ${rep.summary.info} info)`);
    for (const f of rep.findings) console.log(`  ${f.severity.padEnd(7)} ${f.code}  ${f.path}${f.occurrence ? `  [${f.occurrence}]` : ''}${f.expected ? `  expected ${f.expected}` : ''}${f.actual ? `  actual ${f.actual}` : ''}`);
  }
  process.exit(rep.accepted ? 0 : 1);
}

// Fixture catalogue
const dir = opt('fixtures') ? path.resolve(opt('fixtures')) : path.resolve(here, '../../../tests/design-integration/fixtures');
const fx = openFixtures(dir); let pass = 0; const failures = [];
for (const c of fx.catalogue.cases) { let bad; try { bad = check(c, runCase(c, fx, contracts)); } catch (e) { bad = [`threw: ${e.message}`]; } if (bad.length) failures.push({ id: c.id, problems: bad }); else pass++; }
if (flag('json')) console.log(canonicalize({ cases: fx.catalogue.cases.length, pass, failures }));
else { console.log(`fixture catalogue: ${pass}/${fx.catalogue.cases.length} cases match their written expectations (simulated coverage; not measured Figma behaviour)`); for (const f of failures) console.log(`  FAIL ${f.id}\n    ${f.problems.join('\n    ')}`); }
process.exit(failures.length ? 1 : 0);
