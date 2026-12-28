// The typed boundary between the plugin UI (browser iframe) and the controller (Figma main-thread sandbox). Both sides validate every incoming
// message with these functions before acting; an invalid message is dropped and answered with a `host.error`, never thrown on. Messages carry
// only small summaries: package bytes never cross this boundary, and the controller has no validators or document-writing capability.
export type UiMessage =
  | { type: 'ui.ready' }
  | { type: 'ui.request-host-info' }
  | { type: 'ui.summary'; compatibility: string; errors: number; warnings: number; tokens: number; components: number }
  | { type: 'ui.resize'; width: number; height: number }
  | { type: 'ui.close' };
export type HostMessage =
  | { type: 'host.info'; editorType: string; documentName: string; readOnly: true; writesEnabled: false; pluginVersion: string }
  | { type: 'host.error'; code: 'message.rejected' | 'host.unavailable'; detail: string };

export type Parsed<T> = { ok: true; message: T } | { ok: false; reason: string };
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const exact = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(o, k));
const intIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const COMPAT = ['empty', 'rejected', 'tokens-only', 'unverified-tokens', 'full', 'dependencies-verified-document-differs'];

export function parseUiMessage(raw: unknown): Parsed<UiMessage> {
  if (!isObj(raw) || typeof raw.type !== 'string') return { ok: false, reason: 'not a message object' };
  switch (raw.type) {
    case 'ui.ready': case 'ui.request-host-info': case 'ui.close': return exact(raw, ['type']) ? { ok: true, message: { type: raw.type } as UiMessage } : { ok: false, reason: 'unexpected fields' };
    case 'ui.summary':
      if (!exact(raw, ['type', 'compatibility', 'errors', 'warnings', 'tokens', 'components'])) return { ok: false, reason: 'unexpected or missing fields' };
      if (typeof raw.compatibility !== 'string' || !COMPAT.includes(raw.compatibility)) return { ok: false, reason: 'unknown compatibility' };
      if (!intIn(raw.errors, 0, 1e6) || !intIn(raw.warnings, 0, 1e6) || !intIn(raw.tokens, 0, 1e6) || !intIn(raw.components, 0, 1e6)) return { ok: false, reason: 'counts out of range' };
      return { ok: true, message: raw as unknown as UiMessage };
    case 'ui.resize':
      if (!exact(raw, ['type', 'width', 'height'])) return { ok: false, reason: 'unexpected or missing fields' };
      if (!intIn(raw.width, 320, 1600) || !intIn(raw.height, 240, 1200)) return { ok: false, reason: 'size out of range' };
      return { ok: true, message: raw as unknown as UiMessage };
    default: return { ok: false, reason: 'unknown message type' };
  }
}
export function parseHostMessage(raw: unknown): Parsed<HostMessage> {
  if (!isObj(raw) || typeof raw.type !== 'string') return { ok: false, reason: 'not a message object' };
  if (raw.type === 'host.info') {
    if (!exact(raw, ['type', 'editorType', 'documentName', 'readOnly', 'writesEnabled', 'pluginVersion'])) return { ok: false, reason: 'unexpected or missing fields' };
    if (typeof raw.editorType !== 'string' || raw.editorType.length > 40 || typeof raw.documentName !== 'string' || raw.documentName.length > 300 || typeof raw.pluginVersion !== 'string' || raw.pluginVersion.length > 40) return { ok: false, reason: 'bad field' };
    if (raw.readOnly !== true || raw.writesEnabled !== false) return { ok: false, reason: 'a host may not claim write capability in this phase' };
    return { ok: true, message: raw as unknown as HostMessage };
  }
  if (raw.type === 'host.error') {
    if (!exact(raw, ['type', 'code', 'detail']) || (raw.code !== 'message.rejected' && raw.code !== 'host.unavailable') || typeof raw.detail !== 'string' || raw.detail.length > 200) return { ok: false, reason: 'bad host.error' };
    return { ok: true, message: raw as unknown as HostMessage };
  }
  return { ok: false, reason: 'unknown message type' };
}
