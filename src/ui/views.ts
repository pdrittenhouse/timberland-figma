import { statusRows, TOKEN_PACKAGE, COMPONENT_PACKAGE, shortDigest, planApplication, compareExports, reportText, evaluateSession, type ComponentRow, type DestinationInventory, type SessionResult as SessionResult_, type Finding, type Plan, type TokenRow } from '../core';
import { h, clear, chip } from './dom';
import { state, setSlot, setNewer, clearNewer, clearSession, beginRead, readIsCurrent, type Tab, type FindingContext } from './state';
import { readFiles } from './files';

export type Rerender = (what?: 'all' | 'list') => void;
const CLASS_LABEL: Record<string, string> = { 'would-create': 'Would create', 'would-update': 'Would update', unchanged: 'Unchanged', conflict: 'Conflict', unsupported: 'Unsupported', blocked: 'Blocked', unverified: 'Unverified' };
const COMPAT_LABEL: Record<string, string> = { empty: 'No package loaded', rejected: 'Rejected', 'tokens-only': 'Token package only', 'unverified-tokens': 'Components accepted — tokens unverified', full: 'Compatible (exact token document)', 'dependencies-verified-document-differs': 'Compatible — token document differs' };
const COMPAT_KIND: Record<string, string> = { empty: 'muted', rejected: 'bad', 'tokens-only': 'info', 'unverified-tokens': 'warn', full: 'good', 'dependencies-verified-document-differs': 'warn' };
const CLASS_TONE: Record<string, string> = { 'would-create': 'info', 'would-update': 'info', unchanged: 'good', conflict: 'bad', unsupported: 'warn', blocked: 'bad', unverified: 'muted' };
const STATE_LABEL: Record<string, string> = { ready: 'Ready', 'design-only': 'Design-only', blocked: 'Blocked', 'needs-mapping': 'Needs mapping' };
const STATE_KIND: Record<string, string> = { ready: 'good', 'design-only': 'muted', blocked: 'bad', 'needs-mapping': 'warn' };

/** A summary card. `tone` is semantic (good, bad, warn, info or muted) and is never the only carrier of meaning: the label and value always say it in words. */
const stat = (label: string, value: string | number, sub = '', tone = '') => h('div', { class: `stat${tone ? ' t-' + tone : ''}` }, h('div', { class: 'stat-v' }, String(value)), h('div', { class: 'stat-l' }, label), sub && h('div', { class: 'stat-s' }, sub));
/** Tone for a count: coloured only when there is something to flag; zero is neutral. */
const flag = (n: number | string, kind: string) => (typeof n === 'number' && n > 0 ? kind : '');
/** A row of summary cards laid out by how many there are (see .sg-n in styles): one row when it fits, a balanced 4+3 or 3+3 otherwise. */
const statGrid = (cards: HTMLElement[], extra = '', testid?: string) => h('div', { class: `grid stats sg sg-${cards.length}${extra ? ' ' + extra : ''}`, 'data-testid': testid }, cards);
const kv = (k: string, v: string | Node | null | undefined) => h('div', { class: 'kv' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v ?? '—'));
const digestEl = (d: string | null | undefined) => d ? h('code', { class: 'digest', title: d }, shortDigest(d)) : h('span', { class: 'muted' }, 'not available');
const note = (kind: string, ...c: any[]) => h('div', { class: `note ${kind}` }, ...c);

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** A scrollable table region: keyboard-focusable, named, and says so when columns are hidden to the right. */
function scrollBox(table: HTMLElement, label: string): HTMLElement {
  const box = h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': label }, table);
  const hint = h('div', { class: 'scroll-hint', hidden: true }, 'More columns to the right: scroll sideways or use the arrow keys.');
  const wrap = h('div', {}, hint, box);
  // The hint is shown exactly while columns are hidden to the right AND the reader is at the left edge; it comes back on returning there.
  const check = () => { hint.hidden = !(box.scrollWidth > box.clientWidth + 2 && box.scrollLeft <= 0); };
  box.addEventListener('scroll', check, { passive: true });
  // Re-measure when the box or table changes size (window resize, filtering, theme/font changes). One observer per box; it disconnects itself once the box has left the page, so re-rendering does not accumulate observers.
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); return; } check(); });
    ro.observe(box); ro.observe(table);
  }
  requestAnimationFrame(check);
  return wrap;
}
/** The single statement about a file selection: how many files and whether they were accepted. */
function selectionStatus(id: string, files: number, st: 'accepted' | 'rejected' | null): HTMLElement {
  return h('div', { class: `sel-status ${st === 'accepted' ? 'good' : st === 'rejected' ? 'bad' : ''}`, 'aria-live': 'polite', dataset: { testid: `status-${id}` } },
    files === 0 ? 'No files selected' : [h('b', {}, plural(files, 'file') + ' selected'), st ? ' · ' : '', st ? h('span', { class: `st st-${st === 'accepted' ? 'good' : 'bad'}` }, st === 'accepted' ? 'Accepted' : 'Rejected') : '']);
}

