# Design integration contracts: overview

**Status: provisional.** Every contract is version 1.0.0 and every fixture is synthetic. Nothing here measures Figma, and nothing here changes a [DS-01 classification](../audits/DS-01-FINAL-CLOSEOUT.md). DS-01 and FS-01 remain CONDITIONAL; FS-02 remains ON HOLD.

The contracts let Figma, the Timberland framework and the AI Page Builder exchange component, token and content data as plain, validated, versioned JSON, offline, without executing each other's code.

## Who owns what

| Owner | Holds |
| --- | --- |
| Framework | Canonical JSON Schemas, contract versions, logical component identities, the mapping vocabulary, validation, canonicalization and compatibility rules, PHP and JavaScript validators, shared synthetic fixtures, the package export. Described in the framework's `docs/guides/design-integration.md` |
| This repository | Figma-specific binding definitions (the library map), plugin-side TypeScript types ([src/contracts/types.ts](../../src/contracts/types.ts)), the Plugin API identity-evidence adapter ([src/validation/identity-evidence.mjs](../../src/validation/identity-evidence.mjs)), the pinned copy of the framework package ([contracts/](../../contracts/README.md)), Figma-oriented fixtures and tests |
| Page Builder | Future post-level bindings and sync. In DS-02 it only cites contract versions and consumes pinned fixtures |

## The contract family

| Kind | Version | Role | Read more |
| --- | --- | --- | --- |
| `bundle` | 1.0.0 | Versioned set of artifacts for one project | [Versioning](VERSIONING-AND-COMPATIBILITY.md) |
| `tokens` | 1.0.0 | DTCG-compatible tokens with Timberland extensions | [Tokens](TOKEN-CONTRACT.md) |
| `components` | 1.0.0 | Component registry: logical id, target block, properties, slots, readiness, schema digest | [Component mapping](COMPONENT-MAPPING.md) |
| `mapping` | 1.0.0 | Declarative, allowlisted recipes from properties to block fields | [Component mapping](COMPONENT-MAPPING.md) |
| `library-map` | 1.0.0 | Figma binding of published component keys to logical components | [Component identity](COMPONENT-IDENTITY.md) |
| `design-export` | 1.0.0 | Structured export of a design | [Structured design export](STRUCTURED-DESIGN-EXPORT.md) |
| `variable-export` | 1.0.0 | Structured Plugin API export of variables | [Structured design export](STRUCTURED-DESIGN-EXPORT.md#variables) |
| `page-intent` | 1.0.0 | What the design intends for a page | [Structured design export](STRUCTURED-DESIGN-EXPORT.md) |
| `sync-companion` | 1.0.0 | Recipe-slot to block-id bookkeeping (test shape only) | [Design Sync extension](DESIGN-SYNC-EXTENSION.md) |
| `validation-report` | 1.0.0 | What every validator returns | below |
| extension `design-sync` | 1.0.0 | Optional anchors, field paths and dependencies | [Design Sync extension](DESIGN-SYNC-EXTENSION.md) |

## What validation does

Both validators (JavaScript, PHP) run the same pipeline and give byte-identical canonical results on every fixture: strict JSON read, contract kind and version check, JSON Schema check, relational rules, report. A report carries `accepted` (no `error`), counts, and findings with `code`, `severity`, `path`, `occurrence`, `expected`, `actual`, `remediation` and the flags `blocks.export`, `blocks.import`, `blocks.sync`. The plugin uses the pinned JavaScript validators; it never needs PHP or WordPress.

## What is deliberately absent

No sync engine, importer plugin, WordPress hook or REST route, no model call, no live Figma write, no Page Builder execution path, and no requirement for Figma authentication, the network or REST Variables. Those belong to later phases (DS-03 onward) and to FS-02, which is on hold.

## Simulated, not measured

Every shared fixture is generated and labelled `evidence: "simulated"`. They cover scenarios DS-01 did not or could not measure (before/after rename, library republish, restructure, variants, nested overrides, duplicate frames, detached versus inaccessible, variable interchange). That coverage proves the contracts behave as written. It is not evidence about Figma. The [acceptance matrix](../audits/DS-02-ACCEPTANCE-MATRIX.md) keeps the two apart.
