# Natural Rose pilot implementation plan

**Proposed backlog · No implementation milestones completed**

[Timberland Design System Specification](./timberland-design-system.md)

The pilot succeeds when a designer can assemble a Natural Rose homepage from published Timberland instances, inspect the proposed WordPress structure, and create an editable draft in an isolated copy. The second import must preserve editorial work and expose only the intended differences.

## Scope and repository decisions

This repository owns the Figma plugin and both planning documents. Timberland owns the additive `src/DesignIntegration/` module and `src/tools/design-integration/` exporter. The starter and Natural Rose retain their current roles. Reference shared work IDs in each repository. Keep project evidence and assets private.

Run every acceptance gate with the AI Page Builder **uninstalled** and no model credentials. No additional WordPress importer plugin is needed. Use a separate compatibility run with the AI plugin present to check for regressions. Do not move code out of that plugin.

Use an isolated checkout and a disposable WordPress copy. The local starter symlinks the framework through Composer. Record the resolved revision and stage an independent copy before building. Keep the working Local site disconnected.

### Pilot page

Create a dedicated design specimen using approved Natural Rose assets and copy. This is a proposed test composition, not a claim about the current homepage.

| Region | Candidate mapping | Test |
| --- | --- | --- |
| Header and branding | Winning child header partial, menu and logo configuration | Compare centered and current header states. Never emit duplicate navigation in post content |
| Hero | Hero unit, heading, body, image and ordinary button | Edit headline, destination and image after save |
| Story | Section, row, two columns and image/text slots | Stack on mobile, preserve reading order and container behavior |
| FAQ | Accordion with two accordion items | Verify nested editing, keyboard behavior and repeatable children |
| Product teaser | Existing dynamic binding if available | Keep sample products out of saved copy. Show an unresolved query as a review item |
| Footer and page wrapper | Existing template context | Render once and retain sidebar and container decisions |

The product teaser is a negative test until a supported binding is verified. Exclude unresolved regions explicitly from the approved draft scope. Use a disposable front-page context to exercise the child front-page Twig. A normal draft preview alone does not establish front-page dispatch.

## Delivery sequence

Estimates are person-days for engineering and design combined. They assume a working isolated environment, access to a Figma test library, licensed fonts and a developer familiar with the stack. Re-estimate after DS-01 and DS-04. Distribution review, new components and production deployment are outside the estimate.

| Work | Lead | Depends on | Days |
| --- | --- | --- | ---: |
| DS-01 Baseline and feasibility | Framework maintainer | Access | 2–4 |
| DS-02 Contracts and fixtures | Framework maintainer | 01 | 2–3 |
| DS-03 Token pipeline | Front-end engineer | 02 | 3–5 |
| DS-04 Figma sync and first component | Designer and plugin engineer | 03 | 4–6 |
| DS-05 First editable section | Framework engineer | 04 | 6–10 |
| DS-06 Homepage component set | Designer and framework maintainer | 05 | 5–8 |
| DS-07 Page review and draft | Framework engineer | 06 | 3–5 |
| DS-08 Verification and release | Designer, editor and QA | 07 | 3–5 |
| **Total** | | | **28–46** |

The first end-to-end checkpoint is DS-05 at 17–28 person-days. Stop expanding the library if a real instance cannot be resolved, saved and reopened reliably.

## DS-01 · Establish a reproducible baseline

**Partial.** [Audit and remaining gates](audits/DS-01-INFRASTRUCTURE-AUDIT.md) · [Readiness and revised estimates](audits/IMPLEMENTATION-READINESS.md). [Verification closeout](audits/DS-01-VERIFICATION-CLOSEOUT.md) covers the authorized canvas, diagnostic builds, CSS and source checks. Exact build parity, runtime editor and rendered evidence, paired Figma identity and rights approval remain open.

