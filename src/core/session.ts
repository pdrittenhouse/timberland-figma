// Evaluates what the user selected. Pure and deterministic: the same selected bytes always give the same result, and nothing here writes,
// fetches or evaluates imported content. Imported files are DATA: they are decoded as bytes and parsed by the framework's strict reader only.
import { contracts, inspectTokenPackage, inspectComponentPackage, detectKind, digestOf, TOKEN_PACKAGE, COMPONENT_PACKAGE } from './framework';
import { explain } from './explain';
import { tokenInventory } from './token-view';
import { componentInventory } from './component-view';
import type { Compatibility, FileEntry, Finding, SessionResult, Slot, SlotState } from './types';

export const MAX_FILES = 12;
export interface Selection { tokens: FileEntry[]; components: FileEntry[] }
export const emptySelection = (): Selection => ({ tokens: [], components: [] });

const shortDigest = (d: string | null | undefined) => (d ? d.slice(0, 19) + '…' : null);
export { shortDigest };

function toFinding(slot: Finding['slot'], f: any): Finding {
  const e = explain(f.code, f.remediation);
  return { code: f.code, severity: f.severity, source: f.source ?? 'framework', subject: String(f.subject ?? f.artifact ?? ''), path: String(f.path ?? ''), slot, title: e.title, explanation: e.explanation, action: e.action,
    ...(f.expected !== undefined ? { expected: f.expected } : {}), ...(f.actual !== undefined ? { actual: f.actual } : {}), ...(f.detail !== undefined ? { detail: f.detail } : {}) };
}
const own = (slot: Slot | 'session', code: string, severity: 'error' | 'warning', subject: string): Finding => toFinding(slot, { code, severity, source: 'selection', subject, path: '' });

function inspectSlot(slot: Slot, entries: FileEntry[], tokensForComponents: any): { state: SlotState; raw: any } {
  const names = entries.map(e => e.name).sort();
  const base: SlotState = { slot, present: entries.length > 0, memberNames: names, detected: null, accepted: false, errors: 0, warnings: 0, findings: [], digests: {} };
  if (!entries.length) return { state: base, raw: null };
  if (entries.length > MAX_FILES) { base.findings.push(own(slot, 'selection.too-many-files', 'error', '(selection)')); return fin(base, null); }
  const detected = detectKind(entries); base.detected = detected;
  if (!entries.some(e => e.name === 'manifest.json')) { base.findings.push(own(slot, 'selection.no-manifest', 'error', 'manifest.json')); }
  else if (detected !== slot) { base.findings.push(own(slot, 'selection.wrong-package-kind', 'error', detected === 'unknown' ? 'manifest.json (unrecognised exporter)' : `manifest.json (${detected} package)`)); return fin(base, null); }
  const spec = slot === 'tokens' ? TOKEN_PACKAGE : COMPONENT_PACKAGE; void spec;
  const r = slot === 'tokens' ? inspectTokenPackage({ entries, contracts: contracts() }) : inspectComponentPackage({ entries, contracts: contracts(), tokens: tokensForComponents });
  base.findings.push(...r.findings.map((f: any) => toFinding(slot, f)));
  base.accepted = r.accepted && !base.findings.some(f => f.severity === 'error');
  base.digests = slot === 'tokens' ? { document: r.digests.document, content: r.digests.content, ...Object.fromEntries(Object.entries<string>(r.digests.files).map(([k, v]) => ['file:' + k, v])) }
    : { components: r.digests.componentsDigest, ...Object.fromEntries(Object.entries<string>(r.digests.files).map(([k, v]) => ['file:' + k, v])) };
  return fin(base, r);
}
function fin(s: SlotState, raw: any) { s.errors = s.findings.filter(f => f.severity === 'error').length; s.warnings = s.findings.filter(f => f.severity === 'warning').length; return { state: s, raw }; }

export function evaluateSession(sel: Selection): SessionResult {
  const t = inspectSlot('tokens', sel.tokens, undefined);
  const tokensDoc = t.state.accepted && t.raw ? t.raw.documents.tokens : undefined;
  const c = inspectSlot('components', sel.components, tokensDoc);
  const extra: Finding[] = [];
  if (c.state.present && !t.state.present) extra.push(own('session', 'session.token-evidence-absent', 'warning', 'tokens'));
  if (c.state.present && t.state.present && !t.state.accepted) extra.push(own('session', 'session.token-package-rejected', 'warning', 'tokens'));
  if (extra.length) { /* session-level notices attach to the component slot so they sort with it */ c.state.findings.push(...extra); c.state.warnings += extra.length; }

  const tokenInv = t.state.accepted && t.raw ? tokenInventory(t.raw.documents.tokens) : null;
  const compInv = c.state.accepted && c.raw ? componentInventory(c.raw.documents, tokenInv ? new Set(tokenInv.rows.map(r => r.id)) : null) : null;

  let compatibility: Compatibility; let note: string;
  const tm = t.raw?.documents?.manifest, cm = c.raw?.documents?.['manifest.json'];
  if (!t.state.present && !c.state.present) { compatibility = 'empty'; note = 'No package selected.'; }
  else if ((t.state.present && !t.state.accepted) || (c.state.present && !c.state.accepted)) { compatibility = 'rejected'; note = 'At least one selected package was rejected. Nothing below is trusted until its findings are resolved.'; }
  else if (!c.state.present) { compatibility = 'tokens-only'; note = 'Token package accepted. No component package selected.'; }
  else if (!t.state.present) { compatibility = 'unverified-tokens'; note = 'Component package accepted on its own, but no token package was supplied: token dependencies are NOT verified, so full compatibility is not reported.'; }
  else if (cm?.tokensDocumentDigest && t.state.digests.document === cm.tokensDocumentDigest) { compatibility = 'full'; note = 'Both packages accepted, and the component package was built from exactly this token document.'; }
  else { compatibility = 'dependencies-verified-document-differs'; note = 'Both packages accepted and every referenced token verifies, but the token document is not the exact one the component package was built from.'; }

  const findings = [...t.state.findings, ...c.state.findings];
  const order = { error: 0, warning: 1, info: 2 } as const;
  findings.sort((a, b) => order[a.severity] - order[b.severity] || (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0) || (a.path < b.path ? -1 : 1));
  const tdig = t.state.digests, revs = cm && cm.revisions && typeof cm.revisions === 'object' ? Object.keys(cm.revisions).sort().map(id => ({ id, revision: String(cm.revisions[id]) })) : [];
  return {
    tokens: t.state, components: c.state, compatibility, compatibilityNote: note, tokenInventory: tokenInv, componentInventory: compInv,
    findings, errors: findings.filter(f => f.severity === 'error').length, warnings: findings.filter(f => f.severity === 'warning').length,
    identity: {
      tokenPackageDigest: t.state.present && t.raw ? digestOf({ files: Object.fromEntries(Object.entries(tdig).filter(([k]) => k.startsWith('file:')).sort()) }) : null,
      tokenDocumentDigest: tdig.document ?? null, tokenContentDigest: tdig.content ?? null,
      componentPackageDigest: c.state.present && c.raw ? digestOf({ files: Object.fromEntries(Object.entries(c.state.digests).filter(([k]) => k.startsWith('file:')).sort()) }) : null,
      componentsDigest: c.state.digests.components ?? null, exportRevisions: revs, release: typeof cm?.release === 'string' ? cm.release : null, exporter: cm?.exporter?.name ?? tm?.exporter?.name ?? null,
    },
    readOnly: true,
  };
}
