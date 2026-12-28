# Token contract

Provisional, version 1.0.0. Not a token exporter: DS-03 builds that. This page describes the shape an exporter will emit and the plugin will read.

## Shape

A DTCG-compatible **flat projection**: a map keyed by dotted token path (`color.action.primary`), each member using the DTCG names `$type`, `$value`, `$description`, `$extensions`. A nested DTCG tree is a lossless projection the exporter can produce later. Aliases are written `"{token.path}"` in `$value`.

```json
"color.primary": {
  "$type": "color", "$value": "#fe5d04",
  "$extensions": { "timberland": {
    "group": "primitive-color", "tier": "framework", "sourcePath": "scssColors.primary",
    "origin": "literal", "modes": { "high-contrast": { "$value": "#b83c00" } },
    "resolution": { "status": "resolved" } } }
}
```

`$type` is one of `color`, `dimension`, `fontFamily`, `fontWeight`, `duration`, `cubicBezier`, `number`, `string`, `boolean`, `shadow`, `border`, `typography`.

## Timberland extension

| Field | Meaning |
| --- | --- |
| `group` | One of the classified groups (primitive and semantic color, typography, font family and weight, responsive font size, spacing, breakpoint, container width, grid layout, border radius, shadow, button variable, component, motion, icon, z-index, bootstrap, css custom property) |
| `tier` | Which tier defined the value (`framework`, `plugin`, `starter`, `child`); checked against a bundle's declared tiers |
| `sourcePath` | Where the value came from, for traceability |
| `origin` | `literal`, `alias`, `derived`, `runtime-override` or `unsupported` |
| `unit`, `referenceRoot`, `expression` | Raw unit and reference root preserved, never silently converted |
| `modes` | Per-mode value overrides |
| `resolution` | `{status, value?}`: `resolved`, `unresolved` or `unsupported` |

## Rules the validator enforces

* An alias must name an existing token of the **same `$type`**, and aliases must not form a cycle.
* `origin: alias` if and only if `$value` is an alias reference.
* **An unresolved or unsupported token never carries a literal value.** `resolution.value` is rejected unless `status` is `resolved`, so a value that could not be resolved cannot be smuggled in as one.
* Token keys are lowercase dotted paths (a key ending in a newline is rejected the same way in both languages).
* A token's `tier` must be a tier the bundle declares; a mode named by a token must exist; a mode may supply an alias, which must exist.
* Exactly one default mode when there is more than one mode.

## Representation limits

The contract carries raw units and reference roots so a later exporter can preserve them; it does not itself convert rem to px, merge Sass maps or classify the twelve token groups. Those are DS-03 work. The synthetic fixtures include the Starter palette (`#fe5d04` primary) and the Natural Rose palette (`#a31a10`) as test data, not as an export of either project.