- [ ] Record framework, starter, child and active plugin revisions, selected build owner, WordPress/ACF versions, post context and editor role. Verify the active parent and child through runtime evidence.
- [ ] Build the selected tiers in isolation. Capture baseline tests, registered blocks, allowed editor choices, Twig winners, rendered output, query counts and frontend assets. Record how to repeat each check with identical fixtures and cache state.
- [x] Audit existing framework schema and discovery APIs. Identify missing checks for ACF fields, parent restrictions and editor permissions. Plan a framework-owned read-only inventory using current WordPress registrations and effective tier artifacts.
- [ ] Recompute the inventory after a fresh request and reject stale results.
- [ ] Reconcile the observed 41 framework block directories, 41 child manifest entries and 48 starter manifest entries. Investigate feature, highlight-grid, logo-grid, logo-slider, price, promo and traveling-cta individually. Record source, active registration, inserter eligibility, schema owner, build freshness and disposition. Treat the starter's 59 AI patterns as a separate inventory.
- [ ] Inspect child menu styles, branding assets, header variants and front-page wrapper. Capture current rendered colors, fonts, responsive containers and actual Twig winners. Compare production CSS with compiled tokens and theme.json.
- [x] Verify read access to the supplied canvas and record instance, shared metadata and Variables API availability.
- [ ] Test a published instance in a separate consuming file, a renamed instance, nested swaps and variable aliases. Verify stable identity and field availability through the Figma plugin API. Document permission limits and unavailable data.
- [ ] Choose shared modes or project-local bindings based on the test. Confirm font access and rights to use pilot assets. Establish an approved private evidence location.

**Exit evidence** — A signed-off inventory with one row per candidate, a reproducible build fingerprint, an identity proof and a decision log. Where identity cannot be verified, limit that path to manual review.

## DS-02 · Define the shared contracts

- [x] Define schemas in Timberland under `src/DesignIntegration/Contracts/` and authored rules under `Mappings/` in that module. Keep Figma-specific binding details here. Publish versioned interchange fixtures and pin them in this repo. Test from independent checkouts.
- [x] Add synthetic starter and child fixtures for a button and nested accordion, including approved key maps, node IDs, field transformations, viewport associations and expected review output.
- [x] Implement validators for missing references, cycles, duplicate identities, unknown versions, stale digests, invalid nesting and unsupported conditional fields. Return severity, code, node, property, expected value and remediation.
- [x] Compare fixture results in JavaScript and PHP. Add proposed `design-system:validate` and `design-system:export` scripts and tests in the same change.

**Exit evidence** — Both consumers agree on valid and invalid fixtures. A changed schema invalidates the affected mapping without invalidating unrelated component identities.

*DS-02 status: CONDITIONAL.* Items above are done against simulated fixtures only. Nine DS-01 real-Figma identity gates remain unverified and are tracked in `docs/audits/DS-02-ACCEPTANCE-MATRIX.md`.

## DS-03 · Build the token exporter

- [ ] Implement an explicit exporter in `src/tools/design-integration/` reading the emitted Sass snapshot and current component artifacts. Preserve existing build outputs and default commands. Classify all twelve token groups and report omissions. Mark targets lacking runtime proof as provisional.
- [ ] Normalize colors, dimensions, font stacks and scales. Preserve raw units, reference root, source paths and overrides. Add reviewed semantic aliases for text, surfaces, actions and focus, then button-specific aliases.
- [ ] Export the versioned bundle and a human-readable change report. Compare starter and Natural Rose. Test spacing 6 and 10, primary color, body and heading faces, opacity and missing weights.
- [ ] Add tests for deterministic output, stale selected-child builds, alias cycles and unknown units. Verify a changed primary propagates to bound roles without changing spacing.

**Exit evidence** — Two clean exports of the same inputs have identical content digests. Every pilot value has a traceable source or a blocking issue.

## DS-04 · Synchronize Figma and author the first component

