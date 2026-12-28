// Six distinct status concepts for the Overview. They are kept apart on purpose: "evidence is stale" is not "the token data is invalid", and
// "ready in the registry" is not "exists in Figma". Pure; derived only from an inspected session.
import type { SessionResult } from './types';

export type StatusKind = 'good' | 'warn' | 'bad' | 'info' | 'muted';
export interface StatusRow { id: 'integrity' | 'compatibility' | 'evidence' | 'readiness' | 'figma' | 'write'; label: string; kind: StatusKind; value: string; detail: string }

export function statusRows(r: SessionResult): StatusRow[] {
  const rows: StatusRow[] = [];
  const t = r.tokens, c = r.components, inv = r.componentInventory, tinv = r.tokenInventory;
  // 1. package integrity (are the bytes a well-formed, untampered package that satisfies the contracts)
  const part = (n: string, s: typeof t) => !s.present ? `${n}: not loaded` : s.accepted ? `${n}: accepted` : `${n}: REJECTED (${s.errors} error${s.errors === 1 ? '' : 's'})`;
  const anyRejected = (t.present && !t.accepted) || (c.present && !c.accepted);
  rows.push({ id: 'integrity', label: 'Package integrity', kind: !t.present && !c.present ? 'muted' : anyRejected ? 'bad' : 'good', value: `${part('Tokens', t)} · ${part('Components', c)}`,
    detail: anyRejected ? 'A rejected package is not trusted: nothing from it is listed, counted or planned. See Diagnostics.' : (tinv && tinv.unsupported > 0 ? `${tinv.unsupported} token expression(s) are unsupported and are preserved verbatim; that is a property of the design data, not an integrity problem.` : 'Files match their manifests and satisfy the contracts.') });
  // 2. token and component compatibility
  rows.push({ id: 'compatibility', label: 'Token and component compatibility', kind: r.compatibility === 'full' ? 'good' : r.compatibility === 'rejected' ? 'bad' : r.compatibility === 'empty' ? 'muted' : r.compatibility === 'tokens-only' ? 'info' : 'warn',
    value: r.compatibility === 'full' ? 'Compatible: the registry was built from exactly this token document' : r.compatibility === 'empty' ? 'Nothing loaded' : r.compatibility === 'rejected' ? 'Not established (a package was rejected)' : r.compatibility === 'tokens-only' ? 'Only tokens loaded; nothing to compare' : r.compatibility === 'unverified-tokens' ? 'Components loaded without a token package; dependencies unverified' : 'Dependencies verify, but the token document differs from the one used at export',
    detail: r.compatibilityNote });
  // 3. runtime evidence freshness
  if (!inv) rows.push({ id: 'evidence', label: 'Runtime evidence freshness', kind: 'muted', value: 'Not assessed', detail: c.present && !c.accepted ? 'The component package was rejected.' : 'No accepted component registry is loaded.' });
  else {
    const stale = inv.rows.filter(x => x.state === 'blocked' && x.runtimeEvidence.state === 'rejected'); // only reviewed mappings that are withheld
    const names = stale.map(x => x.name).slice(0, 6);
    if (stale.length > 0) rows.push({ id: 'evidence', label: 'Runtime evidence freshness', kind: 'warn', value: `${stale.length} reviewed mapping${stale.length === 1 ? '' : 's'} need refreshed runtime verification`,
      detail: `Recorded runtime evidence does not match the source revisions this package declares (${names.join(', ')}${stale.length > names.length ? ', …' : ''}). The mappings stay withheld until evidence is captured against those revisions. This says nothing about the token data, which is valid.` });
    else if (inv.counts.ready > 0) rows.push({ id: 'evidence', label: 'Runtime evidence freshness', kind: 'info', value: `${inv.counts.ready} ready entr${inv.counts.ready === 1 ? 'y is' : 'ies are'} supported by recorded framework runtime evidence`,
      detail: 'That evidence was captured by the framework earlier ("historical"). The package binds it to the revisions it declares; revisions are declarations, not authentication. A newer framework revision needs fresh evidence.' });
    else rows.push({ id: 'evidence', label: 'Runtime evidence freshness', kind: 'muted', value: 'No runtime evidence is recorded for any component', detail: 'No component reached ready, so no evidence is needed or used.' });
  }
  // 4. component readiness
  rows.push(!inv ? { id: 'readiness', label: 'Component readiness', kind: 'muted', value: 'Not assessed', detail: 'Load an accepted component registry.' }
    : { id: 'readiness', label: 'Component readiness', kind: inv.counts.ready > 0 ? 'good' : 'warn', value: `${inv.counts.ready} ready · ${inv.counts.blocked} blocked · ${inv.counts['needs-mapping']} need mapping · ${inv.counts['design-only']} design-only (of ${inv.total})`,
      detail: 'Ready is the registry\'s statement that a reviewed mapping exists and its evidence is accepted. It does not mean a component exists in Figma.' });
  // 5. Figma availability
  rows.push({ id: 'figma', label: 'Figma availability', kind: 'muted', value: 'Nothing from this project exists in Figma yet', detail: 'This version never reads or measures a Figma document, so no component or variable is reported as present. Change previews are labelled simulations.' });
  // 6. document-write availability
  rows.push({ id: 'write', label: 'Document-write availability', kind: 'muted', value: 'Unavailable: read-only and offline', detail: 'No operation here creates, changes or deletes anything in a Figma document, and the plugin makes no network request.' });
  return rows;
}
