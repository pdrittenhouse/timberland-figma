export type Severity = 'error' | 'warning' | 'info';
export type Slot = 'tokens' | 'components';
export interface FileEntry { name: string; bytes: Uint8Array }

/** A finding as the UI shows it: the framework's code, severity and subject, plus a plain explanation and corrective action. */
export interface Finding {
  code: string; severity: Severity; source: string; subject: string; path: string;
  slot: Slot | 'session'; title: string; explanation: string; action: string;
  expected?: unknown; actual?: unknown; detail?: unknown;
}

export interface SlotState {
  slot: Slot; present: boolean; memberNames: string[];
  detected: 'tokens' | 'components' | 'unknown' | null;
  accepted: boolean; errors: number; warnings: number; findings: Finding[];
  /** digests recomputed from the bytes the user supplied (never read back from the package's own claims) */
  digests: Record<string, string | null>;
}

export type Compatibility =
  | 'empty' | 'rejected' | 'tokens-only' | 'unverified-tokens' | 'full' | 'dependencies-verified-document-differs';

export interface TokenRow {
  id: string; group: string; type: string; tier: string; origin: string; status: string;
  value: string; expression: string; sourcePath: string; aliasTarget: string | null; aliasTargetPresent: boolean | null;
  supported: boolean; preview: Preview;
}
export type Preview =
  | { kind: 'color'; css: string } | { kind: 'dimension'; px: number; text: string } | { kind: 'duration'; ms: number; text: string }
  | { kind: 'fontFamily'; css: string } | { kind: 'fontWeight'; weight: number } | { kind: 'number'; n: number }
  | { kind: 'text'; text: string } | { kind: 'none'; why: string };

export interface TokenInventory {
  rows: TokenRow[]; total: number; modes: string[]; defaultMode: string | null;
  byType: Record<string, number>; byTier: Record<string, number>; byOrigin: Record<string, number>; byStatus: Record<string, number>; byGroup: Record<string, number>;
  colorSlots: number; distinctColorSlotValues: number; aliases: number; derived: number; unsupported: number; unresolved: number;
}

export type ComponentState = 'ready' | 'design-only' | 'blocked' | 'needs-mapping';
/** Where a property's value goes, read from the REVIEWED mapping recipe (never guessed). Empty when no mapping is available to show. */
export type PropertySource =
  | { kind: 'field'; field: string; subkey: string | null; transform: string | null }
  | { kind: 'child'; slot: string; childBlock: string; childName: string | null; field: string; transform: string | null };
export interface ComponentRow {
  id: string; slug: string; name: string; targetBlock: string; owner: string; effectiveTier: string; classification: string;
  readiness: string; state: ComponentState; registration: string; registrationEvidence: string | null;
  schemaDigest: string; mappingRevision: number | null;
  flags: { registered: boolean; schemaAvailable: boolean; mappingReviewed: boolean; runtimeVerified: boolean; designOnly: boolean; ready: boolean; needsMapping: boolean; blocked: boolean };
  tokenDependencies: { token: string; type: string | null; role: string | null; scope: string | null; status: 'present' | 'missing' | 'not-checked' }[];
  requiredChildren: string[]; optionalChildren: string[]; blockers: string[];
  unsupportedCapabilities: string[]; previewOnlyProperties: string[];
  properties: { id: string; type: string; required: boolean; field: string | null; values: string[] | null; default: unknown; unsupported: boolean; previewOnly: boolean; sources: PropertySource[] }[];
  slots: { id: string; min: number | null; max: number | null; allowed: string[] }[];
  runtimeEvidence: { state: string | null; id: string | null; why: string[] };
}
export interface ComponentInventory {
  rows: ComponentRow[]; total: number; counts: Record<ComponentState, number>; byOwner: Record<string, number>; byTier: Record<string, number>;
  evidenceNote: string; revisions: { id: string; revision: string; declaration: boolean }[]; manifestCounts: Record<string, number> | null;
}

export interface SessionResult {
  tokens: SlotState; components: SlotState; compatibility: Compatibility; compatibilityNote: string;
  tokenInventory: TokenInventory | null; componentInventory: ComponentInventory | null;
  findings: Finding[]; errors: number; warnings: number;
  identity: { tokenPackageDigest: string | null; tokenDocumentDigest: string | null; tokenContentDigest: string | null; componentPackageDigest: string | null; componentsDigest: string | null; exportRevisions: { id: string; revision: string }[]; release: string | null; exporter: string | null };
  readOnly: true;
}

// ---- planning ----
export type ActionClass = 'would-create' | 'would-update' | 'unchanged' | 'conflict' | 'unsupported' | 'blocked' | 'unverified';
export interface PlanAction {
  logicalId: string; kind: 'token' | 'component'; action: ActionClass; reason: string; reasonCode: string;
  dependsOn: string[]; compatibility: 'compatible' | 'incompatible' | 'unverified'; digest: string | null; requiredEvidence: string[];
  detail?: Record<string, unknown>;
}
export type ScopeState = 'compared' | 'not-compared';
/** Why no plan exists. 'rejected-package': a selected package failed validation, so it cannot be a baseline. 'nothing-to-compare': no scope is present and accepted on both sides. */
export interface PlanBlock { reason: 'rejected-package' | 'nothing-to-compare'; sides: { side: 'earlier' | 'newer' | 'selection'; slots: ('tokens' | 'components')[]; errors: number }[] }
export interface Plan {
  simulated: boolean; basis: 'no-destination-evidence' | 'synthetic-destination' | 'comparison-of-two-exports' | 'blocked';
  /** 'blocked' plans hold no actions at all. */
  state: 'ready' | 'blocked'; blocked: PlanBlock | null;
  /** which scopes a comparison covered; an omitted package never implies creation or removal */
  scope: { tokens: ScopeState; components: ScopeState } | null; notes: string[];
  banner: string; actions: PlanAction[]; counts: Record<ActionClass, number>; planDigest: string;
  executable: false;
}
export interface DestinationInventory { synthetic: true; label: string; tokens?: Record<string, { type: string; value: string }>; components?: Record<string, { schemaDigest?: string; mappingRevision?: number }> }
