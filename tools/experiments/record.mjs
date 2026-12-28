#!/usr/bin/env node
// Evidence records for the DS-04b.2 experiments. A gate is NOT-RUN until a record holds measured values; this tool refuses to let a record
// say "passed" or "failed" without them, so a gate cannot be classified from reasoning, documentation or a fixture.
//   node tools/experiments/record.mjs new <gate-id>            print an empty record (status "not-run") to stdout
//   node tools/experiments/record.mjs check <record.json>      exit 0 consistent, 1 inconsistent
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const gates = () => JSON.parse(fs.readFileSync(path.join(here, 'gates.json'), 'utf8'));
export const STATUSES = ['not-run', 'passed', 'failed', 'inconclusive'];
export const METHODS = ['owner-observation', 'plugin-reading', 'rest-reading'];

export function newRecord(id) {
  const g = gates().gates.find(x => x.id === id); if (!g) throw new Error('unknown gate ' + id);
  return { format: 'timberland-experiment-record/1', gate: id, status: 'not-run', measurements: Object.fromEntries(g.measurements.map(m => [m, { value: null, method: null, note: '' }])), environment: { figmaDesktopVersion: null, plan: null, fileNames: g.files.map(f => gates().files[f]) }, observedOn: null };
}
export function checkRecord(rec) {
  const problems = []; const gs = gates().gates;
  if (rec?.format !== 'timberland-experiment-record/1') return ['not an experiment record'];
  const g = gs.find(x => x.id === rec.gate); if (!g) return ['unknown gate ' + rec.gate];
  if (!STATUSES.includes(rec.status)) problems.push('unknown status ' + rec.status);
  const ms = rec.measurements ?? {};
  for (const k of Object.keys(ms)) if (!g.measurements.includes(k)) problems.push('measurement not defined for this gate: ' + k);
  for (const m of g.measurements) if (!(m in ms)) problems.push('measurement missing: ' + m);
  const filled = m => ms[m] && ms[m].value !== null && ms[m].value !== undefined && ms[m].value !== '' && METHODS.includes(ms[m].method);
  const done = g.measurements.filter(filled);
  if (rec.status === 'not-run' && done.length) problems.push('status is not-run but measurements are filled');
  if (['passed', 'failed'].includes(rec.status)) {
    const missing = g.measurements.filter(m => !filled(m));
    if (missing.length) problems.push(`status ${rec.status} requires every measurement to be observed with a method; missing: ${missing.join(', ')}`);
    if (!rec.observedOn || !/^\d{4}-\d{2}-\d{2}$/.test(rec.observedOn)) problems.push('observedOn (YYYY-MM-DD) is required');
    if (!rec.environment?.figmaDesktopVersion) problems.push('environment.figmaDesktopVersion is required');
  }
  if (rec.status === 'inconclusive' && !done.length) problems.push('inconclusive needs at least one observation');
  if (/token|secret|password|api[_-]?key|figd_/i.test(JSON.stringify(rec))) problems.push('a record must not hold credentials or token-like text');
  return problems;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === 'new') console.log(JSON.stringify(newRecord(arg), null, 2));
    else if (cmd === 'check') { const p = checkRecord(JSON.parse(fs.readFileSync(arg, 'utf8'))); console.log(p.length ? 'INCONSISTENT:\n  ' + p.join('\n  ') : 'consistent'); process.exit(p.length ? 1 : 0); }
    else { console.error('usage: record.mjs new <gate-id> | check <record.json>'); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(2); }
}