// ---------------------------------------------------------------------------------------------------------------- overview
export function overview(): HTMLElement {
  const r = state.result; const id = r.identity;
  const root = h('div', { class: 'view' });
  root.append(h('div', { class: 'hero' },
    h('div', {}, h('h1', {}, 'Timberland Design System'), h('p', { class: 'lead' }, 'A standalone, offline tool. It reads project exports from files you choose and reports whether they can be trusted. It cannot change this Figma document.')),
    h('div', { class: 'hero-status' }, chip('READ-ONLY', 'info big'), chip(COMPAT_LABEL[r.compatibility], COMPAT_KIND[r.compatibility] + ' big'))));
  if (!r.tokens.present && !r.components.present) root.append(note('info', h('b', {}, 'Nothing loaded yet. '), 'Open the ', h('a', { href: '#', dataset: { goto: 'packages' } }, 'Packages'), ' tab and choose a token export and a component registry produced by the framework exporters.'));
  else root.append(note(COMPAT_KIND[r.compatibility], r.compatibilityNote));
  root.append(h('div', { class: 'card status-panel', dataset: { testid: 'status-panel' } }, h('h2', {}, 'Status'),
    h('p', { class: 'fine' }, 'Six separate questions. Stale evidence is not invalid token data, and "ready" says nothing about what exists in Figma. Document access is read-only and nothing here uses the network.'),
    statusRows(r).map(x => h('div', { class: 'status-row', dataset: { status: x.id, kind: x.kind } }, h('div', { class: 'status-label' }, x.label), h('div', {}, chip(x.value, x.kind), h('div', { class: 'fine' }, x.detail))))));
  root.append(statGrid([
    stat('Errors', r.errors, '', flag(r.errors, 'bad')), stat('Warnings', r.warnings, '', flag(r.warnings, 'warn')), stat('Tokens', r.tokenInventory?.total ?? '—'), stat('Components', r.componentInventory?.total ?? '—'),
    stat('Ready', r.componentInventory?.counts.ready ?? '—', 'registry statement'), stat('Unsupported tokens', r.tokenInventory?.unsupported ?? '—', '', flag(r.tokenInventory?.unsupported ?? 0, 'warn'))]));
  root.append(h('div', { class: 'card' }, h('h2', {}, 'Loaded project identity'),
    kv('Token package (file digests)', digestEl(id.tokenPackageDigest)), kv('Token document digest', digestEl(id.tokenDocumentDigest)), kv('Token content digest', digestEl(id.tokenContentDigest)),
    kv('Component package (file digests)', digestEl(id.componentPackageDigest)), kv('Components digest', digestEl(id.componentsDigest)),
    kv('Export release', id.release), kv('Exporter', id.exporter),
    kv('Export revisions (declared by the exporter caller)', id.exportRevisions.length ? h('div', {}, id.exportRevisions.map(x => h('div', {}, h('b', {}, x.id), ' ', h('code', { title: x.revision }, x.revision.slice(0, 12))))) : null),
    h('p', { class: 'fine' }, 'Digests are recomputed here from the bytes you chose; they are not read back from the package. Revisions are declarations by whoever ran the exporter, not authentication.')));
  root.append(h('div', { class: 'card' }, h('h2', {}, 'This session'),
    kv('Host', state.host ? `${state.host.editorType} · ${state.host.documentName} · plugin ${state.host.pluginVersion}` : state.hostError ?? 'Not connected (running outside Figma)')));
  return root;
}

// ---------------------------------------------------------------------------------------------------------------- packages
function slotCard(slot: 'tokens' | 'components', title: string, spec: { members: readonly string[]; exporterName: string }, rerender: Rerender): HTMLElement {
  const s = state.result[slot];
  const input = h('input', { type: 'file', multiple: true, accept: '.json,application/json', hidden: true, 'data-testid': `file-${slot}` });
  const dirInput = h('input', { type: 'file', webkitdirectory: true, hidden: true, 'data-testid': `dir-${slot}` });
  const load = async (files: File[], dropRoot: boolean) => {
    const tok = beginRead(slot); state.busy = true; rerender('all');
    const { entries } = await readFiles(files, dropRoot);
    state.busy = false; if (readIsCurrent(slot, tok)) setSlot(slot, entries); rerender('all');
  };
  input.addEventListener('change', () => { void load([...(input.files ?? [])], false); input.value = ''; });
  dirInput.addEventListener('change', () => { void load([...(dirInput.files ?? [])], true); dirInput.value = ''; });
  const drop = h('div', { class: 'drop', tabindex: '0', 'data-testid': `drop-${slot}` }, s.present ? 'Drop files here to replace this package' : 'Drop the package files here');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); void load([...(e.dataTransfer?.files ?? [])], false); });
  const members = spec.members.map(m => { const have = s.memberNames.includes(m); return h('li', { class: have ? 'have' : s.present ? 'miss' : '' }, h('span', { class: 'tick' }, have ? '✓' : s.present ? '✗' : '○'), ' ', m); });
  const extra = s.memberNames.filter(n => !spec.members.includes(n)).map(n => h('li', { class: 'miss' }, h('span', { class: 'tick' }, '!'), ' ', n, h('span', { class: 'muted' }, ' — not part of this package')));
  const errs = s.findings.filter(f => f.severity === 'error').slice(0, 4);
  return h('div', { class: 'card slot', dataset: { slot } },
    h('div', { class: 'slot-head' }, h('h2', {}, title), s.present ? chip(s.accepted ? 'Accepted' : 'Rejected', s.accepted ? 'good' : 'bad') : chip('Empty', 'muted')),
    h('p', { class: 'fine' }, `Select all ${spec.members.length} files of the package: ${spec.members.join(', ')}.`),
    h('ul', { class: 'members' }, members, extra),
    drop,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', 'data-testid': `choose-${slot}`, onclick: () => input.click() }, s.present ? 'Replace files…' : 'Choose files…'),
      h('button', { class: 'btn', onclick: () => dirInput.click() }, 'Choose folder…'),
      s.present && h('button', { class: 'btn ghost', onclick: () => { setSlot(slot, []); rerender('all'); } }, 'Remove'), input, dirInput),
    selectionStatus(`pkg-${slot}`, s.memberNames.length, s.present ? (s.accepted ? 'accepted' : 'rejected') : null),
    s.present && h('div', { class: 'mini' }, h('span', { class: s.errors ? 'c-bad' : '' }, `${s.errors} errors`), ' · ', h('span', { class: s.warnings ? 'c-warn' : '' }, `${s.warnings} warnings`)),
    errs.length > 0 && h('ul', { class: 'errs' }, errs.map(f => h('li', {}, h('b', {}, f.title), f.subject ? h('span', { class: 'muted' }, ` — ${f.subject}`) : null, h('div', { class: 'fine' }, f.action)))),
  );
}
export function packages(rerender: Rerender): HTMLElement {
  const root = h('div', { class: 'view' });
  root.append(h('div', { class: 'row between' }, h('h1', {}, 'Package selection'), h('button', { class: 'btn', 'data-testid': 'clear-session', onclick: () => { clearSession(); rerender('all'); } }, 'Clear current session')));
  root.append(note('info', 'The two packages are separate exports with overlapping file names (manifest.json, diagnostics.json). Each has its own slot, and the kind is read from its manifest: a package in the wrong slot is refused, never guessed.'));
  if (state.busy) root.append(note('info', 'Reading files…'));
  root.append(h('div', { class: 'grid two' }, slotCard('tokens', 'Token export (DS-03)', TOKEN_PACKAGE, rerender), slotCard('components', 'Component registry (DS-04a)', COMPONENT_PACKAGE, rerender)));
  root.append(note(COMPAT_KIND[state.result.compatibility], h('b', {}, COMPAT_LABEL[state.result.compatibility] + '. '), state.result.compatibilityNote));
  return root;
}

