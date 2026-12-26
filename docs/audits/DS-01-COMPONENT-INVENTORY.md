# DS-01 · Natural Rose component inventory

[Machine inventory](components.json) · revisions in [dependency record](CROSS-REPOSITORY-DEPENDENCIES.md). Evidence is scoped to the observed working trees including Extended at 5f203feaf1cd76237a99092d401b0051ed1428cc.

## Reconciliation

**Verified** by comparing block.json names under each src/templates/blocks and sorted blocks keys (see artifacts with SHA-256). Framework has 41. Child src/manifests/block-manifest.json has those same 41. Child **dist/block-manifest.json already has 48**. Both Starter src/manifests and dist/wp have the same 48 names. Dist and source version stamps differ. The plugin-tier omission described in the framework guides explains the historical risk but does not prove how a specific file was built. All four lists miss Extended's regional-content, regional-variable and regional-version. Treat all as insufficient for current discovery.

**Verified** Natural Rose MCP list_blocks pages 1–3 at 20 per page gives 51 catalogue rows, consistent with 41 + 7 + 3. **Uncertain** current direct registration and editor eligibility for every row. Page Builder includes/McpRestController.php:227 delegates to BlockLibrary::search and ManifestStore.php:28–101 can retain removed entries. Regional visibility especially requires Extended src/Conditional/Container.php:60, feature state and a parent for regional-version. No inference of access from catalogue membership.

Each row below has a distinct acf/ name, source and schema under Extended src/templates/blocks/{slug}/ (block.json and {slug}.schema.json), Starter AI tier timberland-extended, MCP presence and static supports.inserter true without a declared parent. For each, child source absent, other three manifests present, freshness against a clean build **Blocked** pending isolated rebuild. Hold all from general publication until registration, role, field and rendering checks pass.

Slug | Pilot decision and gate
---|---
feature | First Extended candidate, observed on front page. Verify image ownership, heading and link.
highlight-grid | Front page example. Require ordered item keys and responsive grid checks.
logo-grid | Require asset rights, alt text and item-order checks.
logo-slider | Defer until motion, controls and fallback are covered.
price | Front page example. Preserve currency, terms and editorial amount independently of appearance.
promo | Front page example. Check CTA and media fields separately.
traveling-cta | Defer until placement and reachability tests pass (PatternLoader::traveling_cta_is_reachable).

Starter dist/wp/ai-manifest.json schema_index.pattern has **59** entries, 42 bases plus 17 tilde variants including grid column counts and image variants. These are Twig contracts, not additional editor blocks. Its 48 block schemas are a separate index. Neither count predicts availability of registered WordPress patterns or synced records.

## Reading the inventory

* candidates groups files by block slug (canonical name inside), atomic level/name or individual template path. Paths relative to src list providers from low to high precedence. Last provider is a static candidate per file. Do not select an entire directory as winner. Extended also supplies partial overrides for button, card, hero-unit, image, jumbotron, posts-loop and section. Child menu has PHP and styles without its own block.json. See child branding, front-page and five header overrides. Footer and nav dependencies must be checked separately.
* All 51 have adjacent JSON schemas. schemas maps top-level property names to ACF keys or type hints when present. Resolve nested definitions, enums, clone prefixes, conditions and repeater companions from the linked schema and active ACF field objects. acfGroups gives source keys and top-level fields across 110 groups with block location hints. Do not assume every group applies. supports, parent, allowedBlocks and ancestor are declarations where present. nestingHints and blockVariants are Starter build guidance only.
* The 42 atom/molecule/organism directories have story files. Eight proton entries are supporting groups/files. Story, markdown, script, Twig variant and style paths are discoverable in files. tokens, responsive, states and macros are lexical hints from local SCSS/Twig, including possible local variables. Follow patternDependencies and dependencies through Starter dist/wp/pattern-manifest.json for indirect assets. Missing hints or null edges mean unknown. Neither Storybook execution nor browser state coverage is established.
* templates includes eight HTML block patterns, five base layouts, page routes, partials and six Woo templates. templateManifest records Starter dispatch candidates. BlockLayouts.php uses default_content for theme block-layouts HTML, with no such files found. BlockPatterns.php registers definitions independently. For synced wp_block references preserve IDs, permissions and revision state, never expand into silently editable duplicates. core indexes 115 installed wp-includes/blocks/*/block.json definitions, without claiming runtime registration. Require a separate serializer and editor round trip per supported core type.
* **Missing** reviewed Figma identity mappings for all families. review is triage only. Start with explicit scalar fields, then bounded compositions. Treat menu, search, query, shared, conditional and commerce output as references. Never infer writable values from rendered data.

## Framework seam

**Implemented** Blocks.php:150–245 takes the first registered name through timberland_block_directories (Extended src/Plugin.php:118 inserts before framework). Block patterns use later overrides. BlockScanner.php:138,286,354 handles disk scans and asset selection, not capability checks. Avoid scan writes in read paths. ManifestMerger.php:51 combines configured keys with protection rules. PatternLoader.php:254,883,1809,2013 handles manifests, detection, variant filtering and dependencies. Preserve these contracts. BlockSchema.php:25,86 emits FAQ/breadcrumb structured data, not input validation. Reuse src/tools/gen-block-schemas.mjs and gen-pattern-schemas.mjs outputs through adapters, keeping generator and build ownership unchanged.

**Partial** Page Builder includes/ProjectCatalogueRuntime.php:67 already reads WP_Block_Type_Registry. Independently provide a framework read-only adapter after init. Record resolved metadata, active ACF local groups and keys, effective Twig loader source, per-asset owner, role/post-specific allowed blocks, inserter visibility, locks, ancestor context and client canInsertBlockType result. Compare a second uncached request using identical post, role, tier revisions, file hashes, flags and plugin versions. Reject missing or changed evidence. Compare serialized synthetic fixtures after parse, editor load and render before admitting any mapping. Keep issuer-specific bindings outside framework discovery.
