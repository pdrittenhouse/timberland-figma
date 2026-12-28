import { statusRows, TOKEN_PACKAGE, COMPONENT_PACKAGE, shortDigest, planApplication, compareExports, reportText, evaluateSession, type ComponentRow, type DestinationInventory, type Finding, type Plan, type TokenRow } from '../core';
import { h, clear, chip } from './dom';
import { state, setSlot, clearSession, type Tab } from './state';
import { readFiles } from './files';

export type Rerender = (what?: 'all' | 'list') => void;
const CLASS_LABEL: Record<string, string> = { 'would-create': 'Would create', 'would-update': 'Would update', unchanged: 'Unchanged', conflict: 'Conflict', unsupported: 'Unsupported', blocked: 'Blocked', unverified: 'Unverified' };
const COMPAT_LABEL: Record<string, string> = { empty: 'No package loaded', rejected: 'Rejected', 'tokens-only': 'Token package only', 'unverified-tokens': 'Components accepted — tokens unverified', full: 'Compatible (exact token document)', 'dependencies-verified-document-differs': 'Compatible — token document differs' };
const COMPAT_KIND: Record<string, string> = { empty: 'muted', rejected: 'bad', 'tokens-only': 'info', 'unverified-tokens': 'warn', full: 'good', 'dependencies-verified-document-differs': 'warn' };
const STATE_LABEL: Record<string, string> = { ready: 'Ready', 'design-only': 'Design-only', blocked: 'Blocked', 'needs-mapping': 'Needs mapping' };
const STATE_KIND: Record<string, string> = { ready: 'good', 'design-only': 'muted', blocked: 'bad', 'needs-mapping': 'warn' };

const stat = (label: string, value: string | number, sub = '') => h('div', { class: 'stat' }, h('div', { class: 'stat-v' }, String(value)), h('div', { class: 'stat-l' }, label), sub && h('div', { class: 'stat-s' }, sub));
const kv = (k: string, v: string | Node | null | undefined) => h('div', { class: 'kv' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v ?? '—'));
const digestEl = (d: string | null | undefined) => d ? h('code', { class: 'digest', title: d }, shortDigest(d)) : h('span', { class: 'muted' }, 'not available');
const note = (kind: string, ...c: any[]) => h('div', { class: `note ${kind}` }, ...c);

// ---------------------------------------------------------------------------------------------------------------- overview
export function overview(): HTMLElement {
  const r = state.result; const id = r.identity;
  const root = h('div', { class: 'view' });
  root.append(h('div', { class: 'hero' },
    h('div', {}, h('h1', {}, 'Timberland Design System'), h('p', { class: 'lead' }, 'A standalone, offline tool. It reads project exports from files you choose and reports whether they can be trusted. It cannot change this Figma document.')),
    h('div', { class: 'hero-status' }, chip('READ-ONLY', 'good big'), chip(COMPAT_LABEL[r.compatibility], COMPAT_KIND[r.compatibility] + ' big'))));
  if (!r.tokens.present && !r.components.present) root.append(note('info', h('b', {}, 'Nothing loaded yet. '), 'Open the ', h('a', { href: '#', dataset: { goto: 'packages' } }, 'Packages'), ' tab and choose a token export and a component registry produced by the framework exporters.'));
  else root.append(note(COMPAT_KIND[r.compatibility], r.compatibilityNote));
  root.append(h('div', { class: 'card status-panel', dataset: { testid: 'status-panel' } }, h('h2', {}, 'Status'),
    h('p', { class: 'fine' }, 'Six separate questions. Stale evidence is not invalid token data, and "ready" is not "exists in Figma".'),
    statusRows(r).map(x => h('div', { class: 'status-row', dataset: { status: x.id, kind: x.kind } }, h('div', { class: 'status-label' }, x.label), h('div', {}, chip(x.value, x.kind), h('div', { class: 'fine' }, x.detail))))));
  root.append(h('div', { class: 'grid stats' },
    stat('Errors', r.errors), stat('Warnings', r.warnings), stat('Tokens', r.tokenInventory?.total ?? '—'), stat('Components', r.componentInventory?.total ?? '—'),
    stat('Ready', r.componentInventory?.counts.ready ?? '—', 'registry statement'), stat('Unsupported tokens', r.tokenInventory?.unsupported ?? '—')));
  root.append(h('div', { class: 'card' }, h('h2', {}, 'Loaded project identity'),
    kv('Token package (file digests)', digestEl(id.tokenPackageDigest)), kv('Token document digest', digestEl(id.tokenDocumentDigest)), kv('Token content digest', digestEl(id.tokenContentDigest)),
    kv('Component package (file digests)', digestEl(id.componentPackageDigest)), kv('Components digest', digestEl(id.componentsDigest)),
    kv('Export release', id.release), kv('Exporter', id.exporter),
    kv('Export revisions (declared by the exporter caller)', id.exportRevisions.length ? h('div', {}, id.exportRevisions.map(x => h('div', {}, h('b', {}, x.id), ' ', h('code', { title: x.revision }, x.revision.slice(0, 12))))) : null),
    h('p', { class: 'fine' }, 'Digests are recomputed here from the bytes you chose; they are not read back from the package. Revisions are declarations by whoever ran the exporter, not authentication.')));
  root.append(h('div', { class: 'card' }, h('h2', {}, 'This session'),
    kv('Host', state.host ? `${state.host.editorType} · ${state.host.documentName} · plugin ${state.host.pluginVersion}` : state.hostError ?? 'Not connected (running outside Figma)'),
    kv('Document access', 'Read-only. This version has no operation that creates, changes or deletes anything in a Figma document.'),
    kv('Network', 'None. The page forbids connections; packages are read from files you choose.')));
  return root;
}