// ---------------------------------------------------------------------------------------------------------------- tokens
function previewEl(r: TokenRow): HTMLElement {
  const p = r.preview;
  switch (p.kind) {
    case 'color': return h('span', { class: 'sw', style: { background: p.css }, title: p.css });
    case 'dimension': return h('span', { class: 'bar', style: { width: Math.max(2, Math.min(160, p.px)) + 'px' }, title: p.text });
    case 'duration': return h('span', { class: 'bar dur', style: { width: Math.max(2, Math.min(160, p.ms / 6)) + 'px' }, title: p.text });
    case 'fontFamily': { const s = h('span', { class: 'sample' }, 'Aa Bb 123'); s.style.fontFamily = p.css; return s; }
    case 'fontWeight': { const s = h('span', { class: 'sample' }, 'Aa Bb 123'); s.style.fontWeight = String(p.weight); return s; }
    case 'number': return h('span', { class: 'num' }, String(p.n));
    case 'text': return h('span', { class: 'num' }, p.text);
    default: return h('span', { class: 'nopreview', title: p.why }, 'no preview');
  }
}
export function tokens(rerender: Rerender): HTMLElement {
  const inv = state.result.tokenInventory; const f = state.tokenFilter;
  const root = h('div', { class: 'view' }, h('h1', {}, 'Tokens'));
  if (!inv) { root.append(emptyState('tokens')); return root; }
  root.append(statGrid([stat('Tokens', inv.total), stat('Colour slots', inv.colorSlots, `${inv.distinctColorSlotValues} distinct values`), stat('Aliases', inv.aliases), stat('Derived', inv.derived), stat('Unsupported', inv.unsupported, '', flag(inv.unsupported, 'warn')), stat('Unresolved', inv.unresolved, '', flag(inv.unresolved, 'bad'))], 'small'));
  const list = h('div', { class: 'list' }); const detail = h('div', { class: 'detail' });
  const opts = (sel: HTMLSelectElement, label: string, vals: string[], cur: string) => { sel.append(h('option', { value: '' }, label)); vals.forEach(v => sel.append(h('option', { value: v, selected: v === cur }, v))); return sel; };
  const q = h('input', { type: 'search', placeholder: 'Search id, value, source…', value: f.q, 'data-testid': 'token-search' });
  const type = opts(h('select', { 'data-testid': 'token-type' }), 'All types', Object.keys(inv.byType), f.type), tier = opts(h('select', {}), 'All tiers', Object.keys(inv.byTier), f.tier);
  const origin = opts(h('select', {}), 'All origins', Object.keys(inv.byOrigin), f.origin), status = opts(h('select', {}), 'All statuses', Object.keys(inv.byStatus), f.status);
  const uns = h('input', { type: 'checkbox', checked: f.unsupportedOnly, 'data-testid': 'token-unsupported' });
  const refresh = () => {
    f.q = q.value; f.type = type.value; f.tier = tier.value; f.origin = origin.value; f.status = status.value; f.unsupportedOnly = uns.checked; f.limit = 120;
    renderList();
  };
  [q, type, tier, origin, status, uns].forEach(e => e.addEventListener(e === q ? 'input' : 'change', refresh));
  root.append(h('div', { class: 'filters' }, q, type, tier, origin, status, h('label', { class: 'chk' }, uns, ' unsupported only')));
  const match = (r: TokenRow) => (!f.q || (r.id + ' ' + r.value + ' ' + r.sourcePath + ' ' + r.expression).toLowerCase().includes(f.q.toLowerCase())) && (!f.type || r.type === f.type) && (!f.tier || r.tier === f.tier) && (!f.origin || r.origin === f.origin) && (!f.status || r.status === f.status) && (!f.unsupportedOnly || !r.supported);
  function renderList() {
    clear(list); const rows = inv!.rows.filter(match);
    list.append(h('div', { class: 'count', 'data-testid': 'token-count' }, `${rows.length} of ${inv!.total} tokens`));
    const table = h('table', { class: 'tbl sticky-first' }, h('thead', {}, h('tr', {}, ['Token', 'Group', 'Type', 'Value', 'Tier', 'Origin', 'Status', 'Alias target', 'Preview'].map(c => h('th', {}, c)))));
    const body = h('tbody', {});
    for (const r of rows.slice(0, f.limit)) {
      const tr = h('tr', { class: (f.selected === r.id ? 'sel ' : '') + (r.supported ? '' : 'unsup'), dataset: { id: r.id }, tabindex: '0' },
        h('td', { class: 'mono id' }, r.id), h('td', {}, r.group), h('td', {}, r.type), h('td', { class: 'mono val', title: r.value }, r.value), h('td', {}, r.tier), h('td', {}, r.origin),
        h('td', {}, chip(r.supported ? r.status : 'unsupported', r.supported && r.status === 'resolved' ? 'good' : 'warn')),
        h('td', { class: 'mono id' }, r.aliasTarget ? h('span', {}, r.aliasTarget, r.aliasTargetPresent === false ? chip('missing', 'bad') : null) : '—'), h('td', {}, previewEl(r)));
      const pick = () => { f.selected = r.id; showDetail(r); body.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); tr.classList.add('sel'); };
      tr.addEventListener('click', pick); tr.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') pick(); });
      body.append(tr);
    }
    table.append(body); list.append(scrollBox(table, 'Tokens table'));
    if (rows.length > f.limit) list.append(h('button', { class: 'btn', onclick: () => { f.limit += 200; renderList(); } }, `Show more (${rows.length - f.limit} remaining)`));
    if (!rows.length) list.append(h('div', { class: 'empty' }, 'No token matches these filters.'));
  }
  function showDetail(r: TokenRow) {
    clear(detail); detail.append(h('h3', {}, r.id), kv('Canonical value', h('code', {}, r.value)), kv('Source expression', r.expression || '—'), kv('Source path', r.sourcePath || '—'), kv('Tier · group', `${r.tier} · ${r.group}`), kv('Origin · status', `${r.origin} · ${r.status}`),
      ...(r.aliasTarget ? [kv('Alias target', r.aliasTargetPresent ? r.aliasTarget : `${r.aliasTarget} (not in this document)`)] : []),
      r.supported ? kv('Preview', previewEl(r)) : note('bad', h('b', {}, 'Unsupported expression. '), 'It is preserved verbatim above and has no preview: the exporter did not resolve it, and neither does this tool.'));
    if (r.preview.kind === 'none' && r.supported) detail.append(h('div', { class: 'fine' }, r.preview.why));
  }
  root.append(list, detail);
  renderList(); if (f.selected) { const r = inv.rows.find(x => x.id === f.selected); if (r) showDetail(r); }
  void rerender; return root;
}

