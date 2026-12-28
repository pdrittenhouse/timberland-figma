// Ambient declarations: the framework modules are plain JavaScript pinned under contracts/pinned and bundled through the @framework alias.
declare module '@framework/*';
declare module 'virtual:contracts' { const data: { versions: string; catalogue: string; vocab: string; schemas: Record<string, string>; packageDigest: string }; export default data; }
declare const __DEV__: boolean;
