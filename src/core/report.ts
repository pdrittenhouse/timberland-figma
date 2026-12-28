// The local validation report: what the user can copy or download. Contains findings, identities and counts; never file contents, never a
// workstation path, never a secret. Deterministic: the same session gives byte-identical text (no clock).
import type { Plan, SessionResult } from './types';

export const REPORT_FORMAT = 'timberland-plugin-validation-report/1';
const PATH = /(?:\/Users\/|\/home\/|\/private\/|\/var\/folders\/|[A-Za-z]:\\Users\\|[A-Za-z]:\\)[^\s"'<>)]*/g;
export const scrub = (s: string) => s.replace(PATH, '<path>');
const clean = (v: unknown): unknown => (typeof v === 'string' ? scrub(v) : Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v);

// Revision 2 (DS-04b.1 R03) is ADDITIVE to format /1: every /1 member keeps its meaning (`findings`, `totals`, `packages`, `identity`, `compatibility` still
// describe the LOADED packages only). New members: `schemaRevision`, `findings[].selection`, `comparison`, `totalsAllSelections`. Consumers of /1 are unaffected.
export const REPORT_SCHEMA_REVISION = 2;
const slotSummary = (s: SessionResult) => ({ tokens: { present: s.tokens.present, accepted: s.tokens.accepted, errors: s.tokens.errors, warnings: s.tokens.warnings, members: s.tokens.memberNames }, components: { present: s.components.present, accepted: s.components.accepted, errors: s.components.errors, warnings: s.components.warnings, members: s.components.memberNames } });
const findingRows = (s: SessionResult, selection: 'loaded' | 'newer') => s.findings.map(f => ({ selection, code: f.code, severity: f.severity, slot: f.slot, subject: f.subject, path: f.path, title: f.title, action: f.action }));

/** `newer` is the comparison selection, when one has been chosen. It is reported separately and never merged into the loaded packages' totals. */
export function buildReport(s: SessionResult, plan?: Plan | null, newer?: SessionResult | null) {
  const comparison = newer ? {
    status: plan?.state === 'blocked' ? 'blocked' : plan?.basis === 'comparison-of-two-exports' ? 'compared' : 'selected',
    blockedBy: plan?.state === 'blocked' && plan.blocked ? plan.blocked.sides.map(x => ({ selection: x.side === 'newer' ? 'newer' : 'loaded', slots: x.slots, errors: x.errors })) : [],
    compatibility: newer.compatibility, compatibilityNote: newer.compatibilityNote, identity: newer.identity, packages: slotSummary(newer),
    totals: { errors: newer.errors, warnings: newer.warnings }, findings: findingRows(newer, 'newer'),
  } : null;
  return clean({
    format: REPORT_FORMAT, schemaRevision: REPORT_SCHEMA_REVISION, readOnly: true, note: 'Local validation report. The plugin makes no network requests and cannot modify a Figma document.',
    compatibility: s.compatibility, compatibilityNote: s.compatibilityNote,
    identity: s.identity,
    packages: slotSummary(s),
    inventory: {
      tokens: s.tokenInventory && { total: s.tokenInventory.total, colorSlots: s.tokenInventory.colorSlots, distinctColorSlotValues: s.tokenInventory.distinctColorSlotValues, aliases: s.tokenInventory.aliases, derived: s.tokenInventory.derived, unsupported: s.tokenInventory.unsupported, unresolved: s.tokenInventory.unresolved },
      components: s.componentInventory && { total: s.componentInventory.total, counts: s.componentInventory.counts, evidenceNote: s.componentInventory.evidenceNote },
    },
    totals: { errors: s.errors, warnings: s.warnings },
    totalsAllSelections: { errors: s.errors + (newer?.errors ?? 0), warnings: s.warnings + (newer?.warnings ?? 0) },
    findings: findingRows(s, 'loaded'),
    comparison,
    plan: plan ? { basis: plan.basis, state: plan.state, blocked: plan.blocked, scope: plan.scope, notes: plan.notes, simulated: plan.simulated, banner: plan.banner, counts: plan.counts, planDigest: plan.planDigest, executable: plan.executable } : null,
  });
}
export const reportText = (s: SessionResult, plan?: Plan | null, newer?: SessionResult | null) => JSON.stringify(buildReport(s, plan, newer), null, 2) + '\n';