// ---------------------------------------------------------------------------------------------------------------- components
/** Where a property's value goes, from the reviewed mapping recipe. Direct fields, child-slot hand-offs, preview-only state and withheld mappings stay distinguishable. */
function sourceCell(p: ComponentRow['properties'][number], r: ComponentRow): HTMLElement {
  if (p.sources.length) return h('div', { class: 'src' }, p.sources.map(x => x.kind === 'child'
    ? h('div', { dataset: { source: 'child-slot' } }, h('b', {}, `${x.childName ?? x.childBlock} → ${x.slot} slot`), h('div', { class: 'kind' }, `Child block ${x.childBlock} · field ${x.field}${x.transform ? ' · ' + x.transform : ''}`))
    : h('div', { dataset: { source: 'field' } }, h('code', {}, x.field + (x.subkey ? '.' + x.subkey : '')), h('div', { class: 'kind' }, `Field of this block${x.transform ? ' · ' + x.transform : ''}`))));
  if (p.previewOnly) return h('div', { class: 'src', dataset: { source: 'preview-only' } }, h('span', { class: 'muted' }, 'Preview only'), h('div', { class: 'kind' }, 'Not written to any block'));
  if (p.field) return h('div', { class: 'src', dataset: { source: 'registry-field' } }, h('code', {}, p.field), h('div', { class: 'kind' }, r.state === 'ready' ? 'Registry field' : 'Registry field (mapping not shown)'));
  return h('div', { class: 'src', dataset: { source: 'none' } }, h('span', { class: 'muted' }, r.state === 'blocked' ? 'Mapping withheld' : r.state === 'ready' ? 'No source in the reviewed mapping' : 'No reviewed mapping'));
}
/** Unsupported capabilities as short lists: properties the registry marks unsupported, then the other declared limitations. Every entry is kept verbatim. */
function capabilities(r: ComponentRow): HTMLElement {
  const root = h('div', { class: 'caps-block', dataset: { testid: 'capabilities' } }, h('h4', {}, `Unsupported capabilities (${r.unsupportedCapabilities.length})`));
  if (!r.unsupportedCapabilities.length) { root.append(h('div', { class: 'muted' }, 'None declared.')); return root; }
  const propIds = new Set(r.properties.filter(p => p.unsupported).map(p => p.id));
  const group = (title: string, items: string[]) => {
    if (!items.length) return;
    const li = (x: string) => h('li', {}, x);
    root.append(h('div', { class: 'lbl' }, `${title} (${items.length})`), h('ul', { class: 'caps' }, items.slice(0, 3).map(li)));
    if (items.length > 3) {
      // Native disclosure; only the label follows the state: "Show N more" when collapsed, "Show less" when expanded.
      const more = items.length - 3; const sum = h('summary', {}, `Show ${more} more`);
      const det = h('details', { class: 'caps-more' }, sum, h('ul', { class: 'caps' }, items.slice(3).map(li)));
      det.addEventListener('toggle', () => { sum.textContent = det.open ? 'Show less' : `Show ${more} more`; });
      root.append(det);
    }
  };
  group('Properties marked unsupported', r.unsupportedCapabilities.filter(x => propIds.has(x)));
  group('Declared limitations', r.unsupportedCapabilities.filter(x => !propIds.has(x)));
  return root;
}
function stage(label: string, on: boolean, hint: string) { return h('span', { class: `stage ${on ? 'on' : 'off'}`, title: hint }, on ? '✓ ' : '– ', label); }
export function components(rerender: Rerender): HTMLElement {
  const inv = state.result.componentInventory; const f = state.componentFilter;
  const root = h('div', { class: 'view' }, h('h1', {}, 'Components'));
  if (!inv) { root.append(emptyState('components')); return root; }
  root.append(note('warn', h('b', {}, 'Registry readiness is a WordPress statement. '), 'It says a block has a reviewed mapping and runtime evidence in the framework. It says nothing about whether a component exists in any Figma document: Figma availability has not been measured.'));
  root.append(note(inv.counts.ready ? 'info' : 'bad', inv.evidenceNote));
  root.append(statGrid([stat('Components', inv.total), stat('Ready', inv.counts.ready, '', flag(inv.counts.ready, 'good')), stat('Design-only', inv.counts['design-only']), stat('Blocked', inv.counts.blocked, '', flag(inv.counts.blocked, 'bad')), stat('Needs mapping', inv.counts['needs-mapping'], '', flag(inv.counts['needs-mapping'], 'warn'))], 'small'));
  root.append(h('p', { class: 'fine' }, 'In the registry, "needs-mapping" covers two cases shown separately here: Blocked (a reviewed mapping exists but is withheld, with the reason) and Needs mapping (no reviewed mapping yet). Design-only blocks have no Figma-side mapping by design.'));
  const list = h('div', { class: 'list' }); const detail = h('div', { class: 'detail', 'data-testid': 'component-detail' });
  const sel = (label: string, vals: string[], cur: string) => { const s = h('select', {}); s.append(h('option', { value: '' }, label)); vals.forEach(v => s.append(h('option', { value: v, selected: v === cur }, STATE_LABEL[v] ?? v))); return s; };
  const q = h('input', { type: 'search', placeholder: 'Search component or block…', value: f.q, 'data-testid': 'component-search' });
  const st = sel('All states', ['ready', 'blocked', 'needs-mapping', 'design-only'], f.state), ow = sel('All owners', Object.keys(inv.byOwner), f.owner), ti = sel('All tiers', Object.keys(inv.byTier), f.tier);
  const refresh = () => { f.q = q.value; f.state = st.value; f.owner = ow.value; f.tier = ti.value; renderList(); };
  [q, st, ow, ti].forEach(e => e.addEventListener(e === q ? 'input' : 'change', refresh));
  const quick = (slug: string, label: string) => h('button', { class: 'btn', 'data-testid': `open-${slug}`, onclick: () => { const r = inv.rows.find(x => x.slug === slug); if (r) { f.selected = r.id; renderList(); showDetail(r); } } }, label);
  root.append(h('div', { class: 'filters' }, q, st, ow, ti, quick('button', 'Button'), quick('accordion', 'Accordion')));
  const match = (r: ComponentRow) => (!f.q || (r.id + ' ' + r.name + ' ' + r.targetBlock).toLowerCase().includes(f.q.toLowerCase())) && (!f.state || r.state === f.state) && (!f.owner || r.owner === f.owner) && (!f.tier || r.effectiveTier === f.tier);
  function renderList() {
    clear(list); const rows = inv!.rows.filter(match);
    list.append(h('div', { class: 'count', 'data-testid': 'component-count' }, `${rows.length} of ${inv!.total} components`));
    const body = h('tbody', {});
    for (const r of rows) {
      const tr = h('tr', { class: f.selected === r.id ? 'sel' : '', dataset: { id: r.id }, tabindex: '0' }, h('td', {}, h('b', {}, r.name), h('div', { class: 'mono fine' }, r.id)), h('td', { class: 'mono wrap' }, r.targetBlock), h('td', { class: 'nowrap' }, r.owner), h('td', { class: 'wrap' }, r.effectiveTier),
        h('td', {}, chip(STATE_LABEL[r.state], STATE_KIND[r.state])), h('td', {}, r.registration), h('td', {}, r.mappingRevision ?? '—'), h('td', {}, digestEl(r.schemaDigest)));
      const pick = () => { f.selected = r.id; body.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); tr.classList.add('sel'); showDetail(r); };
      tr.addEventListener('click', pick); tr.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') pick(); }); body.append(tr);
    }
    list.append(scrollBox(h('table', { class: 'tbl sticky-first' }, h('thead', {}, h('tr', {}, ['Component', 'Target block', 'Owner', 'Tier', 'State', 'Registration', 'Mapping rev.', 'Schema digest'].map(c => h('th', {}, c)))), body), 'Components table'));
    if (!rows.length) list.append(h('div', { class: 'empty' }, 'No component matches these filters.'));
  }
  function showDetail(r: ComponentRow) {
    clear(detail);
    detail.append(h('h3', {}, r.name), h('div', { class: 'mono fine' }, r.id),
      h('div', { class: 'stages' }, stage('Registered', r.flags.registered, 'A block is registered on the runtime-evidenced site'), stage('Schema available', r.flags.schemaAvailable, 'Its schema source is in the package'), stage('Mapping reviewed', r.flags.mappingReviewed, 'An accepted reviewed mapping exists'),
        stage('Runtime verified', r.flags.runtimeVerified, 'Accepted runtime evidence is bound to the declared revisions'), stage('Design-only', r.flags.designOnly, 'No Figma-side mapping by design'), stage('Ready', r.flags.ready, 'Registry statement only'), stage('Needs mapping', r.flags.needsMapping, 'No reviewed mapping'), stage('Blocked', r.flags.blocked, 'Reviewed mapping withheld')),
      note('warn', 'Component presence in Figma is unknown. Registry readiness is not Figma availability.'));
    if (r.blockers.length) detail.append(note('bad', h('b', {}, 'Withheld: '), r.blockers.join('; ')));
    if (r.runtimeEvidence.state === 'rejected') detail.append(note('bad', h('b', {}, 'Runtime evidence rejected: '), r.runtimeEvidence.why.join('; ') || 'declared revisions differ from the evidence', '. Historical evidence is not relabelled.'));
    detail.append(kv('Owner · effective tier', `${r.owner} · ${r.effectiveTier}`), kv('Classification', r.classification), kv('Target block', r.targetBlock), kv('Registration', `${r.registration}${r.registrationEvidence ? ' (' + r.registrationEvidence + ')' : ''}`), kv('Mapping revision', r.mappingRevision === null ? '—' : String(r.mappingRevision)), kv('Schema digest', digestEl(r.schemaDigest)),
      kv('Required children', r.requiredChildren.length ? r.requiredChildren.join(', ') : 'none'), kv('Optional children', r.optionalChildren.length ? r.optionalChildren.join(', ') : 'none'),
      kv('Preview-only properties', r.previewOnlyProperties.length ? r.previewOnlyProperties.join(', ') : 'none'));
    detail.append(capabilities(r));
    if (r.tokenDependencies.length) detail.append(h('h4', {}, 'Token dependencies'), h('ul', { class: 'deps' }, r.tokenDependencies.map(d => h('li', {}, h('code', {}, d.token), ' ', d.type ? chip(d.type) : null, ' ', chip(d.status, d.status === 'present' ? 'good' : d.status === 'missing' ? 'bad' : 'muted'), d.role ? h('div', { class: 'fine' }, `${d.role}${d.scope ? ' · ' + d.scope : ''}`) : null))));
    else detail.append(kv('Token dependencies', 'none declared'));
    if (r.properties.length) detail.append(h('h4', {}, 'Properties'), scrollBox(h('table', { class: 'tbl compact', 'data-testid': 'property-table' }, h('thead', {}, h('tr', {}, ['Property', 'Type', 'Source (reviewed mapping)', 'Values', 'Notes'].map(c => h('th', {}, c)))),
      h('tbody', {}, r.properties.map(p => h('tr', { dataset: { property: p.id } }, h('td', { class: 'mono' }, p.id), h('td', {}, p.type), h('td', {}, sourceCell(p, r)), h('td', { class: 'wrap' }, p.values?.join(', ') ?? '—'), h('td', {}, [p.required ? chip('required') : null, p.previewOnly ? chip('preview-only', 'warn') : null, p.unsupported ? chip('unsupported', 'bad') : null]))))), 'Component properties'));
    if (r.slots.length) detail.append(h('h4', {}, 'Slots'), h('ul', {}, r.slots.map(s => h('li', {}, h('code', {}, s.id), ` min ${s.min ?? '—'} · max ${s.max ?? '∞'} · ${s.allowed.join(', ') || 'no listed children'}`))));
  }
  root.append(list, detail); renderList(); if (f.selected) { const r = inv.rows.find(x => x.id === f.selected); if (r) showDetail(r); }
  void rerender; return root;
}

