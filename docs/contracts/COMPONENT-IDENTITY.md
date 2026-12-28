# Component identity

Provisional contract, version 1.0.0 (binding version 1.0.0). Behaviours marked **provisional** may change when DS-01's open acceptance gates are measured. Nothing on this page upgrades a DS-01 classification.

## Principle

*Component recognition* is a published component key on an eligible node type, found in the [library map](#library-map), with a compatible schema digest. That is all it establishes. It is **never** persistent occurrence identity, content ownership, or authority to update WordPress, and it never authorises delete, replace, relink or destructive sync. Unresolved or ambiguous identity needs review. Missing evidence is never read as permission.

## Eleven identifiers

| Identifier | Meaning | Status |
| --- | --- | --- |
| Component definition identity | Which logical component an element is an instance of (`timberland/block/button`) | Authoritative in the registry; derived on the Figma side from the published key |
| Component occurrence identity | One placement of a component across exports | **Provisional**: the export's occurrence `id`, scoped to a document |
| Figma node identity | Node id in one file | Scoped to a file and a moment; not stable across duplicate or detach |
| Document/frame identity | Which file and frame | Scoped; supplied by the export |
| Viewport identity | Desktop, tablet or mobile frame of an occurrence | Scoped to the export's declared viewports |
| Content slot identity | A named slot of a component | Authoritative in the registry |
| WordPress entity/block identity | Post and block ids (`taipbId`) | Owned by Page Builder; test shape only |
| Component binding version | Version of the binding record format | Authoritative, versioned |
| Export schema version | Version of the export format | Authoritative, versioned |
| Component schema digest | Digest of a component's effective schema | Derived; the design-to-code compatibility test |
| Design system release version | Release of the library and tokens | Scoped; supplied by the library |

Plugin data (markers) is **not assumed unique** and is not assumed to survive every Figma operation. DS-01 observed one run in which a clone copies it. It is never used for recognition.

## Library map

The library map is Figma-specific and owned here. Each binding lists a published `componentKey` (and optional set key), the logical component, eligible `nodeTypes`, the `mappingRevision` and `schemaDigest` it was made for, the Figma-property to registry-property map, nested bindings, variants and variable bindings. The framework validates it against the registry: unknown logical ids, unknown properties, stale digests or revisions, ineligible node types, duplicate keys and retired releases are findings.

## Resolution states

| State | Reasons | Needs review |
| --- | --- | --- |
| `recognized` | `compatible` | no (still authorises nothing) |
| `contradictory` | `component-map-evidence-contradiction`, `component-key-without-map-entry`, `non-instance-component-map-entry`, `binding-on-non-instance`, `binding-logical-id-mismatch`, `binding-component-key-mismatch`, `registry-library-map-conflict`, `prior-binding-conflict` | yes (an error) |
| `unsupported` | `unrecognized-component`, `schema-incompatible`, `unsupported-binding-version`, `prior-binding-unsupported-version` | yes |
| `unlinked` | `unlinked` | yes |
| `ambiguous` | `suspected-detachment`, `insufficient-detachment-evidence`, `non-instance-with-component-key`, `prior-binding-unattributed`, `prior-binding-unrecognized-component`, `prior-binding-differs`, `multiple-bindings`, `component-disagreement` | yes |
| `duplicate-identity` | `duplicate-occurrence-id` | yes (an error) |
| `inaccessible` | `inaccessible-component`, `incomplete-traversal`, `missing-component-map-entry`, `missing-component-key` | yes |
| `stale-binding` | `stale-library-release`, `stale-mapping-revision`, `stale-prior-binding` | yes |
| `detached` | *reserved, never produced* | yes |

The full decision table (node type, read outcome, component-map entry, component key, supplied binding, prior binding) is in the framework's design-integration guide; the contract package carries it as 576 catalogue rows run in both languages.

**Absent versus contradictory.** An absent optional binding field (`logicalId`, `componentKey`) is not a finding. A supplied one that disagrees with the library map, the registry or the node's own component key makes the occurrence `contradictory`: it is never recognised and the finding points at the field at fault.

**Optional identifiers.** An omitted optional identifier is valid. A *supplied* one is never treated as absent: an empty or whitespace-only `componentKey` / `componentSetKey` / `logicalId` is invalid (the export schema rejects it at that field), `null` is valid only where the schema says `string | null` (evidence keys, not `binding.componentKey`), the string `"0"` is an ordinary value, and a valid value that conflicts with the resolved identity is a contradiction. No Figma key format is assumed beyond "not blank". Plugin code must therefore omit a key it cannot read rather than send an empty string.

**Library-map context.** A consumer of a library map (the export validator, the page-intent validator) checks it semantically before relying on it: an unsupported binding version, a retired active release, duplicate keys, unknown components, ineligible node types, stale revisions or schema digests, or invalid registry references make the map incompatible (`context.incompatible` at `/context/libraryMap/...`), and nothing is recognised against it. A context document whose own dependencies are missing is reported as `context.unverifiable`, never as compatible.

**Component-map evidence.** `componentMapEntry` follows the REST evidence contract: `present` when the component map holds an entry for the instance, `absent` when it does not, `not-applicable` only for nodes that are not instances. An instance reported `not-applicable`, or `absent` while a key is supplied, is contradictory; `present` without a key is `inaccessible`. The Plugin API adapter reports `present` when the main component resolved and its key was read, and `absent` otherwise. Beyond that the two sources are not assumed to behave identically.

**Detachment.** Confirmed detachment cannot be established under the 1.0.0 evidence contract, and the contract fails conservatively. A prior binding is plugin data: DS-01 measured that a clone copies plugin data and a detached node keeps it, and the record carries no occurrence identifier, so it cannot show that this node was once an instance of that component. A non-instance with a related prior binding is `ambiguous` / `suspected-detachment` (review required); an unsupported version, an unknown or conflicting component, or a stale release, revision or digest in the prior binding is classified as such. `detached` is reserved for a future contract with trustworthy history, and the resolver never returns it.

Precedence, first match wins: read integrity, duplicate id, then the instance or non-instance branch of the table. `contradictory` and `duplicate-identity` are errors that block export, import and sync; every other state except `recognized` is a warning that blocks import and sync.

## The adapter

[identity-evidence.mjs](../../src/validation/identity-evidence.mjs) converts what the Plugin API can read about a node into the contract's `identity.evidence` and asks the pinned resolver what it supports. It makes no Figma calls: the plugin collects a `NodeReading` (type, component key, markers, whether the main component was readable, whether the walk finished) and passes it in. An incomplete walk or an unreadable main component is recorded as such and fails closed.

## Evidence this rests on

* **Measured (DS-01, single run):** component keys read through the Plugin API matched REST for the instances read; shared plugin data needs an explicit query; a clone copies plugin data; a detached node keeps its marker, becomes a frame and loses its component key; a moved instance keeps its marker. See the [identity experiment](../audits/DS-01-FIGMA-IDENTITY-EXPERIMENT.md).
* **Not measured, still gates:** a genuine before/after rename; main-component rename with library republish; republish without rename; component restructure; variants and variant changes; nested override attribution; duplicate-frame behaviour in other cases; detached versus inaccessible in an external library; variable interchange verification. They appear as [simulated](../audits/DS-02-INTEROPERABILITY-REPORT.md#simulated-versus-measured) fixtures only.
