// The Figma host adapter: the ONLY file that touches the `figma` global, and it exposes a deliberately tiny, READ-ONLY surface. There is no
// method here that creates, changes, deletes or publishes anything in a document, and the controller can only call what this interface lists.
// Future write behaviour (DS-04b.3 and later) belongs in a different module behind a different, explicitly authorised interface.
export interface UiOptions { width: number; height: number; title: string }
export interface HostApi {
  editorType(): string;
  documentName(): string;
  showUI(html: string, options: UiOptions): void;
  resizeUI(width: number, height: number): void;
  postToUI(message: unknown): void;
  onUIMessage(handler: (message: unknown) => void): void;
  notify(text: string): void;
  closePlugin(): void;
}
/** Subset of the Figma Plugin API the adapter reads. Typed structurally so a fake can implement exactly this and nothing else. */
export interface FigmaSubset {
  editorType: string; root: { name: string };
  showUI(html: string, options?: { width?: number; height?: number; title?: string; themeColors?: boolean }): void;
  ui: { resize(w: number, h: number): void; postMessage(m: unknown): void; onmessage: ((m: unknown) => void) | undefined };
  notify(text: string, options?: { timeout?: number }): unknown;
  closePlugin(message?: string): void;
}
export function figmaHost(figma: FigmaSubset): HostApi {
  return {
    editorType: () => String(figma.editorType),
    documentName: () => String(figma.root.name),
    showUI: (html, o) => figma.showUI(html, { width: o.width, height: o.height, title: o.title, themeColors: true }),
    resizeUI: (w, h) => figma.ui.resize(w, h),
    postToUI: m => figma.ui.postMessage(m),
    onUIMessage: h => { figma.ui.onmessage = h; },
    notify: t => { figma.notify(t, { timeout: 3000 }); },
    closePlugin: () => figma.closePlugin(),
  };
}
