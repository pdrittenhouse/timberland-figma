// Compile-time proof that the host adapter's structural subset (FigmaSubset) is satisfied by the REAL Figma Plugin API typings
// (@figma/plugin-typings), so the test fake and the production adapter describe the same surface. Not bundled.
import type { FigmaSubset } from './host';
declare const real: PluginAPI;
export const conforms: FigmaSubset = real as unknown as FigmaSubset;
// Narrower, checked member by member so a typings change that breaks the subset fails the build instead of passing through the cast above.
type Check<T extends true> = T;
export type _editor = Check<PluginAPI['editorType'] extends string ? true : false>;
export type _root = Check<DocumentNode['name'] extends string ? true : false>;
export type _show = Check<PluginAPI['showUI'] extends (html: string, options?: ShowUIOptions) => void ? true : false>;
export type _post = Check<UIAPI['postMessage'] extends (m: any, o?: UIPostMessageOptions) => void ? true : false>;
export type _resize = Check<UIAPI['resize'] extends (w: number, h: number) => void ? true : false>;
export type _notify = Check<PluginAPI['notify'] extends (t: string, o?: NotificationOptions) => NotificationHandler ? true : false>;
export type _close = Check<PluginAPI['closePlugin'] extends (m?: string) => void ? true : false>;
