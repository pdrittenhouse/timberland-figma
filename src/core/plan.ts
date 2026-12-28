// Offline, deterministic change planning. A plan DESCRIBES; nothing here can apply, execute, delete or write: `Plan.executable` is the literal
// type `false`, and the module imports no host adapter. Three rules hold everywhere:
//   * missing SOURCE data never implies deletion (a destination-only item is reported as retained);
//   * missing DESTINATION data never implies a safe update (without a destination inventory every item is `unverified`);
//   * a plan against a synthetic destination or between two exports is labelled as such and says nothing about a real Figma document.
import { digestOf } from './framework';
import type { ActionClass, ComponentRow, DestinationInventory, Plan, PlanAction, PlanBlock, ScopeState, SessionResult, TokenRow } from './types';

const CLASSES: ActionClass[] = ['would-create', 'would-update', 'unchanged', 'conflict', 'unsupported', 'blocked', 'unverified'];
const G = { variables: 'Measured structured variable interchange (gate G1)', identity: 'Measured instance identity behaviour (gates G2-G4)', republish: 'Measured library republish behaviour (gates G5-G6)', evidence: 'Runtime evidence bound to the published framework revision' };
const tokenDigest = (r: TokenRow) => digestOf({ id: r.id, type: r.type, value: r.value, origin: r.origin });

function finish(basis: Plan['basis'], banner: string, simulated: boolean, actions: PlanAction[], extra: Partial<Pick<Plan, 'state' | 'blocked' | 'scope' | 'notes'>> = {}): Plan {
  actions.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0) || (a.logicalId < b.logicalId ? -1 : a.logicalId > b.logicalId ? 1 : 0) || (a.reasonCode < b.reasonCode ? -1 : a.reasonCode > b.reasonCode ? 1 : 0));
  const counts = Object.fromEntries(CLASSES.map(c => [c, 0])) as Record<ActionClass, number>;
  for (const a of actions) counts[a.action]++;
  return { simulated, basis, state: 'ready', blocked: null, scope: null, notes: [], ...extra, banner, actions, counts, planDigest: digestOf(actions), executable: false };
}
const rejectedSlots = (s: SessionResult): ('tokens' | 'components')[] => (['tokens', 'components'] as const).filter(k => s[k].present && !s[k].accepted);
/** A plan with no actions: the input cannot be a baseline. Never an "empty destination". */
function blockedPlan(block: PlanBlock, banner: string): Plan {
  return finish('blocked', banner, false, [], { state: 'blocked', blocked: block, notes: [] });
}
const act = (a: Omit<PlanAction, 'requiredEvidence' | 'dependsOn'> & { requiredEvidence?: string[]; dependsOn?: string[] }): PlanAction => ({ requiredEvidence: [], dependsOn: [], ...a });

function sourceTokenState(r: TokenRow): { action: ActionClass; reason: string; code: string } | null {
  if (!r.supported) return { action: 'unsupported', reason: 'Unsupported expression: preserved in the export, never converted to a value.', code: 'token.unsupported' };
  if (r.status !== 'resolved') return { action: 'blocked', reason: `Resolution status is ${r.status}.`, code: 'token.unresolved' };
  return null;
}

