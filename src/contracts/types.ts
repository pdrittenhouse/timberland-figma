// Plugin-side representations of the Timberland design-integration contracts (pinned package 1.x, provisional).
// Hand-written to match the pinned JSON Schemas; the schemas and the pinned validators are authoritative. Type-only: erased at runtime.

export type Severity = 'error' | 'warning' | 'info';
export type Digest = `sha256:${string}`;

/** What a plugin can read about one node, before any interpretation. Collected with the Plugin API only; no REST, no network. */
export interface NodeReading {
  /** Figma node id, for example `10:101` or `I10:5;12:3`. Scoped to one file and one moment. */
  id: string;
  type: string;
  name: string;
  /** Published key of the main component (instances) or of the component itself; null when unavailable. */
  componentKey: string | null;
  componentSetKey?: string | null;
  /** Plugin data under the Timberland namespace. Not unique, copied by clone, and not authoritative. */
  markers?: { shared?: string | null; private?: string | null };
  /** Could the plugin read the main component at all (external libraries may be inaccessible)? */
  mainComponentAccess: 'ok' | 'inaccessible' | 'partial';
  /** Was the whole subtree walked? False when a depth limit or an error stopped the walk. */
  traversalComplete: boolean;
  truncatedAtDepth?: boolean;
}

export type ComponentMapEntry = 'present' | 'absent' | 'not-applicable';

/** The `identity.evidence` object of an export occurrence. */
export interface IdentityEvidence {
  node: { id: string; type: string; componentKey?: string | null; componentSetKey?: string | null };
  markers?: { shared?: string | null; private?: string | null };
  read: { access: 'ok' | 'inaccessible' | 'partial'; traversalComplete: boolean; truncatedAtDepth?: boolean; componentMapEntry: ComponentMapEntry };
}

/** The binding record a plugin stamps when it applies a library release; checked against the library map and registry. */
export interface BindingRecord {
  version: string;
  libraryRelease: string;
  mappingRevision: number;
  schemaDigest: Digest;
  /** Optional: omit when unknown. A supplied value must be non-blank (empty or whitespace-only is rejected, never treated as absent); "0" is an ordinary value. */
  logicalId?: string;
  componentKey?: string;
}

export interface OccurrenceIdentity {
  evidence: IdentityEvidence;
  binding: BindingRecord | null;
  priorBinding: BindingRecord | null;
}

/** `detached` is reserved: the 1.0.0 evidence contract cannot establish confirmed detachment, so the resolver never returns it. */
export type IdentityState = 'recognized' | 'unlinked' | 'detached' | 'ambiguous' | 'contradictory' | 'duplicate-identity' | 'unsupported' | 'inaccessible' | 'stale-binding';

export type IdentityReason =
  | 'compatible' | 'inaccessible-component' | 'incomplete-traversal' | 'missing-component-map-entry' | 'duplicate-occurrence-id'
  | 'suspected-detachment' | 'insufficient-detachment-evidence' | 'non-instance-with-component-key' | 'prior-binding-unattributed' | 'prior-binding-unrecognized-component' | 'prior-binding-differs'
  | 'prior-binding-unsupported-version' | 'stale-prior-binding' | 'prior-binding-conflict' | 'missing-component-key' | 'component-map-evidence-contradiction' | 'component-key-without-map-entry'
  | 'non-instance-component-map-entry' | 'binding-on-non-instance' | 'binding-logical-id-mismatch' | 'binding-component-key-mismatch' | 'registry-library-map-conflict' | 'unlinked' | 'unrecognized-component' | 'multiple-bindings'
  | 'component-disagreement' | 'unsupported-binding-version' | 'stale-library-release' | 'stale-mapping-revision' | 'schema-incompatible';

/** Result of resolving identity. `authorizes` is false for every capability in every state: recognition is not permission. */
export interface IdentityResolution {
  state: IdentityState;
  reason: IdentityReason;
  reviewRequired: boolean;
  logicalId: string | null;
  /** JSON-pointer suffix (below /identity) of the supplied value at fault, when one can be named. */
  field: string | null;
  authorizes: { updateWordPress: false; delete: false; replace: false; relink: false; destructiveSync: false };
}

export interface Finding {
  code: string;
  severity: Severity;
  contractVersion: string | null;
  artifact: string | null;
  path: string;
  occurrence?: string;
  expected?: string;
  actual?: string;
  remediation: string;
  blocks: { export: boolean; import: boolean; sync: boolean };
}

export interface ValidationReport {
  contract: { kind: 'validation-report'; version: string };
  subject: { kind: string; version: string | null; artifact: string | null; digest: Digest | null };
  accepted: boolean;
  summary: { error: number; warning: number; info: number };
  findings: Finding[];
}

/** One binding of the library map: published component key to logical component. Figma-specific, owned by this repository. */
export interface LibraryBinding {
  logicalId: string;
  componentKey: string;
  componentSetKey?: string | null;
  nodeTypes: ('INSTANCE' | 'COMPONENT' | 'COMPONENT_SET')[];
  mappingRevision: number;
  schemaDigest: Digest;
  properties?: { figma: string; type: 'TEXT' | 'BOOLEAN' | 'INSTANCE_SWAP' | 'VARIANT'; property: string }[];
}

export interface LibraryMap {
  contract: { kind: 'library-map'; version: string };
  bindingVersion: string;
  library: { id: string; release: string; retired?: string[] };
  bindings: LibraryBinding[];
}

/** Whether a result was measured on real Figma or produced by a synthetic fixture. Synthetic never upgrades a DS-01 classification. */
export type EvidenceKind = 'measured' | 'simulated';
