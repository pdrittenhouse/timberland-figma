#!/usr/bin/env node
// Audit-level reference check for the button-pair fixture. See oracle.mjs for what this is NOT (it is not the production resolver).
// Usage: node check.mjs [--dir <fixture dir>]   Exit 0 only when every declared expectation holds exactly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { identityRefusals, runCase, normaliseExpectation, canon, digest, locate, clone } from './oracle.mjs';

const argDir = process.argv.indexOf('--dir');
export const DIR = argDir > 0 ? path.resolve(process.argv[argDir + 1]) : path.dirname(fileURLToPath(import.meta.url));
const read = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8'));

function* blocks(list, anc = []) { for (const b of list || []) { yield [b, anc]; yield* blocks(b.children, [...anc, b]); } }
const DEST = /^[a-f0-9]{32}$/;

export function runAll() {
  const failures = []; let passed = 0;
  const fail = (m) => failures.push(m);
  const ok = (m) => { passed += 1; if (!process.env.CHECK_QUIET) console.log('ok  ', m); };
  const base = read('baseline.export.json'), scenario = read('scenario.json'), cases = read('cases.json').cases;
  const exportReader = (n) => read(n);

  // ---- the fixture itself must be valid ----
  const baseIdentity = identityRefusals(base);
  baseIdentity.length ? fail(`baseline identity invalid: ${JSON.stringify(baseIdentity)}`) : ok('baseline identities are unique and present');
  const occs = base.sync.occurrences;
  if (occs.length < 2 || digest({ f: occs[0].fields, c: occs[0].component }) !== digest({ f: occs[1].fields, c: occs[1].component })) fail('baseline must hold two identical-content instances');
  else if (occs[0].id === occs[1].id) fail('identical-content instances must have distinct IDs'); else ok('two identical-content instances have distinct IDs');
  if (!scenario.wordpress?.children?.length) fail('WordPress tree is empty');
  const all = [...blocks(scenario.wordpress?.children)];
  const ids = all.map(([b]) => b.metadata?.taipbId).filter(Boolean);
  if (new Set(ids).size !== ids.length) fail('duplicate WordPress destination IDs in the fixture tree');
  if (ids.some((i) => !DEST.test(i))) fail('invalid WordPress destination ID in the fixture tree');
  for (const o of occs) {
    const t = scenario.mapping?.[o.id];
    if (!t) fail(`occurrence ${o.id} has no mapping`);
    else if (locate(scenario.wordpress, t).length !== 1) fail(`occurrence ${o.id} maps to ${locate(scenario.wordpress, t).length} WordPress blocks, expected exactly 1`);
  }
  for (const id of Object.keys(scenario.mapping || {})) if (!occs.some((o) => o.id === id)) fail(`mapping names unknown occurrence ${id}`);
  for (const p of scenario.protected || []) {
    const hit = all.find(([b]) => b.key === p.key)?.[0];
    if (!hit) fail(`protected block ${p.key} is missing`);
    else if (hit.text !== p.text || JSON.stringify(hit.lock ?? null) !== JSON.stringify(p.lock ?? null)) fail(`protected block ${p.key} differs from its declaration`);
  }
  if (!(scenario.protected || []).length) fail('no protected siblings declared');

  // ---- every run and case ----
  const everything = [...scenario.runs.map((r, i) => ({ ...r, id: `run-${i + 1}:${r.export}` })), ...cases];
  const seen = new Set();
  for (const c of everything) {
    if (seen.has(c.id)) { fail(`duplicate case id ${c.id}`); continue; }
    seen.add(c.id);
    let r, want;
    try { r = runCase(base, scenario, c, exportReader); want = normaliseExpectation(c.expect); } catch (e) { fail(`${c.id}: ${e.message}`); continue; }
    let bad = false;
    if (JSON.stringify(canon(r.got)) !== JSON.stringify(canon(want))) { fail(`${c.id}: expected ${JSON.stringify(want)} got ${JSON.stringify(r.got)}`); bad = true; }
    // invariants that hold for EVERY case, whatever the expectation says
    const changedFields = r.got.changed.flatMap((x) => x.paths.filter((p) => !p.startsWith('dependencies.')).map((p) => `${x.id}\0${p}`)).sort();
    const appliedFields = r.applied.map((x) => `${x.id}\0${x.path}`).sort();
    if (JSON.stringify(changedFields) !== JSON.stringify(appliedFields)) { fail(`${c.id}: applied writes differ from the reported changes`); bad = true; }
    const before = [...blocks(r.before.children)].map(([b]) => b), after = [...blocks(r.tree.children)].map(([b]) => b);
    const frozen = (b) => !b.metadata?.taipbId; // local, protected and structural blocks are never written
    const shallow = (b) => { const { children, ...rest } = b; return { ...rest, childCount: (children || []).length }; };
    const was = before.filter(frozen).map((b) => digest(shallow(b))), now = after.filter(frozen).map((b) => digest(shallow(b)));
    if (JSON.stringify(was) !== JSON.stringify(now)) { fail(`${c.id}: a local or protected block changed`); bad = true; }
    for (const p of scenario.protected) {
      const hit = after.find((b) => b.key === p.key);
      if (!hit || hit.text !== p.text) { fail(`${c.id}: protected block ${p.key} no longer matches its declaration`); bad = true; }
    }
    if (!r.got.changed.length && digest(r.before) !== digest(r.tree)) { fail(`${c.id}: nothing was proposed yet the WordPress tree changed`); bad = true; }
    if (r.got.refused.length || r.got.conflicts.length || r.got.skipped.length) {
      const touched = new Set([...r.got.refused.map((x) => x.id), ...r.got.conflicts.map((x) => x.id), ...r.got.skipped.map((x) => x.id)]);
      for (const x of r.got.changed) if (touched.has(x.id) && r.got.conflicts.concat(r.got.skipped).some((y) => y.id === x.id && x.paths.includes(y.path))) { fail(`${c.id}: a conflicted or skipped field was also written`); bad = true; }
    }
    if (!bad) ok(`${c.id}${c.note ? ' - ' + c.note : ''}`);
  }
  return { failures, passed };
}

if (fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const { failures, passed } = runAll();
  for (const f of failures) console.error('FAIL', f);
  console.log(`${passed} checks passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
}