- [ ] Build a local plugin with bundle selection, dry-run diff, apply, conflict reporting and export of identity mappings. Start with file exchange. Keep WordPress credentials out of the plugin.
- [ ] Create Timberland Core and a Natural Rose consuming file. Establish foundations, variable scopes, text styles, grid references, supported icons and a component documentation page. Record newly created IDs for stable updates.
- [ ] Author one ordinary button using Auto Layout and bound tokens. Check the actual button schema, Twig branches and editor serialization. Expose only verified label, link and supported appearance controls. Include default, hover, focus and disabled previews where supported.
- [ ] Publish a test release. Insert two instances in the consumer, rename one, change its label and swap theme values. Repeat sync and check that overrides and references survive. Test inaccessible fonts and removed variables.

**Exit evidence** — A designer can switch starter to Natural Rose styling without rebuilding the button. A second sync creates no objects. A renamed instance resolves correctly and a detached one is flagged.

## DS-05 · Prove one editable section

- [ ] Add minimal feature registration in Timberland, disabled by default. Implement a read-only JSON preview in `DesignIntegration/Admin`. Verify the disabled state exposes no importer. Load admin tooling only where needed.
- [ ] Implement framework-owned validation and serialization using supported WordPress and ACF interfaces. Enforce payload limits and current capabilities. Resolve field references from effective schemas and compare output with manually authored block fixtures.
- [ ] Resolve the button in a valid parent context using logical identity, schema digest, live inventory and the approved property map. Reject unknown IDs, tampered target names and stale bindings. Leave the existing Figma reader and decomposer unchanged.
- [ ] Produce a read-only review showing label, link, defaults and preview-only exclusions. Test an invalid URL, unsupported dropdown and stale catalogue. Confirm each blocks the affected operation.
- [ ] In a separate draft-only action verify capability, nonce, payload digest and current inventory again. Test denied access and duplicate submissions. Save one new draft through WordPress APIs, reopen in Gutenberg, edit the label, save, reload and inspect Twig output and link behavior.

**Exit evidence** — One real published instance produces an editable, valid block. Capture source occurrence, reviewed mapping, save receipt and rendered comparison. Record that the AI Page Builder was absent throughout.

## DS-06 · Expand to the homepage

- [ ] Build the pilot matrix from the page table. For each component record its Storybook or rendered reference, winning Twig source, controls, defaults, content slots, legal parents, mobile behavior, accessibility and readiness.
- [ ] Author layout, hero, image and FAQ components. Map native headings and text only where supported. Test long copy, empty optional slots, repeated items, swapped images and invalid orphan children.
- [ ] Create 390, 768 and 1440px frames linked by logical occurrence. Use one set of editorial content and explicit layout overrides. Review a 1920px render. Document unsupported reorderings.
- [ ] Bind Natural Rose logo variants and menu styling. Keep project overrides in the child. For missing behavior record a developer handoff with the winning template, expected behavior and fixture.

**Exit evidence** — Every selected instance has an approved mapping or a visible exclusion. The designer can compose the specimen using library instances without detaching a supported component.

## DS-07 · Review, draft and compare changes

- [ ] Generate one ordered page intent from associated frames. Display template and chrome decisions separately from editable body content. Show the exact target and reason for each inclusion, exclusion or proposed development task.
- [ ] Resolve attachment identities, crop, alt intent, links and dynamic sources. Detect duplicated occurrence IDs and conflicting viewport copy. Confirm scope and recheck the project fingerprint before draft assembly.
- [ ] Save only the confirmed disposable draft. Reopen and edit in Gutenberg. Store baseline occurrence mappings, revision and save receipt privately. Reimport unchanged input, a label-only change, a reordered FAQ and a deletion.
- [ ] Edit the same label independently in WordPress and Figma. Require a conflict with both versions visible. Reimport remains diff-only. Test stale source and failed validation with no partial writes.

**Exit evidence** — One editable page, no duplicated responsive content, zero proposed changes on identical reimport, one localized change for a single label edit and no overwritten editorial changes.

## DS-08 · Verify and release

