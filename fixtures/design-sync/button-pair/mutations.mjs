#!/usr/bin/env node
// Mutation tests for the reference checker: deliberately invalidate a private copy of the fixture and require check.mjs to exit nonzero.
// A control run on the unmodified copy must exit 0, otherwise the mutation results mean nothing.
// Usage: node mutations.mjs   (exit 0 = the checker caught every mutation)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = ['oracle.mjs', 'check.mjs', 'scenario.json', 'cases.json', 'baseline.export.json', 'unchanged-recapture.export.json', 'moved-instance.export.json', 'label-changed.export.json', 'duplicate-identity.export.json', 'partial-coverage.export.json'];
const edit = (dir, file, fn) => { const p = path.join(dir, file); const j = JSON.parse(fs.readFileSync(p, 'utf8')); fn(j); fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); };
const caseOf = (j, id) => j.cases.find((c) => c.id === id);

export const MUTATIONS = {
  'empty the WordPress tree': (d) => edit(d, 'scenario.json', (s) => { s.wordpress.children = []; }),
  'change the expected removal result': (d) => edit(d, 'cases.json', (j) => { caseOf(j, 'comparison-occurrence-removed').expect.removed = []; }),
  'change the expected partial-coverage removal result': (d) => edit(d, 'cases.json', (j) => { caseOf(j, 'comparison-component-removed-partial-region').expect = { removed: ['btn-secondary-01'] }; }),
  'remove an occurrence from the baseline': (d) => edit(d, 'baseline.export.json', (b) => { b.sync.occurrences.pop(); }),
  'duplicate an identity in the baseline': (d) => edit(d, 'baseline.export.json', (b) => { b.sync.occurrences[1].id = b.sync.occurrences[0].id; }),
  'remove a required mapping': (d) => edit(d, 'scenario.json', (s) => { delete s.mapping['btn-secondary-01']; }),
  'change a protected sibling': (d) => edit(d, 'scenario.json', (s) => { s.wordpress.children[0].text = 'Edited by a mutation'; }),
  'change the protected declaration': (d) => edit(d, 'scenario.json', (s) => { s.protected[2].lock = null; }),
  'turn an expected conflict into a non-conflict': (d) => edit(d, 'cases.json', (j) => { const c = caseOf(j, 'editorial-divergent-same-field'); c.expect = { changed: [{ id: 'btn-secondary-01', paths: ['label'] }] }; }),
  'turn an expected conflict into a non-conflict (run form)': (d) => edit(d, 'scenario.json', (s) => { s.runs[4].expect = {}; }),
  'turn an unchanged result into a proposed modification': (d) => edit(d, 'scenario.json', (s) => { s.runs[0].expect = { changed: [{ id: 'btn-primary-01', paths: ['label'] }] }; }),
  'drop a declared refusal': (d) => edit(d, 'cases.json', (j) => { caseOf(j, 'identity-duplicate-occurrence-id').expect = {}; }),
  'give a WordPress block an invalid destination id': (d) => edit(d, 'scenario.json', (s) => { s.wordpress.children[1].children[0].metadata.taipbId = 'zz'; s.mapping['btn-primary-01'] = 'zz'; }),
  'give two WordPress blocks one destination id': (d) => edit(d, 'scenario.json', (s) => { s.wordpress.children[1].children[2].metadata.taipbId = s.wordpress.children[1].children[0].metadata.taipbId; }),
  'point a mapping at a block that does not exist': (d) => edit(d, 'scenario.json', (s) => { s.mapping['btn-secondary-01'] = '33333333333333333333333333333333'; }),
  'add an unknown expectation key': (d) => edit(d, 'cases.json', (j) => { caseOf(j, 'comparison-label-changed').expect.removals = 'none'; }),
  'duplicate a case id': (d) => edit(d, 'cases.json', (j) => { j.cases.push({ ...j.cases[0] }); }),
  'make the two baseline instances differ in content': (d) => edit(d, 'baseline.export.json', (b) => { b.sync.occurrences[1].fields[0].value = 'Other'; }),
  'oracle: ignore field removal': (d) => { const p = path.join(d, 'oracle.mjs'); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace("[...new Set([...was.fields.map((f) => f.path), ...o.fields.map((f) => f.path)])]", "[...new Set(o.fields.map((f) => f.path))]")); },
  'oracle: treat divergent edits as safe to overwrite': (d) => { const p = path.join(d, 'oracle.mjs'); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace("if (lv === bv) changed.push(path);", "if (lv === bv || lv !== nv) changed.push(path);")); },
  'oracle: let a convergent edit count as a conflict': (d) => { const p = path.join(d, 'oracle.mjs'); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace("else if (lv === nv) out.converged.push({ id: o.id, path });", "")); },
  'oracle: infer removal inside partial coverage': (d) => { const p = path.join(d, 'oracle.mjs'); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace("if (r.coverage !== 'complete') return false;", "")); },
};

export function runMutations() {
  const results = [];
  const fresh = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-mut-')); for (const f of FILES) fs.copyFileSync(path.join(here, f), path.join(d, f)); return d; };
  const run = (d) => spawnSync(process.execPath, [path.join(d, 'check.mjs'), '--dir', d], { encoding: 'utf8', env: { ...process.env, CHECK_QUIET: '1' } });
  const control = fresh(); const c = run(control); fs.rmSync(control, { recursive: true, force: true });
  if (c.status !== 0 || !/\d+ checks passed, 0 failed/.test(c.stdout)) return { control: false, results, detail: c.stderr };
  for (const [name, mutate] of Object.entries(MUTATIONS)) {
    const d = fresh();
    try { mutate(d); const r = run(d); results.push({ name, caught: r.status !== 0 && /^FAIL /m.test(r.stderr), status: r.status }); }
    finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
  return { control: true, results };
}

if (fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const { control, results, detail } = runMutations();
  if (!control) { console.error('FAIL control run on the unmodified fixture did not pass\n' + detail); process.exit(2); }
  for (const r of results) console.log(r.caught ? 'caught' : 'MISSED', '-', r.name);
  const missed = results.filter((r) => !r.caught);
  console.log(`${results.length - missed.length}/${results.length} mutations caught`);
  process.exit(missed.length ? 1 : 0);
}
