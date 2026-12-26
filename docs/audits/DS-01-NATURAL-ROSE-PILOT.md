# DS-01 · Natural Rose pilot

**Verified** from the local read-only options and content inspection summarized in the infrastructure audit. Starter and Natural Rose form the parent/child pair. The static front page includes two hero units, four sections, three buttons, accordion and item, branding, menu and posts-loop alongside highlight-grid, price, feature and promo. Stored comments alone establish neither registration nor inserter eligibility. The 21 menu items and one mega_menu_panel are dependencies, not portable design content. Extended is active and WooCommerce is absent from the active list. Keep product, query, menu and other live bindings outside the first write test.

**Implemented** in the child source, with rendered winners **Uncertain**.

* See the [token comparison](DS-01-TOKEN-INVENTORY.md) for the red, blue, green, rose and aqua palette. src/fonts/varela_round has OFL.txt. src/fonts/chunkfive has web assets. Both families have regular WOFF/WOFF2 and subset WOFF2 under dist/fonts. CSS declares chunkfive 400. No assumption of installed Figma faces, licensed redistribution, real bold/light weights or successful browser loading.
* src/design-system/patterns/02-molecules/branding contains branding.stories.ts and img variants including horizontal, vertical, resized, old and new SVGs plus PNG. Check src/img duplicates by digest and obtain asset approval. Framework src/Site.php:483 reads custom_logo. Child src/templates/partials/wrapper/header{,-simple,-side,-centered,-stacked}.twig are candidates. header-simple.twig passes inline SVG or image and aspect ratio to the branding molecule. Framework footer.twig and footer-simple.twig remain candidates. Child src/functions/styles.php:74–86 applies separate header, CTA, navigation and footer styling.
* Child src/templates/blocks/menu/block.php enqueues assets and style.scss applies the nav stack within menu-nav. src/scss/non-printing/_type.scss:33 chooses chunkfive. Preserve menu references, keyboard behavior and breakpoint toggles.
* Child src/templates/pages/front-page.twig extends layouts/base.twig, renders post.content inside homepage wrappers, handles optional sidebar and container flags, defaults to three columns and lg for sidebar and declares an empty foot block. Trace selected paths, chrome options and actual footer hooks in isolation. No direct figma.com match found by source search under child src. Require an explicit approved link and baseline before pairing.

## Recommended test boundary

Use a synthetic unpublished page on the isolated clone, then a disposable front-page assignment there to exercise the wrapper. Leave the original page untouched. Start with two independently identified sections, one with a button and one with an accordion/item if their installed parent rules allow it. Use required intermediary containers where verified. Gate each candidate on registration, allowed editor choices, actual ACF keys, serializer round trip and Twig resolution. Include the same button component twice with different occurrence IDs. Use licensed synthetic assets and a separate private consuming Figma file. Preserve chrome as read-only context.

**Blocked** for end-to-end acceptance until isolated parity and a paired authorized test file exist. At 390, 768, 1440 and 1920 CSS px plus either side of navigation collapse, record matched template paths, loaded font faces, computed palette, button states, container and sidebar widths, CSS requests and query counts on cold and warm loads. Compare against approved screenshots privately.

|Mutation in isolated fixture|Expected evidence|
|---|---|
|Initial import and repeat unchanged|Zero model calls, valid Gutenberg reopen, stable IDs, second check has empty diff and creates no revision.|
|Change one source label and separately one spacing binding|Only the mapped occurrence and supported style field change in preview. Unsupported global token edits require review.|
|Edit local copy and change unrelated design property|Keep editorial text, preview only the independent design delta.|
|Edit same field on both sides or save during preview|Conflict or stale preview, no write.|
|Replace a button or detach its instance|Require explicit remap, preserve old data until accepted.|
|Move sections and reorder nested items|Track identities across order changes, retain companions and reject invalid parents or ambiguous duplicates.|
|Touch a shared pattern, media reference or query|Show dependency impact, avoid shared writes and refuse unresolved media.|
|Apply a selected draft change then roll back|Verify original content, ID map, snapshot pointers and revision linkage. Recheck against restored baseline and retain audit history.|
