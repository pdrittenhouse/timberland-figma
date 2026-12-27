# DS-01 final closeout • 2026-12-27

**Decision: CONDITIONAL.** The standalone design-system foundation (tokens, components, tier selection, clean and reproducible builds, runtime registration) is verified. The identity gate that Design Sync depends on is **Partial**: the owner's 2026-12-27 run measured plugin-data and component-key behaviour on synthetic files, but Variables REST access returned 403. Nothing is pushed; all work is in local commits.

Reports: [identity findings summary for review](DS-01-IDENTITY-FINDINGS-SUMMARY.md) · [build reproducibility](DS-01-BUILD-REPRODUCIBILITY.md) · [runtime component matrix](DS-01-RUNTIME-COMPONENT-MATRIX.md) · [Figma identity experiment](DS-01-FIGMA-IDENTITY-EXPERIMENT.md) · [token inventory](DS-01-TOKEN-INVENTORY.md) · [earlier closeout, superseded where marked](DS-01-VERIFICATION-CLOSEOUT.md). The plugin-side companion is `docs/audits/FS-01-FINAL-CLOSEOUT.md` in the timberland-ai-page-builder repository.

## Acceptance matrix

| # | Requirement | Class | Evidence |
|---|---|---|---|
| 1 | Clean install from committed locks, no copied dependency trees | Verified | framework, Starter, child, Extended and Page Builder, [reproducibility](DS-01-BUILD-REPRODUCIBILITY.md) |
| 2 | Production framework identity is pinned and enforced | Verified | Starter `664d51d`; staging rejects a wrong revision (exit 3) |
| 3 | Builds are reproducible | Verified, bounded | 4,634 files: 4,607 identical, 27 timestamp-only, 0 unexplained, at one path; absolute build paths embedded in CSS stay open |
| 4 | Token provenance explained | Verified | clean build matches shipped tokens (234 keys); drift was branch divergence |
| 5 | Token merge is correct | Verified | two defects demonstrated by failing tests, fixed in framework `1e65d89` |
| 6 | Component count and tier reconciliation | Verified | 51 total, 41 without Extended, [matrix](DS-01-RUNTIME-COMPONENT-MATRIX.md) |
| 7 | Deselecting a plugin removes its blocks | Verified | defect found and fixed in child `253df62` |
| 8 | Runtime registration, inserter eligibility, ACF widening | Verified | disposable WordPress, both variants |
| 9 | Token values consumed in the browser | Partial | 295 of 295 root properties consistent; `theme.json`, REST token output, Customizer, spacing and breakpoints not checked |
| 10 | Synthetic Design Sync fixture is strict | Verified | 56 checks pass; 22 of 22 mutations produce an explicit failure |
| 11 | Real Figma identity continuity | Partial | one run on synthetic files: component keys resolve for 9 of 9 instances and survive rename and move; a plugin marker is copied by duplicate and detach, so it cannot stand alone; Variables REST 403, [results](DS-01-FIGMA-IDENTITY-EXPERIMENT.md#results-2026-12-27) |
| 12 | Automatic synchronisation feasibility | Partial | key-based matching is feasible for instances; Variables read access and republish behaviour untested |
| 13 | Rendering of real Natural Rose content | Missing | disposable site has default content only |

The fixture is a test oracle for the expected result classes. It is not the production resolver and does not stand in for row 11.

## Remaining deficiencies

1. **Row 11:** resolve the Variables REST 403 (plan or token scope) and test republish and component restructure before relying on identity in DS-02.
2. **Row 9** and **row 13** are partial or missing.
3. **Open build findings:** absolute build paths in shipped CSS and `utility-index.json`; `cssnano` major mismatch between the child and the Starter; two sources of truth for the Starter's plugin tier list.

## Readiness for DS-02

Safe to start the parts that need only tokens and components (rows 1 to 8). Identity-dependent work may use component key plus type, never a plugin marker alone; hold variable synchronisation until Variables REST access is resolved.
