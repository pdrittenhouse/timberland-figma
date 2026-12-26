# DS-01 • Infrastructure audit

[Verification closeout](DS-01-VERIFICATION-CLOSEOUT.md) supersedes the initial access and build findings below. Direct canvas access succeeded. Published-instance parity and WordPress acceptance remain open.

**Partial** as of 2026-12-25. The installation supports investigation. Library publication, unattended matching and draft writes remain gated. [Revisions and dependencies](CROSS-REPOSITORY-DEPENDENCIES.md) · [token inventory](DS-01-TOKEN-INVENTORY.md) · [component inventory](DS-01-COMPONENT-INVENTORY.md) · [Figma feasibility](DS-01-FIGMA-CAPABILITIES.md) · [pilot](DS-01-NATURAL-ROSE-PILOT.md) · [capability matrix and decisions](IMPLEMENTATION-READINESS.md).

Verified means exercised only at the stated boundary. Implemented means executable source seen. Partial means only some requirements exist. Documented only means no implementation identified beyond the specification or vendor documentation. Missing means no corresponding capability found. Blocked describes an unavailable test prerequisite. Uncertain marks conflicting or insufficient evidence. Reuse is a separate recommendation.

## Checklist evidence in plan order

1. **Partial**. Local read-only SQL and Composer inspection confirm the [installation](CROSS-REPOSITORY-DEPENDENCIES.md). Static page chosen for front context. MCP site_info and list_blocks confirmed site and catalogue. Editor role, fresh theme bootstrap and post-specific permissions still require isolated inspection.
2. **Blocked** for parity build and browser evidence. Docker unavailable and child node_modules absent. Child webpack.prod.mjs:18 clears output. Never invoke in place. Framework src/tools/isolated-build.py relies on a contained worker. Tests below establish a narrower baseline.
3. **Verified** source audit and discovery design in [framework seam](DS-01-COMPONENT-INVENTORY.md#framework-seam). Fresh-request recomputation and stale rejection remain untested. The plan separates this follow-up from the original third item. Numbering here follows the original seven items.
4. **Partial**. 41 framework and child source entries, 48 child distribution and Starter entries, 51 Builder catalogue entries. The seven come from Extended. Three additional regional entries require conditional checks. 59 describes a different pattern index. No direct inserter proof.
5. **Partial**. Static styles, route and asset comparisons recorded. wp_options options_site_header_layout_header_layout and options_site_footer_layout_footer_layout both read default. No Twig trace. Sass and compiled semantic colors disagree.
6. **Blocked**. No approved paired Figma files for the [identity experiment](DS-01-FIGMA-CAPABILITIES.md#required-identity-experiment). Includes supplemental DS-01/FS-04 fresh reading, nested overrides, aliases and asset parity.
7. **Blocked**. Designer must confirm font and asset rights, available modes and private evidence location. Prefer local bindings provisionally. No signed inventory or release fingerprint.

### Anonymous site checks

Read wp_options and grouped wp_posts by post_type across statuses via a read-only transaction. 585 page, 119 post, 918 revision, 10 wp_block, two wp_template, one wp_navigation, 98 acf-field-group and 2,533 acf-field rows. Counts include nonpublic records and do not establish effective registrations. Group front-page opening block comments by name, excluding attributes and copy. See [pilot sample](DS-01-NATURAL-ROSE-PILOT.md). Grouping wp_postmeta by keys containing taipb or figma returned only _taipb_figma_file_key and _taipb_figma_image_ref on 24 distinct records each. No frame provenance established. No arbitrary design URL inferred. Initial sandbox socket denial resolved through authorized read-only access. MCP page size 100 rejected, repeated with 20 across three pages.

## Existing seams and verification

Starter functions.php:97 calls Framework::init. Framework src/Framework.php:98–123,406–441 checks setup and boots Timber and optional features through timberland_features. PSR-4 already maps Timberland\Framework\ to src/. A future default-false design_integration key can conditionally register admin actions after existing setup. Resolve blocks only after registration and ACF availability. Keep disabled mode free of new routes, database reads, cron, scripts or changes to registration priority. Test the feature filter and missing ACF. Do not use BlockSchema for content validation.

Webpack BlockManifestPlugin, AiManifestPlugin, PatternManifestPlugin and TemplateManifestPlugin under webpack-plugins/ describe different projections. Use immutable outputs with version checks. Preserve BootstrapManifestPlugin, BreakpointVariantsPlugin and dedupe and purge steps. Inspect src/tools/check-artifact.mjs and check-schema-tiers.mjs on isolated inputs before export. Use blockgen, patterngen and existing template generators only for separate owner-approved development. WpCli.php:698 blocks_scan can regenerate data. Keep it out of preview. src/tools/project-catalogue.mjs and Builder ProjectCatalogueRuntime are references for evidence capture. Framework docs/agent-skills/{design-to-site,design-to-component,page-assembly,timberland-framework} and docs/guides/design-intake-development.md coordinate operators, development handoffs and testing. They provide no background sync service.

From framework root, PHP 8.3.7 and PHPUnit 10.5.67, Node 22.23.5

    vendor/bin/phpunit --testsuite unit --do-not-cache-result --filter 'Figma|BlockScanner|ManifestMerger|PatternLoader'
    vendor/bin/phpunit --testsuite unit --do-not-cache-result
    node --test src/tools/lib/{block-schema,pattern-schema,schema-acf-roots,schema-doc}.test.mjs
    node --test webpack-plugins/{AiManifestPlugin,PatternManifestPlugin}.test.mjs

**Verified** 92 filtered tests with 340 assertions included in 429 passing tests with 1,185 assertions. Node 56 and 17 passed. No failures in these suites. No WordPress integration claim. See [Builder regression log](https://github.com/pdrittenhouse/timberland-ai-page-builder/blob/test/markup-validator/docs/audits/FS-01-REGRESSION-BASELINE.md) for resolved layout failures.

## Repeatable acceptance protocol

Provision a private no-network worker with pinned dependencies, separate framework copy, Starter, Extended, child, clean WP and matching ACF. Capture dirty input patches privately and compare reviewed clean inputs separately. Run owner package build:prod commands in isolated copies only, framework then Starter control then child with matching Extended artifacts. Record exit status, lock hashes, webpack versions and SHA-256 for each manifest, Sass JSON, theme.json, CSS, font and sprite. Repeat cold. Compare semantic content separately from timestamps. Refuse mismatches.

With Builder absent and no provider credentials, seed identical synthetic drafts, menus, field options and front-page assignment. Capture current user capabilities for editor and denied roles, registry and client inserter per parent, ACF field tree and selected Twig sources on fresh requests. Render twice after clearing only disposable caches, then twice warm with identical URLs and inputs. Log SQL counts, asset handles/order/bytes, computed styles, keyboard behavior and screenshots at 390/768/1440/1920 and breakpoint edges. Compare disabled and enabled feature states. Repeat separately with Builder installed. Require no added disabled frontend cost or changed legacy output, unchanged hooks, field keys, block names and existing manifest formats. Exercise native round trips, rollback and disabling with saved content. Store evidence privately for approval.
