# Component mapping

Provisional, version 1.0.0 (transform vocabulary 1.0.0). A mapping is **declarative and allowlisted**: it states, for one registered component, how its properties become block fields. It contains no code, no expressions and no callbacks.

## Registry

The component registry (`components` contract) lists each component's logical id, target block, `effectiveTier`, properties (type, enum values, `required`, `previewOnly`, `unsupported`, `conditionalOn`, source `field`), slots (min, max, allowed children), variants, `parents`/`ancestors`/`children`, `schemaDigest`, `mappingRevision` and `readiness` with `registration` evidence. A component may claim `ready` only with runtime-verified registration evidence.

**The synthetic fixtures mark their components `ready` with evidence `synthetic:ds02`.** That is simulated readiness so mappings can be exercised. It says nothing about the real project, where the real button's readiness remains `needs-mapping`. For the Natural Rose pilot, widening of `acf/button` by the Extended plugin (1 to 3 source fields; 150 to 181 effective properties) is represented in the fixtures, but the two added fields are not exposed as supported properties.

## Recipe

```json
{ "id": "map/block/button", "component": "timberland/block/button", "componentSchemaDigest": "sha256:…", "revision": 1, "kind": "one-to-one",
  "recipe": { "slot": "button", "block": "acf/button",
    "fields": [ { "from": {"property": "label"}, "to": {"field": "link", "subkey": "title"}, "transform": {"name": "text", "args": {"maxLength": 120}} } ] },
  "exclusions": ["outline"], "previewOnly": ["state"] }
```

* `kind` is `one-to-one` or `one-to-many` (children present). Children may be registered blocks (optionally `repeatFor` a slot) or **wrapper blocks**, restricted to `core/group`, `core/columns` and `core/column`.
* A binding has exactly one source (`property`, `slot` or `literal`) and one destination (`field` with optional `subkey`, or `attribute`).
* **Transforms** come from a closed vocabulary: `identity`, `text`, `url`, `link`, `boolean`, `enum`, `number`, `media`, `token`, each with named arguments only. `url` allows the schemes `http`, `https`, `mailto`, `tel`.

## What the validator rejects

Unknown vocabulary version; duplicate component or slot; unknown component; a stale `componentSchemaDigest` or a `revision` that does not match the registry; a target block that is not the component's registered target; an unknown destination field or subkey; a binding to an unknown, preview-only, unsupported or excluded property; an enum map naming a value the property does not have; an unknown transform or argument; an unsafe URL scheme; a child block whose registered parents do not include its parent; a `repeatFor` that names no slot; a `one-to-one` mapping with children; and a **required property left unmapped**. A mapping for a component that is not `ready` is flagged `mapping.component-not-ready` (warning).

## Isolation

A changed component schema changes that component's `schemaDigest`, which makes **only** its mapping (`mapping.stale-schema-digest`) and library-map binding (`binding.stale-schema-digest`) stale. Other components' mappings, bindings and identities are untouched; a framework test pins this.
