// UI entry point (runs in the Figma plugin iframe, or in any browser for tests). Everything is local: package inspection happens here, in the
// page, with the same portable core the Node tests exercise. The page talks to the controller only through the validated messages in core/messages.
import { parseHostMessage } from '../core/messages';
import { h, clear } from './dom';
import { state, onSelectionChange, type Tab } from './state';
import { overview, packages, tokens, components, diagnostics, preview, type Rerender } from './views';

const TABS: [Tab, string][] = [['overview', 'Overview'], ['packages', 'Packages'], ['tokens', 'Tokens'], ['components', 'Components'], ['diagnostics', 'Diagnostics'], ['preview', 'Change preview']];
const root = document.getElementById('app') as HTMLElement;
const inFigma = window.parent !== window;
const post = (m: unknown) => { if (inFigma) parent.postMessage({ pluginMessage: m }, '*'); };

const badge = (n: number, kind: string, label: string) => (n ? h('span', { class: `badge ${kind}`, 'aria-label': `${n} ${label}` }, String(n)) : null);
/** The Diagnostics badges count both selections. Updated in place on every selection change, so they never wait for a full render. */
const badgeNodes = () => [badge(state.result.errors + (state.newerResult?.errors ?? 0), 'bad', 'errors'), badge(state.result.warnings + (state.newerResult?.warnings ?? 0), 'warn', 'warnings')];
const syncBadges = () => { const el = document.querySelector('[data-testid=diag-badges]'); if (el) { clear(el); for (const b of badgeNodes()) if (b) el.append(b); } };
onSelectionChange(syncBadges);
const render: Rerender = () => {
  clear(root);
  const r = state.result;
  root.append(
    h('header', { class: 'top' }, h('div', { class: 'brand' }, h('span', { class: 'logo' }, 'T'), h('div', {}, h('div', { class: 'name' }, 'Timberland'), h('div', { class: 'sub' }, 'Design System · developer preview'))),
      h('div', { class: 'top-r' }, h('span', { class: 'chip good', 'data-testid': 'readonly' }, 'READ-ONLY'), h('span', { class: 'chip muted' }, 'OFFLINE'))),
    h('nav', { class: 'tabs', role: 'tablist' }, TABS.map(([id, label]) => h('button', { role: 'tab', class: state.tab === id ? 'tab on' : 'tab', 'data-tab': id, 'aria-selected': state.tab === id, onclick: () => { state.tab = id; render(); } }, label,
      id === 'diagnostics' ? h('span', { class: 'badges', dataset: { testid: 'diag-badges' } }, badgeNodes()) : null))),
  );
  const view = state.tab === 'overview' ? overview() : state.tab === 'packages' ? packages(render) : state.tab === 'tokens' ? tokens(render) : state.tab === 'components' ? components(render) : state.tab === 'diagnostics' ? diagnostics(render) : preview(render);
  view.querySelectorAll('[data-goto]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); state.tab = (a as HTMLElement).dataset.goto as Tab; render(); }));
  root.append(h('main', { class: 'main', 'data-view': state.tab }, view));
  const summary = { type: 'ui.summary', compatibility: r.compatibility, errors: r.errors, warnings: r.warnings, tokens: r.tokenInventory?.total ?? 0, components: r.componentInventory?.total ?? 0 };
  if (render.last !== JSON.stringify(summary)) { render.last = JSON.stringify(summary); if (r.tokens.present || r.components.present) post(summary); }
};
render.last = '';
declare global { interface Function { last?: string } }

window.addEventListener('message', ev => {
  const p = parseHostMessage((ev.data as any)?.pluginMessage);
  if (!p.ok) return;
  if (p.message.type === 'host.info') state.host = { editorType: p.message.editorType, documentName: p.message.documentName, pluginVersion: p.message.pluginVersion };
  else state.hostError = p.message.detail;
  render();
});
render();
post({ type: 'ui.ready' });