/** Plan an application of ONE export. Without `destination` nothing about a destination is claimed. */
export function planApplication(session: SessionResult, destination?: DestinationInventory): Plan {
  const actions: PlanAction[] = [];
  const toks = session.tokenInventory?.rows ?? []; const comps = session.componentInventory?.rows ?? [];
  const tokenById = new Map(toks.map(t => [t.id, t]));
  const noDest = !destination;
  const banner = noDest ? 'No destination evidence was supplied. Figma availability has not been measured and this preview does not inspect the current document, so every item is unverified.'
    : `SIMULATED against the synthetic destination inventory "${destination!.label}". It is a test input, not a measurement of any Figma document.`;
  const tokenAction = new Map<string, ActionClass>();
  // A rejected selection (any slot rejected) is not a basis for any plan: nothing from it is trusted.
  if (session.compatibility === 'rejected') return blockedPlan({ reason: 'rejected-package', sides: [{ side: 'selection', slots: rejectedSlots(session), errors: session.errors }] }, `No plan: the selected ${rejectedSlots(session).join(' and ')} package was rejected, so nothing in this selection is trusted. Correct the package (see Diagnostics) and load it again.`);

  for (const r of toks) {
    const bad = sourceTokenState(r);
    let action: ActionClass, reason: string, code: string;
    if (bad) { ({ action, reason, code } = bad); }
    else if (r.aliasTarget !== null && !tokenById.has(r.aliasTarget)) { action = 'blocked'; reason = `Alias target ${r.aliasTarget} is not in the export.`; code = 'token.alias-target-missing'; }
    else if (noDest || !destination!.tokens) { action = 'unverified'; reason = 'No destination variable inventory: the effect on a document is unknown.'; code = 'token.destination-unknown'; }
    else {
      const d = destination!.tokens[r.id];
      if (!d) { action = 'would-create'; reason = 'Not present in the destination inventory.'; code = 'token.absent-in-destination'; }
      else if (d.type !== r.type) { action = 'conflict'; reason = `Destination type ${d.type} differs from ${r.type}; types are never converted.`; code = 'token.type-conflict'; }
      else if (d.value !== r.value) { action = 'would-update'; reason = 'Destination value differs from the export.'; code = 'token.value-differs'; }
      else { action = 'unchanged'; reason = 'Destination already matches the export.'; code = 'token.matches'; }
    }
    tokenAction.set(r.id, action);
    actions.push(act({ logicalId: r.id, kind: 'token', action, reason, reasonCode: code, compatibility: action === 'unverified' ? 'unverified' : action === 'conflict' || action === 'blocked' || action === 'unsupported' ? 'incompatible' : 'compatible', digest: tokenDigest(r), dependsOn: r.aliasTarget ? [r.aliasTarget] : [], requiredEvidence: action === 'would-create' || action === 'would-update' || action === 'unverified' ? [G.variables] : [] }));
  }
  const compAction = new Map<string, ActionClass>();
  const byId = new Map(comps.map(c => [c.id, c]));
  const settle = (c: ComponentRow): [ActionClass, string, string] => {
    if (c.state === 'design-only') return ['blocked', 'Design-only: this block has no Figma-side mapping by design.', 'component.design-only'];
    if (c.state === 'blocked') return ['blocked', `Reviewed mapping withheld: ${c.blockers.join('; ') || 'unspecified blocker'}.`, 'component.withheld'];
    if (c.state === 'needs-mapping') return ['blocked', 'No reviewed mapping exists for this component.', 'component.needs-mapping'];
    const badDep = c.tokenDependencies.find(d => d.status === 'missing' || ['unsupported', 'blocked', 'conflict'].includes(tokenAction.get(d.token) ?? ''));
    if (badDep) return ['blocked', `Token dependency ${badDep.token} is not usable.`, 'component.token-dependency-unusable'];
    const child = c.requiredChildren.find(id => byId.get(id)?.state !== 'ready');
    if (child) return ['blocked', `Required child ${child} is not ready.`, 'component.required-child-not-ready'];
    return ['unverified', '', ''];
  };
  for (const c of comps) {
    let [action, reason, code] = settle(c);
    if (action === 'unverified') {
      if (noDest || !destination!.components) { reason = 'Ready in the registry, but registry readiness is a WordPress statement: whether a Figma component exists is unknown.'; code = 'component.destination-unknown'; }
      else {
        const d = destination!.components[c.id];
        if (!d) { action = 'would-create'; reason = 'Not present in the destination inventory.'; code = 'component.absent-in-destination'; }
        else if (d.schemaDigest === c.schemaDigest && d.mappingRevision === c.mappingRevision) { action = 'unchanged'; reason = 'Destination matches the schema digest and mapping revision.'; code = 'component.matches'; }
        else if (d.schemaDigest && d.schemaDigest !== c.schemaDigest) { action = 'conflict'; reason = 'Destination was built from a different schema digest; it is never rewritten automatically.'; code = 'component.schema-conflict'; }
        else { action = 'would-update'; reason = 'Destination mapping revision differs.'; code = 'component.revision-differs'; }
      }
    }
    compAction.set(c.id, action);
    actions.push(act({ logicalId: c.id, kind: 'component', action, reason, reasonCode: code, compatibility: action === 'unverified' ? 'unverified' : action === 'blocked' || action === 'conflict' ? 'incompatible' : 'compatible', digest: c.schemaDigest || null, dependsOn: [...c.tokenDependencies.map(d => d.token), ...c.requiredChildren].sort(),
      requiredEvidence: action === 'would-create' || action === 'would-update' || action === 'unverified' ? [G.identity, G.republish, ...(c.runtimeEvidence.state === 'rejected' ? [G.evidence] : [])] : c.state === 'blocked' ? [G.evidence] : [] }));
  }
  if (destination?.tokens) for (const id of Object.keys(destination.tokens).sort()) if (!tokenById.has(id)) actions.push(act({ logicalId: id, kind: 'token', action: 'unverified', reason: 'Present only in the destination. Missing source data never implies deletion: it is retained.', reasonCode: 'token.destination-only-retained', compatibility: 'unverified', digest: null }));
  if (destination?.components) for (const id of Object.keys(destination.components).sort()) if (!byId.has(id)) actions.push(act({ logicalId: id, kind: 'component', action: 'unverified', reason: 'Present only in the destination. Missing source data never implies deletion: it is retained.', reasonCode: 'component.destination-only-retained', compatibility: 'unverified', digest: null }));
  return finish(noDest ? 'no-destination-evidence' : 'synthetic-destination', banner, !noDest, actions);
}

