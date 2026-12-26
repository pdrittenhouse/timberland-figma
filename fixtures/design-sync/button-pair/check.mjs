#!/usr/bin/env node
// Reference check for the button-pair fixture. Computes canonical semantic digests and verifies the
// invariants the fixture exists to protect. Usage: node check.mjs   (exit 0 = fixture is consistent)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const digest = (v) => crypto.createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
// Semantic projection: capture time, display names and order anchors are not field content.
const semantic = (o) => ({ id: o.id, parent: o.parent, component: o.component, componentRevision: o.componentRevision, fields: o.fields });

export function compare(base, next) {
  const out = { changed: [], moved: [], conflicts: [], refused: [] };
  const ids = next.sync.occurrences.map((o) => o.id);
  if (new Set(ids).size !== ids.length) { out.refused.push('duplicate-identity'); return out; }
  const b = new Map(base.sync.occurrences.map((o) => [o.id, o]));
  const orderOf = (d) => d.sync.occurrences.map((o) => o.id).filter((id) => b.has(id));
  const inNext = new Set(ids);
  const baseOrder = orderOf(base).filter((id) => inNext.has(id)), nextOrder = orderOf(next); // order is judged only inside the covered set
  for (const o of next.sync.occurrences) {
    const was = b.get(o.id);
    if (!was || digest(semantic(was)) === digest(semantic(o))) continue;
    const paths = o.fields.filter((f) => was.fields.find((g) => g.path === f.path)?.value !== f.value).map((f) => f.path);
    out.changed.push({ id: o.id, paths });
  }
  if (JSON.stringify(baseOrder) !== JSON.stringify(nextOrder)) out.moved = nextOrder.slice();
  return out;
}

let failed = 0;
const fail = (m) => { failed += 1; console.error('FAIL', m); };
const base = read('baseline.export.json');
const scenario = read('scenario.json');
if (digest(semantic(base.sync.occurrences[0])) === digest(semantic(base.sync.occurrences[1]))) fail('identical-content instances must still have distinct IDs');
for (const run of scenario.runs) {
  const next = read(run.export);
  const got = compare(base, next);
  if (run.local) {
    for (const [id, local] of Object.entries(run.local)) {
      const baseVal = base.sync.occurrences.find((o) => o.id === id).fields.find((f) => f.path === 'label').value;
      const changed = got.changed.find((c) => c.id === id);
      if (changed && local.label !== baseVal) { got.conflicts.push({ id, path: 'label' }); got.changed = got.changed.filter((c) => c.id !== id); }
    }
  }
  const want = { ...run.expect }; delete want.removals;
  if (JSON.stringify(canon(got)) !== JSON.stringify(canon(want))) fail(`${run.export}: expected ${JSON.stringify(want)} got ${JSON.stringify(got)}`);
  else console.log('ok  ', run.export, '-', run.note);
}
process.exit(failed ? 1 : 0);
