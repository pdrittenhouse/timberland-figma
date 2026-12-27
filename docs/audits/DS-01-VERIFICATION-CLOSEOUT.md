# DS-01 verification closeout • 2026-12-25

**Partial.** Follow-up to [baseline](DS-01-INFRASTRUCTURE-AUDIT.md). Evidence here supersedes earlier statements about absence of a Figma target and untested Sass differences. No runtime feature, original theme artifact or WordPress record was changed.

## Authorized Figma reading

**Verified** using the supplied design and existing configured credential in memory. Direct HTTPS GET avoided site cache writes. Files endpoint depth 1 returned 200 and one page. Files/nodes with the supplied node and plugin_data=shared returned 200 and a canvas. The subtree contained 2,215 nodes with boundVariables, 312 image fills, no INSTANCE nodes, no component descriptors, no explicit variable modes and no sharedPluginData. No private plugin ID was supplied. Local variables GET returned 403. The cause cannot be narrowed to plan, scope or membership from this result. No private identifiers, payloads or secrets retained in Git.

**Blocked** for identity parity. Bindings on drawn layers do not prove alias resolution or occurrence continuity. Provide a pre-authored published button, two consuming instances, renamed and nested swap variants, a bound alias, plugin ID and matching structured export under approved private storage. Follow the [experiment](DS-01-FIGMA-CAPABILITIES.md#required-identity-experiment). Keep automatic matching disabled. Confirm fonts, asset permissions and mode choice separately.

## Isolated build observations

Independent git clone --no-local copies of child d1075ed, Starter 6dcc145, Extended 5f203fe and framework 2f38975. Framework cloned as a real Starter vendor/pdrittenhouse/timberland directory. No original working diffs applied. No site configuration, database or uploads. Node 22.23.5, npm 10.9.9, PHP 8.3.7. Host diagnostics in temporary copies, not contained acceptance builds.

1. **Blocked** exact child installation. npm ci with scripts disabled first failed loading the local Storybook link in a shallow scratch path. A deeper scratch layout and registry access exposed an out-of-sync package-lock.json. The --legacy-peer-deps --include=dev --ignore-scripts run reported 206 Missing lines including @babel/eslint-parser, @wordpress/eslint-plugin, eslint-plugin-jest and stylelint-scss. No lockfile regenerated.
2. **Verified** diagnostic child compilation. Copy Starter node_modules privately, exclude the dangling external Storybook link and point the private child node_modules at that copy. Webpack 5.107.2 and Sass 1.100.0 match child lock versions. Sass loader 17.0.1 vs 17.0.0 and other loaders differ. First build failed on missing Bootstrap. Install framework runtime dependencies with npm ci --legacy-peer-deps --omit=dev --offline --ignore-scripts --no-audit --no-fund. Then npm run build:prod in child exited 0 twice, including minify:blocks. No fresh Starter CSS was present for this pair.
3. SHA-256 of dist/styles.css was bbc04b444a1e21459b7f6c537738661ec13b415822283aae084cd499e45cfde2 both times. dist/wp/data/_data/scssVariables.json was 63682efda85bd3f1704ce5c5b0ffe5a1f13f0c1a7b29a5fdcfb3f249e3e16d6a both times. Parsed block manifests differed only in version. These observations do not certify a full reproducible release.

| Check | Original child distribution | Both diagnostic builds |
|---|---|---|
| Primary | #a31a10, tabasco | #a31a10, tobasco |
| Success | #46732b | #90ee90 |
| Info | #009dc4 | #ffff00 |
| Warning | #ffdc80 | #ffc0cb |
| Danger | #a31a10 | #ff0000 |
| Icon names | 12 | 38 |
| Block entries | 48 | 41 |

The new CSS confirms --success:#90ee90. Child webpack.config.mjs:380–386 passes no pluginBlocksPaths, unlike Starter :308,737. Framework webpack-plugins/BlockManifestPlugin.js:13 defaults to no plugin directories. Child output excluded precisely feature, highlight-grid, logo-grid, logo-slider, price, promo and traveling-cta even with Extended present. This explains the current build result. It does not date or identify the producer of the existing 48-entry artifact. Use direct registration and editor tests before deciding eligibility.

## ImportData control

**Verified** in a PHP CLI fixture using original src/Framework.php and src/ImportData.php with temporary directories, an in-memory transient and stubbed theme context. Copy original Starter and child token JSON, call add_to_context, replace only the temporary child JSON with the diagnostic export and call again. Initial 36 parent and 12 child icon entries yielded 36 merged entries. Cached success remained #46732b after replacement while direct ImportData::load returned #90ee90. See ImportData.php:49–70,91–98. This isolates the recursive array merge and parent-only cache key behavior. Live cache persistence and computed styles remain untested. Fingerprint every tier independently for future export and reject ambiguous list merges.

## Source-tier verification

**Verified** in a second set of clean clones laid out under wp-content/themes and wp-content/plugins with the private dependency copies. A plain themes directory without a wp-content ancestor failed discovery. From Starter, run the following under vendor/pdrittenhouse/timberland/src/tools with Node.

* check-schema-tiers.mjs returned zero schema drift for 41 framework and 10 Extended blocks, using Starter package.json schemaActivePlugins.
* check-artifact.mjs block --all --tier natural-rose returned 51 complete and zero incomplete. Per-slug runs reported acf-tier-widening for button 1→3, card 47→57, hero-unit 50→60, image 25→29, jumbotron 40→50 and section 34→45. These are source group counts, not active editor field counts. Accordion passed without warning. Owning-tier schema freshness is compatible with a wider composed field set. Verify field names, keys, clones and conditional visibility using the active ACF objects before approving the button.
* Framework src/tools/verification-packet/matrix_tests.py passed 25 tests. docker_ownership_tests.py passed 20 mocked controls with one real Docker test skipped. See Builder regression evidence (timberland-ai-page-builder repository, `markup-validator/docs/audits/FS-01-REGRESSION-BASELINE.md`) for the 79 additional containment and project tests and 229 focused PHP tests.

## Computed CSS diagnostic

**Verified** with Chrome 159.0.8154.113 via Playwright in a temporary profile. First sandboxed launch exited before loading the fixture. Rerun with browser sandbox enabled and a local route serving only the second build's styles.css and child src/fonts. Use a standards-mode synthetic page with h1 and .jumbotron-card-content > .container. Load both regular faces using document.fonts.load at 400, then sample getComputedStyle after each resize. Varela Round and chunkfive both loaded. Body and heading selected those respective stacks. Heading was 74px and body --success was #90ee90 at all sampled widths.

| Viewport CSS px | 390 | 767 | 768 | 769 | 1440 | 1920 |
|---|---|---|---|---|---|---|
| Nested container max-width | none | none | 720px | 720px | 1280px | 1500px |

This is a child-only cascade diagnostic. It excludes parent and per-block CSS, theme options and real WordPress markup. Do not transfer these widths to global containers or infer Figma font rights.

## Starter control and remaining gates

**Verified** diagnostic Starter npm run build:prod exited 0 with the declared Natural Rose child and Extended participation. Attempt one stopped at gen-pattern-schemas.mjs because Starter's Storybook link pointed to an unavailable checkout. Used the framework's installed @pdrittenhouse/storybook-addon-twig-wordpress 0.1.5 in the temporary Starter dependency copy. Attempt two produced manifests but exited 1 at subset-icon-fonts.mjs:35 because the runtime-only framework installation lacked the development dependency subset-font. Staged the existing 2.9.0 package with its transitive dependencies privately. npm run subset:icons and the subsequent full production command succeeded. Generated icon lint warnings and a CSS narrowing freshness warning require review. Cache warmup skipped with no site URL. No child rebuild was triggered by the cascade check.

Fresh Starter dist/wp/block-manifest.json and ai-manifest.json both have **51 blocks**, including all ten Extended entries. The AI pattern index remains **59**. Starter's original 48 is not a current build baseline. The different build configurations explain why a child-only manifest cannot be treated as the runtime catalogue.

A third successful child build after the full Starter build again emitted 41 entries and identical CSS and token digests. No approval to change lockfiles or production outputs is implied.

**Remaining blockers.** Resolve the child lock and nonportable package references in a separately reviewed maintenance change. Repeat from pinned dependencies, including the framework development tools, and recheck CSS narrowing. Provision Docker Engine 28+ and Compose v2, the synthetic image IDs under framework src/tools/project-promotion/runtime-images.json, matching ACF and verified clean core. Follow the [acceptance protocol](DS-01-INFRASTRUCTURE-AUDIT.md#repeatable-acceptance-protocol) with the Builder absent, then separately installed. The local MySQL service is outside that boundary. Keep runtime registration, ACF resolution, contextual inserter checks, fresh-request invalidation, actual Twig winners, full browser and performance checks, guarded saves, rollback and sign-off open. Do not begin unattended synchronization on this evidence.

## Follow-up • token drift, container runtime and fixture

**Verified** 2026-12-25 unless marked otherwise.

* **Token drift resolved and confirmed by rebuild.** See the [token inventory](DS-01-TOKEN-INVENTORY.md). The original distribution and the earlier diagnostic builds came from different child commits. A diagnostic production build of the child at commit 916dc49 (the line that carries the colour and plugin-block commits, plus the generated sprite and bootstrap files) in a private layout with the framework at 2f38975, Starter 6dcc145 and Extended 5f203fe compiled without error. Its `scssVariables.json` is identical to the shipped one in every section: primary #a31a10, secondary #0d2d82, success #46732b, info #009dc4, warning #ffdc80, danger #a31a10, 12 icons. `--success` in the built CSS is #46732b. The block manifest has 51 entries against 48 in the shipped distribution, which predates the later commits and the Extended participation. `styles.css` differs in size (69,432 against 73,965 bytes) for the same reason. These are observations of one diagnostic build, not a certified reproducible release.
* **Container runtime.** Docker Desktop 4.103 with Engine 29.10.2 and Compose 5.8.1 runs on the audit machine (arm64, containerd image store). All four image pins are now registry digests: `mysql` was already one and matched, `build_node` is the public sitespeed.io 44.7.0, and the two PHP images are private packages on GitHub Container Registry, pushed from local builds of the documented Dockerfiles. Each was pulled by digest on a clean image store and resolved by its pin. No isolated mode has been run yet.
* **Fixture added.** `fixtures/design-sync/button-pair/` holds a synthetic baseline export, five variant exports, a scenario with the matching WordPress tree, and a dependency-free reference check (`node fixtures/design-sync/button-pair/check.mjs`). It covers recapture with no change, movement, a one-field change, a divergent local edit, a duplicated identity and a partial export. It exercises comparison only. It does not replace the published-instance experiment, which still needs a real library, two consuming instances and a plugin ID.

## Superseded by the 2026-12-27 remediation

The 2026-12-25 statements above that the child could not be installed from its lock, that Docker Engine was absent, and that the block-count difference (41 vs 51) was unexplained are **superseded** and kept as dated history. Clean installs from the committed locks now succeed ([build reproducibility](DS-01-BUILD-REPRODUCIBILITY.md)); the count depends on whether Extended is selected ([runtime matrix](DS-01-RUNTIME-COMPONENT-MATRIX.md)); and the diagnostic builds' differing token values came from a different child commit, not a stale output. The identity gate is still open ([experiment](DS-01-FIGMA-IDENTITY-EXPERIMENT.md)). Decision: [final closeout](DS-01-FINAL-CLOSEOUT.md).