// ---------------------------------------------------------------------------------------------------------------- diagnostics
export function download(name: string, text: string) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove();
}
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* the iframe may forbid it */ }
  const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
}
const CTX_LABEL: Record<FindingContext, string> = { loaded: 'Loaded packages (earlier selection)', newer: 'Comparison selection (newer)', all: 'Both selections' };
/** Which diagnostics context shows the problem that blocked a plan. Never hides the other side: 'all' labels every finding with its selection. */
export function contextForBlock(plan: Plan | null): FindingContext {
  const sides = plan?.blocked?.sides ?? [];
  const newer = sides.some(x => x.side === 'newer'), loaded = sides.some(x => x.side !== 'newer');
  return newer && loaded ? 'all' : newer ? 'newer' : 'loaded';
}
export function diagnostics(rerender: Rerender): HTMLElement {
  const r = state.result; const nr = state.newerResult; const f = state.findingFilter;
  if (!nr && f.selection !== 'loaded') f.selection = 'loaded';
  const report = () => reportText(r, state.plan, nr);
  const root = h('div', { class: 'view' }, h('div', { class: 'row between' }, h('h1', {}, 'Validation and diagnostics'),
    h('div', { class: 'row' }, h('button', { class: 'btn', 'data-testid': 'copy-report', onclick: async (e: Event) => { const ok = await copyText(report()); (e.target as HTMLElement).textContent = ok ? 'Copied' : 'Copy failed — use Download'; } }, 'Copy report'),
      h('button', { class: 'btn primary', 'data-testid': 'download-report', onclick: () => download('timberland-validation-report.json', report()) }, 'Download report'))));
  if (nr) {
    root.append(h('div', { class: 'ctx', role: 'group', 'aria-label': 'Which selection to show', dataset: { testid: 'diag-context' } }, (['loaded', 'newer', 'all'] as FindingContext[]).map(c =>
      h('button', { class: 'btn', 'aria-pressed': String(f.selection === c), 'data-testid': `ctx-${c}`, onclick: () => { f.selection = c; rerender('all'); } },
        CTX_LABEL[c] + (c === 'loaded' ? ` · ${plural(r.errors, 'error')}` : c === 'newer' ? ` · ${plural(nr.errors, 'error')}` : `` )))));
  }
  const ctx: FindingContext = nr ? f.selection : 'loaded';
  const shown = ctx === 'loaded' ? [r] : ctx === 'newer' ? [nr!] : [r, nr!];
  const sum = (k: 'errors' | 'warnings') => shown.reduce((n, x) => n + x[k], 0);
  const pkgStat = (x: SessionResult_, slot: 'tokens' | 'components') => x[slot].present ? (x[slot].accepted ? 'accepted' : 'rejected') : '—';
  const slotTone = (x: SessionResult_, slot: 'tokens' | 'components') => !x[slot].present ? '' : x[slot].accepted ? 'good' : 'bad';
  const pkgTone = (x: SessionResult_) => (['tokens', 'components'] as const).some(s => slotTone(x, s) === 'bad') ? 'bad' : (['tokens', 'components'] as const).every(s => slotTone(x, s) === 'good') ? 'good' : '';
  root.append(h('div', { class: 'fine', dataset: { testid: 'diag-scope' } }, `Showing: ${CTX_LABEL[ctx]}.`, nr ? ' Each finding belongs to exactly one selection; nothing is counted twice.' : ''));
  if (ctx === 'all') {
    root.append(statGrid([stat('Errors', sum('errors'), `${r.errors} loaded + ${nr!.errors} newer`, flag(sum('errors'), 'bad')), stat('Warnings', sum('warnings'), `${r.warnings} loaded + ${nr!.warnings} newer`, flag(sum('warnings'), 'warn')),
      stat('Loaded packages', `${pkgStat(r, 'tokens')} / ${pkgStat(r, 'components')}`, 'tokens / components', pkgTone(r)), stat('Newer selection', `${pkgStat(nr!, 'tokens')} / ${pkgStat(nr!, 'components')}`, 'tokens / components', pkgTone(nr!))], 'small'));
  } else {
    const x = shown[0];
    root.append(statGrid([stat('Errors', x.errors, '', flag(x.errors, 'bad')), stat('Warnings', x.warnings, '', flag(x.warnings, 'warn')), stat('Token package', pkgStat(x, 'tokens'), '', slotTone(x, 'tokens')), stat('Component package', pkgStat(x, 'components'), '', slotTone(x, 'components'))], 'small'));
  }
  root.append(h('p', { class: 'fine' }, 'The report holds findings, identities and counts only: no file contents and no file-system paths. It always covers every selection, whichever one is shown here.'));
  const q = h('input', { type: 'search', placeholder: 'Search code, subject, path…', value: f.q, 'aria-label': 'Search findings', 'data-testid': 'finding-search' });
  const sev = h('select', { 'aria-label': 'Severity', 'data-testid': 'finding-severity' }, h('option', { value: '' }, 'All severities'), h('option', { value: 'error', selected: f.severity === 'error' }, 'Errors'), h('option', { value: 'warning', selected: f.severity === 'warning' }, 'Warnings'));
  const sl = h('select', { 'aria-label': 'Package', 'data-testid': 'finding-slot' }, h('option', { value: '' }, 'All packages'), ...['tokens', 'components', 'session'].map(v => h('option', { value: v, selected: f.slot === v }, v)));
  const list = h('div', { class: 'findings', 'data-testid': 'findings' });
  const all: { x: Finding; sel: 'loaded' | 'newer' }[] = [];
  if (ctx !== 'newer') for (const x of r.findings) all.push({ x, sel: 'loaded' });
  if (ctx !== 'loaded' && nr) for (const x of nr.findings) all.push({ x, sel: 'newer' });
  const draw = () => {
    f.q = q.value; f.severity = sev.value; f.slot = sl.value; clear(list);
    const rows = all.filter(({ x }) => (!f.severity || x.severity === f.severity) && (!f.slot || x.slot === f.slot) && (!f.q || (x.code + ' ' + x.subject + ' ' + x.path).toLowerCase().includes(f.q.toLowerCase())));
    const any = shown.some(x => x.tokens.present || x.components.present);
    if (!rows.length) list.append(h('div', { class: 'empty' }, all.length ? 'No finding matches these filters.' : any ? `No findings: ${ctx === 'newer' ? 'the comparison selection' : ctx === 'all' ? 'neither selection' : 'the loaded packages'} raised no errors or warnings.` : 'Nothing to report yet. Load a package first.'));
    for (const { x, sel } of rows.slice(0, 300)) list.append(h('div', { class: `finding ${x.severity}`, dataset: { selection: sel } }, h('div', { class: 'row' }, chip(x.severity, x.severity === 'error' ? 'bad' : 'warn'), h('code', {}, x.code), chip(x.slot), nr ? h('span', { class: `tag ${sel}` }, sel === 'newer' ? 'Newer selection' : 'Loaded packages') : null), h('div', {}, h('b', {}, x.title)),
      h('div', { class: 'fine' }, x.explanation), (x.subject || x.path) && h('div', { class: 'mono fine id' }, [x.subject, x.path].filter(Boolean).join('  ')), h('div', { class: 'action' }, '→ ', x.action)));
    if (rows.length > 300) list.append(h('div', { class: 'fine' }, `${rows.length - 300} more not shown; the downloaded report lists all.`));
  };
  [q, sev, sl].forEach(e => e.addEventListener(e === q ? 'input' : 'change', draw));
  root.append(h('div', { class: 'filters' }, q, sev, sl), list); draw(); return root;
}

