import { emptySelection, evaluateSession, type Selection, type SessionResult, type Plan, type FileEntry } from '../core';

export type Tab = 'overview' | 'packages' | 'tokens' | 'components' | 'diagnostics' | 'preview';
export interface Host { editorType: string; documentName: string; pluginVersion: string }
export const state: {
  tab: Tab; selection: Selection; result: SessionResult; host: Host | null; hostError: string | null; busy: boolean;
  newer: Selection; plan: Plan | null; planMode: string;
  tokenFilter: { q: string; type: string; tier: string; origin: string; status: string; unsupportedOnly: boolean; limit: number; selected: string | null };
  componentFilter: { q: string; state: string; owner: string; tier: string; selected: string | null };
  findingFilter: { q: string; severity: string; slot: string };
} = {
  tab: 'overview', selection: emptySelection(), result: evaluateSession(emptySelection()), host: null, hostError: null, busy: false,
  newer: emptySelection(), plan: null, planMode: 'none',
  tokenFilter: { q: '', type: '', tier: '', origin: '', status: '', unsupportedOnly: false, limit: 120, selected: null },
  componentFilter: { q: '', state: '', owner: '', tier: '', selected: null },
  findingFilter: { q: '', severity: '', slot: '' },
};
export function reevaluate() { state.result = evaluateSession(state.selection); state.plan = null; state.planMode = 'none'; }
export function setSlot(slot: 'tokens' | 'components', files: FileEntry[]) { state.selection = { ...state.selection, [slot]: files }; reevaluate(); }
export function clearSession() { state.selection = emptySelection(); state.newer = emptySelection(); reevaluate(); state.tokenFilter.selected = null; state.componentFilter.selected = null; }
