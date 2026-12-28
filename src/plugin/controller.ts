// The plugin controller. Runs in the Figma main-thread sandbox, which exposes no DOM, fetch or timers and (per the documentation) no
// browser APIs. Package inspection happens in the UI iframe; this side only hosts the UI, reports read-only host facts and relays a
// summary notification. Every incoming message is validated before use. It holds no validators, no contract data and no write path.
import type { HostApi } from './host';
import { parseUiMessage, type HostMessage } from '../core/messages';

export const PLUGIN_VERSION = '0.1.0-dev';
export const UI_SIZE = { width: 960, height: 680, title: 'Timberland — Design System (developer preview, read-only)' };

export function createController(host: HostApi, html: string) {
  const reply = (m: HostMessage) => host.postToUI(m);
  host.showUI(html, UI_SIZE);
  host.onUIMessage(raw => {
    const p = parseUiMessage(raw);
    if (!p.ok) { reply({ type: 'host.error', code: 'message.rejected', detail: p.reason.slice(0, 200) }); return; }
    const m = p.message;
    switch (m.type) {
      case 'ui.ready': case 'ui.request-host-info': {
        let name = ''; let editor = '';
        try { name = host.documentName(); editor = host.editorType(); } catch { reply({ type: 'host.error', code: 'host.unavailable', detail: 'document facts unavailable' }); return; }
        reply({ type: 'host.info', editorType: editor.slice(0, 40), documentName: name.slice(0, 300), readOnly: true, writesEnabled: false, pluginVersion: PLUGIN_VERSION });
        return;
      }
      case 'ui.summary': host.notify(`Timberland: ${m.tokens} tokens, ${m.components} components, ${m.errors} errors, ${m.warnings} warnings (read-only)`); return;
      case 'ui.resize': host.resizeUI(m.width, m.height); return;
      case 'ui.close': host.closePlugin(); return;
    }
  });
}