// ---------------------------------------------------------------------------------------------------------------- packages
function slotCard(slot: 'tokens' | 'components', title: string, spec: { members: readonly string[]; exporterName: string }, rerender: Rerender): HTMLElement {
  const s = state.result[slot];
  const input = h('input', { type: 'file', multiple: true, accept: '.json,application/json', hidden: true, 'data-testid': `file-${slot}` });
  const dirInput = h('input', { type: 'file', webkitdirectory: true, hidden: true, 'data-testid': `dir-${slot}` });
  const load = async (files: File[], dropRoot: boolean) => {
    state.busy = true; rerender('all');
    const { entries } = await readFiles(files, dropRoot);
    state.busy = false; setSlot(slot, entries); rerender('all');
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
    s.present && h('div', { class: 'mini' }, `${s.errors} errors · ${s.warnings} warnings`),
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
  root.append(h('div', { class: 'grid stats small' }, stat('Tokens', inv.total), stat('Colour slots', inv.colorSlots, `${inv.distinctColorSlotValues} distinct values`), stat('Aliases', inv.aliases), stat('Derived', inv.derived), stat('Unsupported', inv.unsupported), stat('Unresolved', inv.unresolved)));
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
    const table = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Token', 'Group', 'Type', 'Value', 'Tier', 'Origin', 'Status', 'Alias target', 'Preview'].map(c => h('th', {}, c)))));
    const body = h('tbody', {});
    for (const r of rows.slice(0, f.limit)) {
      const tr = h('tr', { class: (f.selected === r.id ? 'sel ' : '') + (r.supported ? '' : 'unsup'), dataset: { id: r.id }, tabindex: '0' },
        h('td', { class: 'mono' }, r.id), h('td', {}, r.group), h('td', {}, r.type), h('td', { class: 'mono val', title: r.value }, r.value), h('td', {}, r.tier), h('td', {}, r.origin),
        h('td', {}, chip(r.supported ? r.status : 'unsupported', r.supported ? (r.status === 'resolved' ? 'good' : 'warn') : 'bad')),
        h('td', { class: 'mono' }, r.aliasTarget ? h('span', {}, r.aliasTarget, r.aliasTargetPresent === false ? chip('missing', 'bad') : null) : '—'), h('td', {}, previewEl(r)));
      const pick = () => { f.selected = r.id; showDetail(r); body.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); tr.classList.add('sel'); };
      tr.addEventListener('click', pick); tr.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') pick(); });
      body.append(tr);
    }
    table.append(body); list.append(h('div', { class: 'scroll' }, table));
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
function stage(label: string, on: boolean, hint: string) { return h('span', { class: `stage ${on ? 'on' : 'off'}`, title: hint }, on ? '✓ ' : '– ', label); }
export function components(rerender: Rerender): HTMLElement {
  const inv = state.result.componentInventory; const f = state.componentFilter;
  const root = h('div', { class: 'view' }, h('h1', {}, 'Components'));
  if (!inv) { root.append(emptyState('components')); return root; }
  root.append(note('warn', h('b', {}, 'Registry readiness is a WordPress statement. '), 'It says a block has a reviewed mapping and runtime evidence in the framework. It does not mean a component exists in any Figma document: none has been created.'));
  root.append(note(inv.counts.ready ? 'info' : 'bad', inv.evidenceNote));
  root.append(h('div', { class: 'grid stats small' }, stat('Components', inv.total), stat('Ready', inv.counts.ready), stat('Design-only', inv.counts['design-only']), stat('Blocked', inv.counts.blocked), stat('Needs mapping', inv.counts['needs-mapping'])));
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
      const tr = h('tr', { class: f.selected === r.id ? 'sel' : '', dataset: { id: r.id }, tabindex: '0' }, h('td', {}, h('b', {}, r.name), h('div', { class: 'mono fine' }, r.id)), h('td', { class: 'mono' }, r.targetBlock), h('td', {}, r.owner), h('td', {}, r.effectiveTier),
        h('td', {}, chip(STATE_LABEL[r.state], STATE_KIND[r.state])), h('td', {}, r.registration), h('td', {}, r.mappingRevision ?? '—'), h('td', {}, digestEl(r.schemaDigest)));
      const pick = () => { f.selected = r.id; body.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); tr.classList.add('sel'); showDetail(r); };
      tr.addEventListener('click', pick); tr.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter') pick(); }); body.append(tr);
    }
    list.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Component', 'Target block', 'Owner', 'Tier', 'State', 'Registration', 'Mapping rev.', 'Schema digest'].map(c => h('th', {}, c)))), body)));
    if (!rows.length) list.append(h('div', { class: 'empty' }, 'No component matches these filters.'));
  }
  function showDetail(r: ComponentRow) {
    clear(detail);
    detail.append(h('h3', {}, r.name), h('div', { class: 'mono fine' }, r.id),
      h('div', { class: 'stages' }, stage('Registered', r.flags.registered, 'A block is registered on the runtime-evidenced site'), stage('Schema available', r.flags.schemaAvailable, 'Its schema source is in the package'), stage('Mapping reviewed', r.flags.mappingReviewed, 'An accepted reviewed mapping exists'),
        stage('Runtime verified', r.flags.runtimeVerified, 'Accepted runtime evidence is bound to the declared revisions'), stage('Design-only', r.flags.designOnly, 'No Figma-side mapping by design'), stage('Ready', r.flags.ready, 'Registry statement only'), stage('Needs mapping', r.flags.needsMapping, 'No reviewed mapping'), stage('Blocked', r.flags.blocked, 'Reviewed mapping withheld')),
      note('warn', 'Not implied: a Figma component for this block. Registry readiness is not Figma availability.'));
    if (r.blockers.length) detail.append(note('bad', h('b', {}, 'Withheld: '), r.blockers.join('; ')));
    if (r.runtimeEvidence.state === 'rejected') detail.append(note('bad', h('b', {}, 'Runtime evidence rejected: '), r.runtimeEvidence.why.join('; ') || 'declared revisions differ from the evidence', '. Historical evidence is not relabelled.'));
    detail.append(kv('Owner · effective tier', `${r.owner} · ${r.effectiveTier}`), kv('Classification', r.classification), kv('Target block', r.targetBlock), kv('Registration', `${r.registration}${r.registrationEvidence ? ' (' + r.registrationEvidence + ')' : ''}`), kv('Mapping revision', r.mappingRevision === null ? '—' : String(r.mappingRevision)), kv('Schema digest', digestEl(r.schemaDigest)),
      kv('Required children', r.requiredChildren.length ? r.requiredChildren.join(', ') : 'none'), kv('Optional children', r.optionalChildren.length ? r.optionalChildren.join(', ') : 'none'),
      kv('Unsupported capabilities', r.unsupportedCapabilities.length ? r.unsupportedCapabilities.join(', ') : 'none'), kv('Preview-only properties', r.previewOnlyProperties.length ? r.previewOnlyProperties.join(', ') : 'none'));
    if (r.tokenDependencies.length) detail.append(h('h4', {}, 'Token dependencies'), h('ul', { class: 'deps' }, r.tokenDependencies.map(d => h('li', {}, h('code', {}, d.token), ' ', d.type ? chip(d.type) : null, ' ', chip(d.status, d.status === 'present' ? 'good' : d.status === 'missing' ? 'bad' : 'muted'), d.role ? h('div', { class: 'fine' }, `${d.role}${d.scope ? ' · ' + d.scope : ''}`) : null))));
    else detail.append(kv('Token dependencies', 'none declared'));
    if (r.properties.length) detail.append(h('h4', {}, 'Properties'), h('table', { class: 'tbl compact' }, h('thead', {}, h('tr', {}, ['Property', 'Type', 'Source field', 'Values', 'Notes'].map(c => h('th', {}, c)))),
      h('tbody', {}, r.properties.map(p => h('tr', {}, h('td', { class: 'mono' }, p.id), h('td', {}, p.type), h('td', { class: 'mono' }, p.field ?? '—'), h('td', {}, p.values?.join(', ') ?? '—'), h('td', {}, [p.required ? chip('required') : null, p.previewOnly ? chip('preview-only', 'warn') : null, p.unsupported ? chip('unsupported', 'bad') : null]))))));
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
export function diagnostics(rerender: Rerender): HTMLElement {
  const r = state.result; const f = state.findingFilter;
  const root = h('div', { class: 'view' }, h('div', { class: 'row between' }, h('h1', {}, 'Validation and diagnostics'),
    h('div', { class: 'row' }, h('button', { class: 'btn', 'data-testid': 'copy-report', onclick: async (e: Event) => { const ok = await copyText(reportText(r, state.plan)); (e.target as HTMLElement).textContent = ok ? 'Copied' : 'Copy failed — use Download'; } }, 'Copy report'),
      h('button', { class: 'btn primary', 'data-testid': 'download-report', onclick: () => download('timberland-validation-report.json', reportText(r, state.plan)) }, 'Download report'))));
  root.append(h('div', { class: 'grid stats small' }, stat('Errors', r.errors), stat('Warnings', r.warnings), stat('Token package', r.tokens.present ? (r.tokens.accepted ? 'accepted' : 'rejected') : '—'), stat('Component package', r.components.present ? (r.components.accepted ? 'accepted' : 'rejected') : '—')));
  root.append(h('p', { class: 'fine' }, 'The report holds findings, identities and counts only: no file contents and no file-system paths.'));
  const q = h('input', { type: 'search', placeholder: 'Search code, subject, path…', value: f.q, 'data-testid': 'finding-search' });
  const sev = h('select', {}, h('option', { value: '' }, 'All severities'), h('option', { value: 'error', selected: f.severity === 'error' }, 'Errors'), h('option', { value: 'warning', selected: f.severity === 'warning' }, 'Warnings'));
  const sl = h('select', {}, h('option', { value: '' }, 'All packages'), ...['tokens', 'components', 'session'].map(s => h('option', { value: s, selected: f.slot === s }, s)));
  const list = h('div', { class: 'findings', 'data-testid': 'findings' });
  const draw = () => {
    f.q = q.value; f.severity = sev.value; f.slot = sl.value; clear(list);
    const rows = r.findings.filter((x: Finding) => (!f.severity || x.severity === f.severity) && (!f.slot || x.slot === f.slot) && (!f.q || (x.code + ' ' + x.subject + ' ' + x.path).toLowerCase().includes(f.q.toLowerCase())));
    if (!rows.length) list.append(h('div', { class: 'empty' }, r.findings.length ? 'No finding matches these filters.' : (r.tokens.present || r.components.present) ? 'No findings: the loaded packages raised no errors or warnings.' : 'Nothing to report yet. Load a package first.'));
    for (const x of rows.slice(0, 300)) list.append(h('div', { class: `finding ${x.severity}` }, h('div', { class: 'row' }, chip(x.severity, x.severity === 'error' ? 'bad' : 'warn'), h('code', {}, x.code), chip(x.slot)), h('div', {}, h('b', {}, x.title)),
      h('div', { class: 'fine' }, x.explanation), (x.subject || x.path) && h('div', { class: 'mono fine' }, [x.subject, x.path].filter(Boolean).join('  ')), h('div', { class: 'action' }, '→ ', x.action)));
    if (rows.length > 300) list.append(h('div', { class: 'fine' }, `${rows.length - 300} more not shown; the downloaded report lists all.`));
  };
  [q, sev, sl].forEach(e => e.addEventListener(e === q ? 'input' : 'change', draw));
  root.append(h('div', { class: 'filters' }, q, sev, sl), list); draw(); void rerender; return root;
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
export function preview(rerender: Rerender): HTMLElement {
  const root = h('div', { class: 'view' }, h('h1', {}, 'Change preview'));
  root.append(note('info', h('b', {}, 'Dry run only. '), 'This phase cannot modify a Figma document: there is no Apply. Plans describe what a future version would need, and every plan states what it is based on.'));
  if (state.result.compatibility === 'empty') { root.append(emptyState('preview')); return root; }
  const modes: [string, string][] = [['none', 'No destination evidence (default)'], ['empty', 'Simulate: empty synthetic file'], ['matching', 'Simulate: synthetic file that already matches'], ['drifted', 'Simulate: synthetic drifted file'], ['compare', 'Compare with a newer export']];
  const sel = h('select', { 'data-testid': 'plan-mode' }, modes.map(([v, l]) => h('option', { value: v, selected: state.planMode === v }, l)));
  const out = h('div', { 'data-testid': 'plan-out' });
  const draw = () => {
    clear(out); const mode = sel.value; state.planMode = mode; let plan: Plan | null = null; let newerSession: ReturnType<typeof evaluateSession> | null = null;
    if (mode === 'none') plan = planApplication(state.result);
    else if (mode === 'compare') {
      const slotRow = (slot: 'tokens' | 'components', label: string) => { const inp = h('input', { type: 'file', multiple: true, accept: '.json', 'data-testid': `newer-${slot}` }); inp.addEventListener('change', async () => { const { entries } = await readFiles([...(inp.files ?? [])], false); state.newer = { ...state.newer, [slot]: entries }; draw(); }); return h('label', { class: 'chk' }, label + ' ', inp, ' ', state.newer[slot].length ? `${state.newer[slot].length} files` : ''); };
      out.append(h('div', { class: 'filters' }, slotRow('tokens', 'Newer token export'), slotRow('components', 'Newer component registry')));
      if (state.newer.tokens.length || state.newer.components.length) { newerSession = evaluateSession(state.newer); plan = compareExports(state.result, newerSession); }
      else out.append(note('info', 'Choose the newer export. The currently loaded packages are treated as the earlier version.'));
    } else plan = planApplication(state.result, syntheticDestination(mode));
    state.plan = plan; if (!plan) return;
    if (plan.state === 'blocked') {
      out.append(h('div', { class: 'note bad', 'data-testid': 'plan-blocked' }, h('b', {}, plan.blocked?.reason === 'nothing-to-compare' ? 'Comparison blocked: nothing comparable. ' : 'Blocked: a package was rejected. '), plan.banner,
        h('div', { class: 'fine' }, 'No change is proposed and nothing is inferred as created, updated or removed. This is an input problem, not an empty destination. Diagnostics keep the findings; the preview shows nothing until the package is corrected.'),
        h('div', {}, h('a', { href: '#', 'data-testid': 'goto-diagnostics', onclick: (e: Event) => { e.preventDefault(); state.tab = 'diagnostics'; rerender('all'); } }, 'Open Diagnostics'))));
      const failing: [string, typeof state.result][] = [];
      if (plan.blocked?.sides.some(x => x.side === 'earlier' || x.side === 'selection')) failing.push([mode === 'compare' ? 'Earlier selection (loaded packages)' : 'Selected packages', state.result]);
      if (plan.blocked?.sides.some(x => x.side === 'newer') && newerSession) failing.push(['Newer selection', newerSession]);
      for (const [label, sess] of failing) {
        const errs = sess.findings.filter(f => f.severity === 'error').slice(0, 6);
        out.append(h('div', { class: 'card', 'data-testid': 'blocked-findings' }, h('h2', {}, `${label}: ${sess.errors} error${sess.errors === 1 ? '' : 's'}`),
          h('ul', { class: 'errs' }, errs.map(f => h('li', {}, h('b', {}, f.title), f.subject ? h('span', { class: 'muted' }, ` — ${f.subject}`) : null, h('div', { class: 'fine' }, f.action))))));
      }
      out.append(h('div', { class: 'fine' }, 'READ-ONLY · executable: no'));
      return;
    }
    out.append(note(plan.simulated ? 'warn' : 'info', h('b', {}, plan.simulated ? 'SIMULATED. ' : 'No destination. '), plan.banner));
    for (const n of plan.notes) out.append(note('warn', n));
    out.append(h('div', { class: 'grid stats small', 'data-testid': 'plan-counts' }, (Object.keys(CLASS_LABEL) as string[]).map(c => stat(CLASS_LABEL[c], (plan!.counts as any)[c]))));
    out.append(h('div', { class: 'fine' }, 'Plan digest ', digestEl(plan.planDigest), ' · executable: no'));
    const shown = plan.actions.filter(a => a.action !== 'unchanged' || plan!.actions.length < 80).slice(0, 400);
    out.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl compact', 'data-testid': 'plan-table' }, h('thead', {}, h('tr', {}, ['Action', 'Kind', 'Logical id', 'Reason', 'Compatibility', 'Needs evidence'].map(c => h('th', {}, c)))),
      h('tbody', {}, shown.map(a => h('tr', {}, h('td', {}, chip(CLASS_LABEL[a.action], a.action === 'would-create' || a.action === 'would-update' ? 'info' : a.action === 'unchanged' ? 'good' : a.action === 'unverified' ? 'muted' : 'bad')), h('td', {}, a.kind), h('td', { class: 'mono' }, a.logicalId), h('td', {}, a.reason), h('td', {}, a.compatibility), h('td', { class: 'fine' }, a.requiredEvidence.join('; ') || '—')))))));
    if (plan.actions.length > shown.length) out.append(h('div', { class: 'fine' }, `${plan.actions.length - shown.length} further rows not shown (unchanged or beyond the display limit).`));
  };
  sel.addEventListener('change', draw);
  root.append(h('div', { class: 'filters' }, h('label', {}, 'Basis ', sel), h('button', { class: 'btn', disabled: true, title: 'This version is read-only', 'data-testid': 'apply' }, 'Apply — not available (read-only)')), out);
  draw(); return root;
}

export function emptyState(what: Tab | 'tokens' | 'components' | 'preview'): HTMLElement {
  const r = state.result; const rejected = (what === 'tokens' && r.tokens.present && !r.tokens.accepted) || (what === 'components' && r.components.present && !r.components.accepted);
  return h('div', { class: 'empty big', 'data-testid': 'empty' }, h('b', {}, rejected ? 'The package was rejected, so nothing is listed.' : what === 'tokens' ? 'No token package loaded.' : what === 'components' ? 'No component package loaded.' : 'Nothing to preview yet.'), h('div', {}, rejected ? 'An inventory is shown only for a package that passed every check. See Diagnostics.' : 'Choose the package on the Packages tab.'));
}
