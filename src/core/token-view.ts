// Read-only inventory of an ACCEPTED token document. It restates what the export says: it never computes, merges, resolves or invents a value.
import type { Preview, TokenInventory, TokenRow } from './types';

const count = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };
const isObj = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);
const sortKeys = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

export function displayValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(', ');
  return JSON.stringify(v);
}
const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const DIM = /^(-?\d+(?:\.\d+)?)(px|rem|em)$/;
const DUR = /^(\d+(?:\.\d+)?)(ms|s)$/;
export const aliasTargetOf = (value: unknown): string | null => { const m = typeof value === 'string' ? /^\{([^{}]+)\}$/.exec(value) : null; return m ? m[1] : null; };
const safeName = (s: string) => s.replace(/["'\\;{}<>\u0000-\u001f]/g, '').trim();

export function previewOf(type: string, value: unknown, supported: boolean, aliasTarget: string | null, targetValue: unknown): Preview {
  if (!supported) return { kind: 'none', why: 'Unsupported expression: preserved verbatim, not resolved, no preview is invented.' };
  // An alias previews the value of its target ONLY when the target is in the same document; the row itself still shows the alias.
  const v = aliasTarget !== null ? targetValue : value;
  if (aliasTarget !== null && v === undefined) return { kind: 'none', why: 'Alias target is not in this document.' };
  switch (type) {
    case 'color': return typeof v === 'string' && HEX.test(v) ? { kind: 'color', css: v } : { kind: 'none', why: 'Not a hexadecimal colour value.' };
    case 'dimension': { const m = typeof v === 'string' ? DIM.exec(v) : null; if (!m) return { kind: 'none', why: 'Not a px, rem or em dimension.' }; const n = Number(m[1]); return { kind: 'dimension', px: m[2] === 'px' ? n : n * 16, text: String(v) }; }
    case 'duration': { const m = typeof v === 'string' ? DUR.exec(v) : null; if (!m) return { kind: 'none', why: 'Not a ms or s duration.' }; return { kind: 'duration', ms: m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]), text: String(v) }; }
    case 'fontFamily': { const names = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(safeName).filter(Boolean) : []; return names.length ? { kind: 'fontFamily', css: names.map(n => `"${n}"`).join(', ') } : { kind: 'none', why: 'No font family names.' }; }
    case 'fontWeight': return typeof v === 'number' ? { kind: 'fontWeight', weight: v } : { kind: 'none', why: 'Not a numeric weight.' };
    case 'number': return typeof v === 'number' ? { kind: 'number', n: v } : { kind: 'none', why: 'Not a number.' };
    case 'string': return typeof v === 'string' ? { kind: 'text', text: v } : { kind: 'none', why: 'Not a string.' };
    default: return { kind: 'none', why: `No preview defined for type ${type}.` };
  }
}

export function tokenInventory(doc: any): TokenInventory {
  const tokens: Record<string, any> = isObj(doc?.tokens) ? doc.tokens : {};
  const rows: TokenRow[] = [];
  const byType: Record<string, number> = {}, byTier: Record<string, number> = {}, byOrigin: Record<string, number> = {}, byStatus: Record<string, number> = {}, byGroup: Record<string, number> = {};
  let aliases = 0, derived = 0, unsupported = 0, unresolved = 0;
  const colorSlotValues: string[] = [];
  for (const id of Object.keys(tokens).sort()) {
    const t = tokens[id]; const x = isObj(t?.$extensions?.timberland) ? t.$extensions.timberland : {};
    const status = String(x.resolution?.status ?? 'unknown'); const origin = String(x.origin ?? 'unknown');
    const supported = status !== 'unsupported' && origin !== 'unsupported';
    const aliasTarget = origin === 'alias' ? aliasTargetOf(t.$value) : null;
    const present = aliasTarget === null ? null : Object.prototype.hasOwnProperty.call(tokens, aliasTarget);
    const row: TokenRow = {
      id, group: String(x.group ?? ''), type: String(t?.$type ?? ''), tier: String(x.tier ?? ''), origin, status, value: displayValue(t?.$value), expression: String(x.expression ?? ''),
      sourcePath: String(x.sourcePath ?? ''), aliasTarget, aliasTargetPresent: present, supported,
      preview: previewOf(String(t?.$type ?? ''), t?.$value, supported, aliasTarget, present ? tokens[aliasTarget as string].$value : undefined),
    };
    rows.push(row);
    count(byType, row.type); count(byTier, row.tier); count(byOrigin, origin); count(byStatus, status); count(byGroup, row.group);
    if (origin === 'alias') aliases++; if (origin === 'derived') derived++; if (!supported) unsupported++; if (status === 'unresolved') unresolved++;
    if (id.startsWith('color.') && origin === 'literal' && row.type === 'color') colorSlotValues.push(row.value);
  }
  const modes = Array.isArray(doc?.modes) ? doc.modes.map((m: any) => String(m.id)) : [];
  const dm = Array.isArray(doc?.modes) ? doc.modes.find((m: any) => m.default) : null;
  return { rows, total: rows.length, modes, defaultMode: dm ? String(dm.id) : null, byType: sortKeys(byType), byTier: sortKeys(byTier), byOrigin: sortKeys(byOrigin), byStatus: sortKeys(byStatus), byGroup: sortKeys(byGroup),
    colorSlots: colorSlotValues.length, distinctColorSlotValues: new Set(colorSlotValues).size, aliases, derived, unsupported, unresolved };
}
