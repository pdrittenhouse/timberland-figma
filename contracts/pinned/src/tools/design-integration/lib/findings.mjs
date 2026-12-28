// Findings: every validator reports through this module so a code, its severity and its blocking flags come from one catalogue
// (src/DesignIntegration/Contracts/findings.json) shared with PHP. Mirrored by Validation/Findings.php.
import { canonicalize } from './canonical.mjs';

let CATALOGUE = null;
export function setCatalogue(c) { CATALOGUE = c; }
export const catalogue = () => { if (!CATALOGUE) throw new Error('findings catalogue not loaded'); return CATALOGUE; };

const clip = s => { const a = [...s]; return a.length > 64 ? a.slice(0, 61).join('') + '...' : s; };
// Expected and actual are summaries, never document content: scalars are shown (clipped); objects and arrays by shape only.
export function summarise(v) {
  if (v === undefined) return undefined;
  if (v === null) return 'null';
  if (Array.isArray(v)) return `array(${v.length})`;
  if (typeof v === 'object') return `object(${Object.keys(v).length})`;
  return clip(canonicalize(v));
}

export function make(code, o = {}) {
  const def = catalogue().findings[code];
  if (!def) throw new Error(`unknown finding code ${code}`);
  const f = { code, severity: def.severity, contractVersion: o.contractVersion ?? null, artifact: o.artifact ?? null, path: o.path ?? '' };
  if (o.occurrence !== undefined) f.occurrence = o.occurrence;
  if (o.expected !== undefined) f.expected = summarise(o.expected);
  if (o.actual !== undefined) f.actual = summarise(o.actual);
  f.remediation = def.remediation;
  f.blocks = { export: !!def.blocksExport, import: !!def.blocksImport, sync: !!def.blocksSync };
  return f;
}

const sev = { error: 0, warning: 1, info: 2 };
export function sortFindings(list) {
  return list.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)
    || (String(a.occurrence ?? '') < String(b.occurrence ?? '') ? -1 : String(a.occurrence ?? '') > String(b.occurrence ?? '') ? 1 : 0)
    || (sev[a.severity] - sev[b.severity]));
}

export const accepted = list => !list.some(f => f.severity === 'error');
export function report(kind, version, artifact, list, subjectDigest = null) {
  const findings = sortFindings(list);
  const counts = { error: 0, warning: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  return { contract: { kind: 'validation-report', version: '1.0.0' }, subject: { kind, version, artifact, digest: subjectDigest }, accepted: accepted(findings), summary: counts, findings };
}