/** Compare two inspected exports of one project. Describes differences only; says nothing about a Figma document. */
export function compareExports(before: SessionResult, after: SessionResult): Plan {
  // 1. A rejected selection cannot establish an inventory or a baseline, on either side.
  const bad = ([['earlier', before], ['newer', after]] as const).filter(([, x]) => x.compatibility === 'rejected' || rejectedSlots(x).length > 0);
  if (bad.length > 0) {
    const sides = bad.map(([side, x]) => ({ side, slots: rejectedSlots(x), errors: x.errors }));
    const who = sides.map(x => `the ${x.side} selection (${x.slots.length ? x.slots.join(' and ') + ' package' : 'selection'} rejected, ${x.errors} error${x.errors === 1 ? '' : 's'})`).join(' and ');
    return blockedPlan({ reason: 'rejected-package', sides }, `Comparison blocked: ${who}. A rejected package is not an inventory: no change is proposed and nothing is inferred as created, updated or removed. This is an input problem, not an empty destination. Correct the package (see Diagnostics) and compare again.`);
  }
  // 2. Only equivalent accepted scopes are compared; an omitted package never means "everything removed" or "everything created".
  const scope = { tokens: (before.tokenInventory && after.tokenInventory ? 'compared' : 'not-compared') as ScopeState, components: (before.componentInventory && after.componentInventory ? 'compared' : 'not-compared') as ScopeState };
  const notes: string[] = [];
  const why = (k: 'tokens' | 'components', label: string) => { const b = k === 'tokens' ? before.tokenInventory : before.componentInventory, a = k === 'tokens' ? after.tokenInventory : after.componentInventory; if (scope[k] === 'compared') return; notes.push(!b && !a ? `${label} not compared: no ${k} package in either selection.` : `${label} not compared: the ${k} package is present only in the ${b ? 'earlier' : 'newer'} selection. An omitted package never implies that anything was removed or created.`); };
  why('tokens', 'Tokens'); why('components', 'Components');
  if (scope.components === 'compared' && (before.compatibility === 'unverified-tokens' || after.compatibility === 'unverified-tokens')) notes.push('Token evidence is missing for one selection: component token dependencies are unverified there.');
  if (scope.tokens === 'not-compared' && scope.components === 'not-compared') return blockedPlan({ reason: 'nothing-to-compare', sides: [] }, 'Comparison blocked: there is no accepted scope present on both sides. Load the same kind of package (tokens, components or both) in the earlier and the newer selection.');
  const actions: PlanAction[] = [];

  const A = new Map((scope.tokens === 'compared' ? before.tokenInventory!.rows : []).map(r => [r.id, r])), B = new Map((scope.tokens === 'compared' ? after.tokenInventory!.rows : []).map(r => [r.id, r]));
  for (const id of [...new Set([...A.keys(), ...B.keys()])].sort()) {
    const a = A.get(id), b = B.get(id);
    if (!a && b) actions.push(act({ logicalId: id, kind: 'token', action: b.supported ? 'would-create' : 'unsupported', reason: 'Token added in the newer export.', reasonCode: 'token.added', compatibility: b.supported ? 'compatible' : 'incompatible', digest: tokenDigest(b), requiredEvidence: [G.variables] }));
    else if (a && !b) actions.push(act({ logicalId: id, kind: 'token', action: 'unverified', reason: 'Token absent from the newer export. Removal is never inferred: nothing would be deleted.', reasonCode: 'token.removed-not-deleted', compatibility: 'unverified', digest: tokenDigest(a) }));
    else if (a && b) {
      const base = { logicalId: id, kind: 'token' as const, digest: tokenDigest(b) };
      if (a.type !== b.type) actions.push(act({ ...base, action: 'conflict', reason: `Type changed from ${a.type} to ${b.type}; types are never converted.`, reasonCode: 'token.type-changed', compatibility: 'incompatible' }));
      else if (a.aliasTarget !== b.aliasTarget) actions.push(act({ ...base, action: 'would-update', reason: `Alias target changed from ${a.aliasTarget ?? '(literal)'} to ${b.aliasTarget ?? '(literal)'}.`, reasonCode: 'token.alias-changed', compatibility: 'compatible', dependsOn: b.aliasTarget ? [b.aliasTarget] : [], requiredEvidence: [G.variables] }));
      else if (a.value !== b.value || a.supported !== b.supported || a.status !== b.status) actions.push(act({ ...base, action: b.supported ? 'would-update' : 'unsupported', reason: 'Value or resolution changed.', reasonCode: 'token.value-changed', compatibility: b.supported ? 'compatible' : 'incompatible', requiredEvidence: [G.variables] }));
      else actions.push(act({ ...base, action: 'unchanged', reason: 'Identical in both exports.', reasonCode: 'token.identical', compatibility: 'compatible' }));
    }
  }
  const CA = new Map((scope.components === 'compared' ? before.componentInventory!.rows : []).map(r => [r.id, r])), CB = new Map((scope.components === 'compared' ? after.componentInventory!.rows : []).map(r => [r.id, r]));
  const depKey = (r: ComponentRow) => JSON.stringify([...r.tokenDependencies.map(d => d.token), '|', ...r.requiredChildren].sort());
  for (const id of [...new Set([...CA.keys(), ...CB.keys()])].sort()) {
    const a = CA.get(id), b = CB.get(id);
    const mk = (action: ActionClass, reason: string, reasonCode: string, c: ComponentRow, compat: PlanAction['compatibility'] = 'compatible', ev: string[] = []) => actions.push(act({ logicalId: id, kind: 'component', action, reason, reasonCode, compatibility: compat, digest: c.schemaDigest || null, dependsOn: [...c.tokenDependencies.map(d => d.token), ...c.requiredChildren].sort(), requiredEvidence: ev }));
    if (!a && b) mk(b.state === 'ready' ? 'would-create' : 'blocked', b.state === 'ready' ? 'Component added and ready in the newer export.' : `Component added but not ready (${b.state}).`, 'component.added', b, b.state === 'ready' ? 'compatible' : 'incompatible', b.state === 'ready' ? [G.identity] : []);
    else if (a && !b) actions.push(act({ logicalId: id, kind: 'component', action: 'unverified', reason: 'Component absent from the newer export. Removal is never inferred: nothing would be deleted.', reasonCode: 'component.removed-not-deleted', compatibility: 'unverified', digest: a.schemaDigest || null }));
    else if (a && b) {
      let any = false;
      if (a.schemaDigest !== b.schemaDigest) { any = true; mk('would-update', 'Schema digest changed: the reviewed mapping must be re-checked against the new schema.', 'component.schema-changed', b, 'compatible', [G.republish]); }
      if (a.mappingRevision !== b.mappingRevision) { any = true; mk('would-update', `Mapping revision changed from ${a.mappingRevision} to ${b.mappingRevision}.`, 'component.mapping-revision-changed', b, 'compatible', [G.republish]); }
      if (a.state !== b.state) { any = true; mk(a.state === 'ready' && b.state !== 'ready' ? 'conflict' : 'would-update', `Readiness changed from ${a.state} to ${b.state}.`, 'component.readiness-changed', b, a.state === 'ready' && b.state !== 'ready' ? 'incompatible' : 'compatible'); }
      if (depKey(a) !== depKey(b)) { any = true; mk('would-update', 'Token dependencies or required children changed.', 'component.dependencies-changed', b); }
      if (b.runtimeEvidence.state === 'rejected' && a.runtimeEvidence.state !== 'rejected') { any = true; mk('unverified', 'Runtime evidence for the newer export was rejected (declared revisions differ from the evidence).', 'component.runtime-evidence-unverified', b, 'unverified', [G.evidence]); }
      if (!any) mk('unchanged', 'Identical in both exports.', 'component.identical', b);
    }
  }
  return finish('comparison-of-two-exports', 'Comparison of two exported project versions. It describes differences between exports and says nothing about a Figma document. Nothing would be deleted.', true, actions, { scope, notes });
}