// ---------------------------------------------------------------------------------------------------------------- change preview
function syntheticDestination(kind: string): DestinationInventory {
  const inv = state.result;
  const toks: NonNullable<DestinationInventory['tokens']> = {}; const comps: NonNullable<DestinationInventory['components']> = {};
  if (kind !== 'empty') {
    for (const t of inv.tokenInventory?.rows ?? []) if (t.supported) toks[t.id] = { type: t.type, value: t.value };
    for (const c of inv.componentInventory?.rows ?? []) if (c.state === 'ready') comps[c.id] = { schemaDigest: c.schemaDigest, mappingRevision: c.mappingRevision ?? undefined };
  }
  if (kind === 'drifted') { const ids = Object.keys(toks).sort(); if (ids[0]) toks[ids[0]] = { ...toks[ids[0]], value: toks[ids[0]].value + ' (drift)' }; if (ids[1]) toks[ids[1]] = { type: 'string', value: 'x' }; delete toks[ids[2] ?? '']; toks['legacy.only-in-destination'] = { type: 'string', value: 'x' }; }
  return { synthetic: true, label: kind === 'empty' ? 'Synthetic: empty file' : kind === 'matching' ? 'Synthetic: already matches this export' : 'Synthetic: drifted file', tokens: toks, components: comps };
}
/** A comparison input: one status line, native chooser, folder chooser and removal. The two native <input>s stay hidden; the buttons carry the focus and the label. */
function compareSlot(slot: 'tokens' | 'components', label: string, draw: () => void): HTMLElement {
  const files = state.newer[slot].length; const sl = state.newerResult?.[slot];
  const input = h('input', { type: 'file', multiple: true, accept: '.json,application/json', hidden: true, 'data-testid': `newer-${slot}`, 'aria-label': `${label}: choose files` });
  const dirInput = h('input', { type: 'file', webkitdirectory: true, hidden: true, 'data-testid': `newerdir-${slot}`, 'aria-label': `${label}: choose a folder` });
  const load = async (fs: File[], dropRoot: boolean) => { const key = 'newer-' + slot; const tok = beginRead(key); const { entries } = await readFiles(fs, dropRoot); if (readIsCurrent(key, tok)) setNewer(slot, entries); draw(); };
  input.addEventListener('change', () => { void load([...(input.files ?? [])], false); input.value = ''; });
  dirInput.addEventListener('change', () => { void load([...(dirInput.files ?? [])], true); dirInput.value = ''; });
  return h('div', { class: 'card', dataset: { slot: `newer-${slot}` } }, h('b', {}, label),
    selectionStatus(`newer-${slot}`, files, sl?.present ? (sl.accepted ? 'accepted' : 'rejected') : null),
    h('div', { class: 'row' }, h('button', { class: 'btn', 'data-testid': `choose-newer-${slot}`, onclick: () => input.click() }, files ? 'Replace files…' : 'Choose files…'), h('button', { class: 'btn', onclick: () => dirInput.click() }, 'Choose folder…'),
      files > 0 && h('button', { class: 'btn ghost', 'data-testid': `remove-newer-${slot}`, onclick: () => { setNewer(slot, []); draw(); } }, 'Remove'), input, dirInput));
}
export function preview(rerender: Rerender): HTMLElement {
  const root = h('div', { class: 'view' }, h('h1', {}, 'Change preview'));
  root.append(note('info', h('b', {}, 'Read-only developer preview. '), 'Apply is unavailable: this version cannot change a Figma document and does not inspect the current one. A plan describes what a future version would need and states what it is based on.'));
  if (state.result.compatibility === 'empty') { root.append(emptyState('preview')); return root; }
  const modes: [string, string][] = [['none', 'No destination evidence (default)'], ['empty', 'Simulate: empty synthetic file'], ['matching', 'Simulate: synthetic file that already matches'], ['drifted', 'Simulate: synthetic drifted file'], ['compare', 'Compare with a newer export']];
  const sel = h('select', { 'data-testid': 'plan-mode', 'aria-label': 'Basis of the plan' }, modes.map(([v, l]) => h('option', { value: v, selected: state.planMode === v }, l)));
  const out = h('div', { 'data-testid': 'plan-out' });
  const draw = () => {
    clear(out); const mode = sel.value; state.planMode = mode; let plan: Plan | null = null; const newerSession = state.newerResult;
    if (mode === 'none') plan = planApplication(state.result);
    else if (mode === 'compare') {
      out.append(h('div', { class: 'grid two' }, compareSlot('tokens', 'Newer token export', draw), compareSlot('components', 'Newer component registry', draw)));
      if (newerSession) { plan = compareExports(state.result, newerSession); out.append(h('div', { class: 'row' }, h('button', { class: 'btn ghost', 'data-testid': 'clear-newer', onclick: () => { clearNewer(); draw(); } }, 'Clear comparison selection'))); }
      else out.append(note('info', 'Choose the newer export. The packages on the Packages tab are treated as the earlier version.'));
    } else plan = planApplication(state.result, syntheticDestination(mode));
    state.plan = plan; if (!plan) return;
    if (plan.state === 'blocked') {
      out.append(h('div', { class: 'note bad', 'data-testid': 'plan-blocked' }, h('div', {}, h('b', {}, plan.banner)),
        h('div', {}, h('a', { href: '#', 'data-testid': 'goto-diagnostics', onclick: (e: Event) => { e.preventDefault(); const f = state.findingFilter; f.q = ''; f.severity = ''; f.slot = ''; f.selection = contextForBlock(plan); state.tab = 'diagnostics'; rerender('all'); } }, 'Open Diagnostics'))));
      const failing: [string, SessionResult_][] = [];
      if (plan.blocked?.sides.some(x => x.side === 'earlier' || x.side === 'selection')) failing.push([mode === 'compare' ? 'Earlier selection (loaded packages)' : 'Selected packages', state.result]);
      if (plan.blocked?.sides.some(x => x.side === 'newer') && newerSession) failing.push(['Newer selection', newerSession]);
      for (const [label, sess] of failing) {
        const errs = sess.findings.filter(x => x.severity === 'error').slice(0, 6);
        out.append(h('div', { class: 'card', 'data-testid': 'blocked-findings' }, h('h2', {}, `${label}: ${plural(sess.errors, 'error')}`),
          h('ul', { class: 'errs' }, errs.map(x => h('li', {}, h('b', {}, x.title), x.subject ? h('span', { class: 'muted' }, ` — ${x.subject}`) : null, h('div', { class: 'fine' }, x.action))))));
      }
      out.append(h('div', { class: 'fine' }, 'READ-ONLY · executable: no'));
      return;
    }
    out.append(note(plan.simulated ? 'warn' : 'info', plan.banner));
    for (const n of plan.notes) out.append(note('warn', n));
    out.append(statGrid((Object.keys(CLASS_LABEL) as string[]).map(c => stat(CLASS_LABEL[c], (plan!.counts as any)[c], '', flag((plan!.counts as any)[c], CLASS_TONE[c]))), 'small', 'plan-counts'));
    out.append(h('div', { class: 'fine' }, 'Plan digest ', digestEl(plan.planDigest), ' · executable: no'));
    const shown = plan.actions.filter(a => a.action !== 'unchanged' || plan!.actions.length < 80).slice(0, 400);
    if (!shown.length && plan.actions.length) { out.append(note('good', h('b', {}, 'Nothing to change. '), `All ${plan.actions.length} entries are unchanged, so no rows are listed. The counts above and the plan digest describe this result.`)); return; }
    out.append(scrollBox(h('table', { class: 'tbl compact sticky-first', 'data-testid': 'plan-table' }, h('thead', {}, h('tr', {}, ['Logical id', 'Action', 'Kind', 'Reason', 'Compatibility', 'Needs evidence'].map(c => h('th', {}, c)))),
      h('tbody', {}, shown.map(a => h('tr', {}, h('td', { class: 'mono id' }, a.logicalId), h('td', {}, chip(CLASS_LABEL[a.action], CLASS_TONE[a.action])), h('td', {}, a.kind), h('td', { class: 'wrap' }, a.reason), h('td', {}, a.compatibility), h('td', { class: 'fine wrap' }, a.requiredEvidence.join('; ') || '—'))))), 'Planned changes'));
    if (plan.actions.length > shown.length) out.append(h('div', { class: 'fine' }, `${plan.actions.length - shown.length} further rows not shown (unchanged or beyond the display limit).`));
  };
  sel.addEventListener('change', draw);
  root.append(h('div', { class: 'filters' }, h('label', {}, 'Basis ', sel), h('button', { class: 'btn', disabled: true, title: 'Unavailable in this read-only developer preview', 'data-testid': 'apply' }, 'Apply (unavailable)')), out);
  draw(); return root;
}

export function emptyState(what: Tab | 'tokens' | 'components' | 'preview'): HTMLElement {
  const r = state.result; const rejected = (what === 'tokens' && r.tokens.present && !r.tokens.accepted) || (what === 'components' && r.components.present && !r.components.accepted);
  return h('div', { class: 'empty big', 'data-testid': 'empty' }, h('b', {}, rejected ? 'The package was rejected, so nothing is listed.' : what === 'tokens' ? 'No token package loaded.' : what === 'components' ? 'No component package loaded.' : 'Nothing to preview yet.'), h('div', {}, rejected ? 'An inventory is shown only for a package that passed every check. See Diagnostics.' : 'Choose the package on the Packages tab.'));
}
