# DS-01 runtime component matrix • 2026-12-26

**Verified** against WordPress running in a disposable container from the final local heads (see [build reproducibility](DS-01-BUILD-REPRODUCIBILITY.md)). The per-block rows are in [runtime-components.json](runtime-components.json) (format `component-matrix-1`), produced by `tools/component-matrix.mjs` from static source facts, the install-resolved `ai-block-schemas.json` and two runtime snapshots. It replaces the count discrepancy in [the component inventory](DS-01-COMPONENT-INVENTORY.md): the correct number depends on whether Extended is selected.

## Reconciled counts

| | Blocks |
|---|---|
| Framework only | 33 |
| Framework blocks Extended overrides | 7 |
| Framework block overridden by the child (not Extended) | 1 |
| Extended-new | 10 |
| **Total in the manifest** | **51** |
| Registered at runtime, Extended selected | 51 |
| Registered at runtime, Extended installed but not selected | 41 (all 10 Extended-new blocks absent) |

Extended-owned block directories: 17 (10 new plus 7 overrides). Inserter eligibility was confirmed from the runtime registry: `regional-content` and `regional-variable` are not insertable, and `regional-version` is only allowed inside `acf/regional-content`. The catalogue-only runner mode asserts 26 checks in both variants.

## Field widening when Extended is selected

Distinct ACF field paths per block at runtime, without and with Extended:

| Block | Without | With |
|---|---|---|
| button | 150 | 181 |
| card | 343 | 393 |
| hero-unit | 299 | 348 |
| image | 103 | 110 |
| jumbotron | 282 | 329 |
| posts-loop | 1,726 | 2,518 |
| section | 120 | 168 |
| slide | 71 | 72 |

The install-resolved `dist/wp/ai-block-schemas.json` lists exactly these eight as `overridden`, and its distinct-field counts equal WordPress's runtime `field_count` for all 51 blocks. The framework-only baseline schemas are narrower by design. The hypothesis that the schema was stale or incomplete is **not confirmed**. `tier_only` is empty because the Extended-new blocks ship their own committed baseline schema. `schemas:blocks:check` and `schemas:tiers:check` report 0 drift.

## Defect found by this matrix

The child chose its plugin tier by directory existence rather than the parent's explicit selection, so deselecting Extended left its 10 blocks in the child manifest (51 instead of 41). Fixed in child `253df62`; see the reproducibility report.

## Token consumption at runtime (C3)

**Verified, partial.** In the disposable site the child's built `styles.css` declares 295 root custom properties. 290 are identical at runtime and 5 are gradient variables that the browser expands into the same colours, so all 295 agree. Primary resolves to `#a31a10`, body text uses Varela Round and headings chunkfive, each with its generated fallback. **Not covered:** `theme.json` and REST token output, the Customizer, spacing and breakpoint consumption, and real Natural Rose content (the disposable site holds only default WordPress content).

## Classification

| Item | Class |
|---|---|
| Block count and tier reconciliation | Verified |
| Runtime registration with and without Extended | Verified |
| ACF field widening and schema agreement | Verified |
| Inserter eligibility | Verified |
| Token values consumed in the browser | Partial |
| Rendering of real Natural Rose content | Missing |
