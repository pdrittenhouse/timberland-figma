# Dependency ledger • 2026-12-25

Verified by physical path, git status -sb, git rev-parse HEAD, origin URL and Composer reflection. Natural Rose Local root is outside Git. Branch tracking reflects local remote refs at intake, not a fresh fetch. Origins under pdrittenhouse follow the checkout names except Natural-Rose-WP. No checkout switch.

| Checkout | Branch | Input HEAD | Local differences |
|---|---|---|---|
| timberland | perf/remediation | 2f38975406218e80e04837062520ac1224a8bddd | 85 tracked including lockfiles, block CSS and sw.js |
| timberland-starter | perf/remediation | 6dcc1455fcb55fef2d85fd199ead37b434fd6773 | composer.json path repository |
| natural-rose | main | d1075ed3c6cd4f663c1e105a345632ff0718df31 | untracked .lighthouseci/ |
| timberland-extended | perf/remediation | 5f203feaf1cd76237a99092d401b0051ed1428cc | clean |
| timberland-figma | main | f744ecc20cd037e1b69d98b1cc7ce1103abd489f | clean, planning docs |
| timberland-ai-page-builder | test/markup-validator | 766958101e5e02e6856ff042d962981bb157a7e0 | clean |
| pattern-assets-manager | main | 72af6a21d2158dc0b85c624a38374e7367c2655a | clean |
| timberland-devkit | main | ab3300aeb80cf9ccdd13aa730093e5a5ee97ab38 | ahead five, separate delegation tools, no runtime dependency identified |

## Effective installation

Local sites registry matched by absolute path and active socket differs from project local-site.json ID. Local configured PHP 8.4.4, shell PHP 8.3.7, Node 22.23.5. WordPress 7.2 from wp-includes/version.php. Verified via mysqli START TRANSACTION READ ONLY, wp_options active_plugins/template/stylesheet/show_on_front and plugin headers. Active ACF Pro 6.8.10, Jetpack 13.2.4, Pattern Assets Manager 1.0.0, Builder 1.1.0, Extended 1.1.0, WPGraphQL 2.17.0 and WPGraphQL for ACF 2.6.4. No Git roots for the four third-party releases. No active WooCommerce. MCP site_info independently confirms Builder version. Database configuration proves theme selection, not successful rendering or editor role.

Natural Rose style.css and options point to timberland-starter. Starter functions.php:23,97 loads vendor and initializes Twig caching. Its composer.json requires ^2.0 and vendor/pdrittenhouse/timberland resolves to the shared framework source. Composer InstalledVersions and ReflectionClass confirm 2.3.6, Timber v2.5.1, Twig v3.30.0 and external src/Framework.php. Framework composer.json also supplies ACF helper, palette and SVG dependencies. Starter maps palette code into plugins, which does not prove activation. Composer post-install scripts can trigger builds with suppressed failures. Avoid updating dependencies for discovery.

Input fingerprints via git diff | shasum -a 256 for framework and starter respectively

    b79619e8724bf06e8c6277b2935b3632cd3720eb638b7aaea93f882c6d8dad8e
    a75213d65a2b96f0dd6fcc888dcb11833436ee3a9401646cc314086bd2adfbda

Child package-lock SHA256 638422187490a1cbc258c36fdc436c5a65aa0c8a46c1d8551b8a6a341e6c1b10. See [component outputs](components.json) and [token inputs](tokens.json). These identify observations only. Preserve local diffs privately before reproduction.

## Boundary and release flow

Framework owns schemas, mapping rules, read-only project inventory and eventual native serializer. Child owns project overrides and is the selected consuming build target. Extended must contribute only when participating. Starter is a separate control build. Figma consumes pinned bundles and returns versioned occurrences. Builder may consume this exchange, never become a required provider. Keep contract version, library release, project fingerprint and source revision independent. Test installed Composer directory and development symlink layouts separately using isolated copies. See [gates](IMPLEMENTATION-READINESS.md).
