# Structured design export

Provisional, export schema version 1.0.0, binding version 1.0.0. The plugin's output for a selection: facts about what is in the design, never instructions to WordPress.

## Document

`design-export` carries `provenance` (marked synthetic in fixtures), `source`, `capture`, `coverage`, `viewports`, `occurrences`, optional `assets`, `removals`, an optional [`sync`](DESIGN-SYNC-EXTENSION.md) block, and `digests`.

### Occurrences

Each occurrence has an `id` (provisional occurrence identity), a display-only `name`, `parent`, `order`, `component` (logical id or null), `nodes` (viewport id to Figma node id), `identity` ([evidence, binding, prior binding](COMPONENT-IDENTITY.md)), `variant`, `slots` (slot id to child occurrence ids), `fields`, `assets`, `tokens`, `variables` and an optional `dynamic` marker.

A **field** is `{path, category, present, value?, viewport?, source}`. `present: false` carries no value. A responsive field may differ per viewport only if the content does not conflict (`export.conflicting-responsive-content`).

### Coverage and removals

`coverage` states per region whether the export is `complete` or `partial` and what was omitted or unsupported. A region claimed complete while it lists omitted nodes, missing dependencies or unsupported properties is inconsistent. **A missing occurrence in a partial export is never a deletion.** A `removal` is honoured only with explicit evidence inside a region whose coverage is complete, and it must not contradict an occurrence that is present.

### Rules

Occurrence ids unique; nodes unique across occurrences; viewports declared; parents exist and do not cycle; sibling orders distinct; component registered; parent, child, ancestor and slot constraints from the registry (`export.orphan`, `invalid-parent`, `invalid-child`, `invalid-ancestor`, `missing-required-child`, `slot-cardinality`, `slot-mismatch`); variants declared; fields belong to declared properties; no field for a preview-only property; unsupported properties left at default; URL fields use allowed schemes without credentials; enum/boolean/number/string types; conditional fields respect their trigger; required fields present; assets declared and not external (`export.unsupported-external-asset`); tokens and variables resolvable; declared digests match.

Dynamic content with no approved binding is reported (`export.unsupported-dynamic`), as is partial coverage (info). The product teaser fixture exercises both and resolves to identity `unsupported`.

## Variables

The **structured Plugin API export is primary.** REST Variables is optional and was blocked (HTTP 403) in DS-01; the contracts must work without it, without Figma authentication and without the network. A future REST adapter must first demonstrate equivalent semantics against the same fixtures.

`variable-export` lists collections (id, modes, default mode, `accessible`), variables (type, per-mode values) and `selectedModes`. A value is `literal`, `alias` (to another variable id) or `unresolved` (with a reason). Resolution reports `resolved`, `unresolved`, `cycle`, `missing-variable`, `missing-mode` or `inaccessible`, and **an unresolved dependency stays unresolved, never a literal**. Values of an inaccessible collection must stay `unresolved`; a collection marked inaccessible must be listed by a partial coverage record.

## Digests

`source` (the whole export minus volatile fields), `content` (per-occurrence content keyed by id; unaffected by rename, node ids, parent, order, slots), `structure` (ordered tree), `semantic` (content plus structure). Canonical JSON (RFC 8785, restricted) is shared with PHP. See the framework guide for the exact projections.
