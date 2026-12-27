# DS-01 final closeout • 2026-12-27

**Decision: CONDITIONAL.** The standalone design-system foundation (tokens, components, tier selection, clean and reproducible builds, runtime registration) is verified. The real Figma identity experiment (2026-12-27, synthetic files, one run) is **Partial**: published component recognition is measured, rename continuity is not established, occurrence identity is not designed or tested, and Variables REST access is Blocked (403). Nothing is pushed; all work is in local commits.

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
| 11 | Real Figma identity experiment | Partial | per-result classes in [the report](DS-01-FIGMA-IDENTITY-EXPERIMENT.md#measured-results-classified-separately): plugin-data channels, key resolution via the file response's `components` map (9 of 9), move, duplicate and detach Verified (one run, synthetic); **rename Uncertain** (the probe marks after renaming); Variables REST 403 Blocked |
| 11a | Occurrence identity, versioned bindings, schema compatibility | Missing | component key plus node type is acceptable for recognition only; a separate occurrence identifier and versioned binding are required and untested |
| 11b | Detached versus unreadable identity evidence | Missing | detach observed (no `componentId`, marker kept); a distinct, review-required unreadable state is not yet shown |
| 12 | Automatic synchronisation feasibility | Partial | recognition by key and type looks feasible; republish, restructure, variants, nested override, duplicate frame and genuine rename are untested acceptance gates; variables come from structured Plugin API exports, with REST Variables optional |
| 13 | Rendering of real Natural Rose content | Missing | disposable site has default content only |

The fixture is a test oracle for the expected result classes. It is not the production resolver and does not stand in for row 11.

## Remaining deficiencies

1. **Rows 11 to 12:** run the acceptance gates in [the identity report](DS-01-FIGMA-IDENTITY-EXPERIMENT.md#remaining-verification-requirements-acceptance-gates-for-automatic-synchronisation) (rename before and after, republish, restructure, variants, nested override, duplicate frame, detached versus unreadable). Variables REST access stays Blocked; Plugin API export is the primary variable interchange.
2. **Row 9** and **row 13** are partial or missing.
3. **Open build findings:** absolute build paths in shipped CSS and `utility-index.json`; `cssnano` major mismatch between the child and the Starter; two sources of truth for the Starter's plugin tier list.

## Readiness for DS-02

Permitted: token and component work (rows 1 to 8), and **contract and fixture design, including provisional identity contracts** (recognition by key plus type, a separate occurrence identifier, versioned bindings, distinct detached and unreadable states, a structured variable export). Withheld: acceptance of automatic synchronisation, until the acceptance gates have recorded runs. The production DesignIntegration is not built, and neither DS-02 nor FS-02 has been implemented.
