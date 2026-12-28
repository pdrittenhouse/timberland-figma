// Read-only inventory of an ACCEPTED component package. States are restated from the package; nothing here decides readiness.
import type { ComponentInventory, ComponentRow, ComponentState, PropertySource } from './types';

const isObj = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const bump = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };
const sort = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

export function componentInventory(docs: Record<string, any>, tokenIds: Set<string> | null): ComponentInventory {
  const comps: any[] = Array.isArray(docs['components.json']?.components) ? docs['components.json'].components : [];
  const diag: Record<string, any> = isObj(docs['diagnostics.json']?.components) ? docs['diagnostics.json'].components : {};
  const mappings: any[] = Array.isArray(docs['mappings.json']?.mappings) ? docs['mappings.json'].mappings : [];
  const sources: Record<string, any> = isObj(docs['schema-sources.json']) ? docs['schema-sources.json'] : {};
  const mapped = new Set(mappings.map(m => m.component));
  const mappingOf = new Map<string, any>(mappings.map(m => [m.component, m]));
  const nameOfBlock = new Map<string, string>(comps.map(c => [String(c.target?.name ?? ''), String(c.name ?? '')]));
  /** property id -> where the reviewed recipe sends it, including through child slots (bounded depth) */
  const sourcesOf = (m: any): Map<string, PropertySource[]> => {
    const out = new Map<string, PropertySource[]>();
    const add = (pid: unknown, src: PropertySource) => { if (typeof pid === 'string') out.set(pid, [...(out.get(pid) ?? []), src]); };
    const walk = (node: any, via: { slot: string; block: string } | null, depth: number) => {
      if (!isObj(node) || depth > 4) return;
      for (const f of Array.isArray(node.fields) ? node.fields : []) {
        const pid = f?.from?.property; const field = f?.to?.field; if (typeof field !== 'string') continue;
        const transform = typeof f?.transform?.name === 'string' ? f.transform.name : null;
        add(pid, via ? { kind: 'child', slot: via.slot, childBlock: via.block, childName: nameOfBlock.get(via.block) ?? null, field, transform } : { kind: 'field', field, subkey: typeof f.to.subkey === 'string' ? f.to.subkey : null, transform });
      }
      for (const ch of Array.isArray(node.children) ? node.children : []) walk(ch, { slot: String(ch?.slot ?? ''), block: String(ch?.block ?? '') }, depth + 1);
    };
    walk(m?.recipe, null, 0);
    return out;
  };
  const counts: Record<ComponentState, number> = { ready: 0, 'design-only': 0, blocked: 0, 'needs-mapping': 0 };
  const byOwner: Record<string, number> = {}, byTier: Record<string, number> = {};
  const rows: ComponentRow[] = comps.map(c => {
    const d = isObj(diag[c.id]) ? diag[c.id] : {};
    const blockers = strs(d.readinessBlockers);
    const state: ComponentState = c.readiness === 'ready' ? 'ready' : c.readiness === 'design-only' ? 'design-only' : blockers.length ? 'blocked' : 'needs-mapping';
    const regState = String(c.registration?.state ?? 'unknown');
    const props: any[] = Array.isArray(c.properties) ? c.properties : [];
    const deps: any[] = Array.isArray(d.tokenDependencies) ? d.tokenDependencies : Array.isArray(c.tokenDependencies) ? strs(c.tokenDependencies).map(token => ({ token })) : [];
    const srcs = c.readiness === 'ready' && mappingOf.has(c.id) ? sourcesOf(mappingOf.get(c.id)) : new Map<string, PropertySource[]>();
    const row: ComponentRow = {
      id: c.id, slug: String(d.slug ?? String(c.id).split('/').pop()), name: String(c.name ?? ''), targetBlock: String(c.target?.name ?? d.blockName ?? ''), owner: String(c.owner ?? ''), effectiveTier: String(c.effectiveTier ?? ''), classification: String(c.classification ?? ''),
      readiness: String(c.readiness), state, registration: regState, registrationEvidence: c.registration?.evidence ?? null, schemaDigest: String(c.schemaDigest ?? ''), mappingRevision: typeof c.mappingRevision === 'number' ? c.mappingRevision : null,
      flags: { registered: regState === 'runtime-verified', schemaAvailable: typeof c.schemaRef === 'string' && Object.prototype.hasOwnProperty.call(sources, c.schemaRef), mappingReviewed: mapped.has(c.id), runtimeVerified: regState === 'runtime-verified', designOnly: state === 'design-only', ready: state === 'ready', needsMapping: state === 'needs-mapping', blocked: state === 'blocked' },
      tokenDependencies: deps.map(x => ({ token: String(x.token), type: x.type ?? null, role: x.role ?? null, scope: x.scope ?? null, status: tokenIds ? (tokenIds.has(String(x.token)) ? 'present' : 'missing') : 'not-checked' })),
      requiredChildren: strs(d.requiredChildren), optionalChildren: strs(d.optionalChildren), blockers,
      unsupportedCapabilities: [...strs(d.unsupportedCapabilities), ...props.filter(p => p.unsupported).map(p => String(p.id))].filter((v, i, a) => a.indexOf(v) === i).sort(),
      previewOnlyProperties: props.filter(p => p.previewOnly).map(p => String(p.id)),
      properties: props.map(p => ({ id: String(p.id), type: String(p.type), required: !!p.required, field: p.field ?? null, values: Array.isArray(p.values) ? strs(p.values) : null, default: p.default, unsupported: !!p.unsupported, previewOnly: !!p.previewOnly, sources: srcs.get(String(p.id)) ?? [] })),
      slots: (Array.isArray(c.slots) ? c.slots : []).map((s: any) => ({ id: String(s.id), min: s.min ?? null, max: s.max ?? null, allowed: strs(s.allowedChildren) })),
      runtimeEvidence: { state: d.runtimeEvidence?.state ?? (d.runtimeEvidence ? 'accepted' : null), id: d.runtimeEvidence?.id ?? c.registration?.evidence ?? null, why: Array.isArray(d.runtimeEvidence?.rejected) ? d.runtimeEvidence.rejected.flatMap((r: any) => strs(r.why)) : [] },
    };
    counts[state]++; bump(byOwner, row.owner); bump(byTier, row.effectiveTier);
    return row;
  }).sort((a, b) => (a.id < b.id ? -1 : 1));
  const man = docs['manifest.json'] ?? {};
  const revs = isObj(man.revisions) ? Object.keys(man.revisions).sort().map(id => ({ id, revision: String(man.revisions[id]), declaration: man.revisionsAreDeclarations === true })) : [];
  const rejected = rows.filter(r => r.runtimeEvidence.state === 'rejected').length;
  const evidenceNote = rows.length === 0 ? '' : counts.ready > 0
    ? `${counts.ready} component(s) are ready under runtime evidence the exporter accepted for the DECLARED revisions. Revisions are caller declarations, not authentication; this says nothing about a Figma document.`
    : rejected > 0 ? 'Runtime evidence was REJECTED for the declared revisions (it was captured at other source revisions). Historical evidence is never relabelled, so no component is ready.' : 'No component is ready: no accepted runtime evidence is bound to this package.';
  return { rows, total: rows.length, counts, byOwner: sort(byOwner), byTier: sort(byTier), evidenceNote, revisions: revs, manifestCounts: isObj(man.counts) ? man.counts : null };
}
