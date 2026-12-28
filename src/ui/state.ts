import { emptySelection, evaluateSession, type Selection, type SessionResult, type Plan, type FileEntry } from '../core';

export type Tab = 'overview' | 'packages' | 'tokens' | 'components' | 'diagnostics' | 'preview';
export interface Host { editorType: string; documentName: string; pluginVersion: string }
/** Which selection's findings Diagnostics shows. 'loaded' = the packages on the Packages tab (the earlier side of a comparison); 'newer' = the comparison selection; 'all' = both, each finding labelled. */
export type FindingContext = 'loaded' | 'newer' | 'all';
export const state: {
  tab: Tab; selection: Selection; result: SessionResult; host: Host | null; hostError: string | null; busy: boolean;
  newer: Selection; newerResult: SessionResult | null; plan: Plan | null; planMode: string;
  tokenFilter: { q: string; type: string; tier: string; origin: string; status: string; unsupportedOnly: boolean; limit: number; selected: string | null };
  componentFilter: { q: string; state: string; owner: string; tier: string; selected: string | null };
  findingFilter: { q: string; severity: string; slot: string; selection: FindingContext };
} = {
  tab: 'overview', selection: emptySelection(), result: evaluateSession(emptySelection()), host: null, hostError: null, busy: false,
  newer: emptySelection(), newerResult: null, plan: null, planMode: 'none',
  tokenFilter: { q: '', type: '', tier: '', origin: '', status: '', unsupportedOnly: false, limit: 120, selected: null },
  componentFilter: { q: '', state: '', owner: '', tier: '', selected: null },
  findingFilter: { q: '', severity: '', slot: '', selection: 'loaded' },
};
// Navigation chrome (the Diagnostics badges) lives outside the views, so it is told whenever an evaluated selection changes. No full redraw is needed.
const listeners: (() => void)[] = [];
export const onSelectionChange = (fn: () => void) => { listeners.push(fn); };
const notify = () => { for (const fn of listeners) fn(); };
// Asynchronous file reads: a read may only commit if nothing replaced, removed or cleared that selection since it started.
const reads: Record<string, number> = {};
export const beginRead = (key: string) => (reads[key] = (reads[key] ?? 0) + 1);
export const readIsCurrent = (key: string, token: number) => reads[key] === token;
const invalidate = (...keys: string[]) => { for (const k of keys) reads[k] = (reads[k] ?? 0) + 1; };
export function reevaluate() { state.result = evaluateSession(state.selection); state.plan = null; state.planMode = 'none'; notify(); }
export function setSlot(slot: 'tokens' | 'components', files: FileEntry[]) { if (!files.length) invalidate(slot); state.selection = { ...state.selection, [slot]: files }; reevaluate(); }
/** The comparison selection is evaluated once, here, so Diagnostics, the preview and the report all read the same result. Replacing or removing a file drops any plan. */
export function setNewer(slot: 'tokens' | 'components', files: FileEntry[]) { if (!files.length) invalidate('newer-' + slot); state.newer = { ...state.newer, [slot]: files }; refreshNewer(); }
export function clearNewer() { invalidate('newer-tokens', 'newer-components'); state.newer = emptySelection(); refreshNewer(); }
function refreshNewer() {
  state.plan = null;
  state.newerResult = state.newer.tokens.length || state.newer.components.length ? evaluateSession(state.newer) : null;
  if (!state.newerResult) state.findingFilter.selection = 'loaded';
  notify();
}
export function clearSession() { invalidate('tokens', 'components'); state.selection = emptySelection(); clearNewer(); reevaluate(); state.tokenFilter.selected = null; state.componentFilter.selected = null; state.findingFilter = { q: '', severity: '', slot: '', selection: 'loaded' }; }
