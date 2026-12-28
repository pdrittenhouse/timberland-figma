// A minimal Figma Plugin API fake for tests. It implements exactly the subset the host adapter reads. Any other property access throws and is
// recorded, so a test proves that nothing outside the read-only subset - in particular no document-writing API - is ever touched.
import type { FigmaSubset } from './host';

export interface Fake { figma: FigmaSubset; sent: unknown[]; shown: { html: string; options: any }[]; notes: string[]; closed: number; resizes: [number, number][]; touched: string[]; send(m: unknown): void }
export function createFakeFigma(over: { name?: string; editorType?: string } = {}): Fake {
  const fake: Fake = { figma: null as unknown as FigmaSubset, sent: [], shown: [], notes: [], closed: 0, resizes: [], touched: [], send(m) { handler?.(m); } };
  let handler: ((m: unknown) => void) | undefined;
  const ui = { resize: (w: number, h: number) => { fake.resizes.push([w, h]); }, postMessage: (m: unknown) => { fake.sent.push(m); }, get onmessage() { return handler; }, set onmessage(h: ((m: unknown) => void) | undefined) { handler = h; } };
  const allowed: Record<string, unknown> = {
    editorType: over.editorType ?? 'figma', root: { name: over.name ?? 'Synthetic Sandbox' }, ui,
    showUI: (html: string, options: unknown) => { fake.shown.push({ html, options }); },
    notify: (t: string) => { fake.notes.push(t); return { cancel() {} }; },
    closePlugin: () => { fake.closed++; },
  };
  fake.figma = new Proxy(allowed, {
    get(t, k) { if (typeof k === 'symbol') return undefined; if (!(k in t)) { fake.touched.push(String(k)); throw new Error(`figma.${String(k)} is outside the read-only subset`); } fake.touched.push('ok:' + String(k)); return t[k]; },
    set(t, k, v) { fake.touched.push('set:' + String(k)); (t as any)[k] = v; return true; },
  }) as unknown as FigmaSubset;
  return fake;
}