- [ ] Use independent WordPress integration tests and browser checks for draft rendering, CSS coverage, accessibility, load order, CSS budget and media. Run from the disposable fixture without plugin queues, tickets or REST routes. Record missing budgets as incomplete.
- [ ] Compare disabled and enabled builds against DS-01. Run existing framework tests and check unchanged public interfaces, manifests, block names, ACF keys, child compatibility and frontend query and asset counts. Disable the feature and verify saved native blocks still render. Revert integration changes independently of existing framework services.
- [ ] Compare renders with design references using identical content, fonts, viewports and states. Check wrapping, image crop, keyboard focus, accordion toggling, menu states and reduced motion.
- [ ] Check immediately below and at each used breakpoint. Require exact resolved token and asset identities. Proposed geometry tolerance is 2 CSS pixels for agreed component edges at matching reference widths. Review font rasterization differences separately. Reject clipping, lost content, unintended wrapping and broken controls.
- [ ] Have a designer change a brand token, an editor change content and a developer trace one mismatch to its source. Record hands-on time, manual corrections, recognized instances and unresolved cases against a manually assembled equivalent section.
- [ ] Publish a private pilot report with version matrix, evidence links, exceptions, release notes and rollback instructions. Rehearse restoring the previous compatible bundle and library in the test file.

**Release decision** — Require all selected Ready occurrences to resolve correctly, no open blocking issues, no invalid editor blocks, no unexplained visual differences, successful standalone and compatibility runs and recorded designer, editor and maintainer acceptance. Production promotion is outside the pilot.

## After the pilot

Prioritize additional components by observed project use and manual correction time. Test a second child theme before claiming portability. Defer automatic updates to existing posts, remote plugin writes, full-library generation and one-click publishing. For each extension require a representative fixture, a negative test, an editor or developer handoff test and a documented migration path.

## Design Sync coordination

These tasks support the optional AI Page Builder sync plan (timberland-ai-page-builder repository, `markup-validator/docs/FIGMA-DESIGN-SYNC-PLAN.md`). They supplement the standalone milestones. Track the extra effort separately from the 28–46 person-day estimate. No AI plugin installation is required to release the standalone design system.

| Milestone | Figma and framework deliverable | Sync consumer |
| --- | --- | --- |
| DS-01 | Test visibility of persistent IDs, nested overrides, variables and asset identity in both a plugin export and a fresh authorized reading. Record unsupported cases | FS-01, FS-04 |
| DS-02 | Version the optional [sync extension](timberland-design-system.md#8-design-sync-handoff), canonicalization and synthetic fixtures. Pin fixture versions in both repositories | FS-03, FS-05 |
| DS-03 | Include relevant resolved alias and mode dependencies. Distinguish a shared token proposal from a page field change | FS-04 |
| DS-04 | Assign durable occurrence IDs, detect duplicates, preserve rename and move identity, emit safe frame references and coverage | FS-02, FS-03 |
| DS-05 | Emit a button fixture with accepted design values and a companion test-only saved block mapping. Keep actual WordPress identifiers private | FS-03, FS-07 |
| DS-06 | Exercise repeated children, local versus shared patterns, multi-block recipes and viewport associations | FS-05 |
| DS-07 | Export paired before/after Home specimens, plus partial and missing-dependency examples. Keep standalone reimport read-only | FS-06, FS-10 |
| DS-08 | Run standalone regressions with AI Page Builder absent. Record optional cross-repository compatibility results separately | FS-10 |

### Handoff acceptance

- [ ] A renamed button preserves identity. A duplicate receives a new identity or blocks export pending review. A move changes order without changing copy.
- [ ] Mobile and desktop variants resolve to one occurrence. Another page changing in the file produces no Home content delta.
- [ ] Missing layers in partial exports never imply deletion. Unavailable identity or dependency data prevents automatic comparison.
- [ ] The same complete fixture normalizes identically across TypeScript and PHP. A conflicting local edit, skipped image and locked subtree survive repeated comparisons.
- [ ] Publish the tested contract version, fixture digests, coverage and known limitations. Keep Natural Rose files, credentials and live snapshots private.
