# DS-01 build reproducibility • 2026-12-26

**Verified** on local heads, nothing pushed. Supersedes the diagnostic-build section of [the earlier closeout](DS-01-VERIFICATION-CLOSEOUT.md), which used copied dependency trees and an out-of-sync child lock.

## Heads under test

| Repository | Branch | Head | Remediation commits (oldest first) |
|---|---|---|---|
| timberland (framework) | perf/remediation | `1e65d89` | `70a64e4` resolve the icon subsetter's dependency theme-first; `1e65d89` later-tier lists replace earlier lists, token cache keyed on every tier |
| timberland-starter | perf/remediation | `664d51d` | `5f9f6b2` declare `subset-font`; `84235d1` lock the Storybook Twig addon to its registry release; `134c190` declare `fontaine`; `664d51d` re-pin the production framework to `1e65d89` |
| natural-rose (child) | perf/remediation | `253df62` | `76cd0b4` declare `subset-font`; `2e90f2a` lock the Storybook Twig addon to its registry release; `253df62` select the plugin tier from the parent's explicit selection |
| timberland-extended | perf/remediation | `5f203fe` | none |
| timberland-ai-page-builder | test/markup-validator | `57956ab` | see `docs/audits/FS-01-FINAL-CLOSEOUT.md` in that repository |

Original heads before this remediation: framework `cfa2179`, Starter `6dcc145`, child `916dc49`.

## Clean install from the committed locks (B1)

**Verified.** Every repository was cloned with `git clone --no-local` into an independent private workspace and installed with `npm ci --include=dev` (framework, via its supported `npm run setup`), or `npm ci`. No `node_modules` directory was copied between projects. Framework, Starter, child, Extended and the Page Builder all install and build from the lock.

Defects found and fixed to make that true:

* The Starter and child locks linked the Storybook Twig addon to a path on one workstation, so `npm ci` failed elsewhere. Both now use the registry 0.1.5 entry.
* `subset-font` (icon subsetter) and `fontaine` (framework font-fallback plugin) were used but not declared where Node resolves them from. Declared in the owning package.
* The framework's `.npmrc` sets `omit=dev` on purpose: a consumer install must never get a second webpack. Framework build tools reach a theme through Node's walk up from an installed, physical framework directory, so a symlinked path package cannot build. The supported development install is `npm run setup`.
* Adding `fontaine` forced three transitive dev-only bumps in the Starter lock (`sourcemap-codec` 1.5.5 to 1.6.0, `@rolldown/pluginutils` 1.0.1 to 1.1.2, `picomatch` 4.0.4 to 4.0.7). They are the minimum npm required; no unrelated upgrade was made.

## Production framework identity (B2)

**Verified.** The Starter pins the framework by `dist.reference` in `dependencies/production/composer.lock`. After the ImportData fix the pin was moved to `1e65d89`. `dependencies/production/stage-and-install.py --framework --expected-framework-commit <sha> --stage` accepts the matching revision and exits 3 for a mismatched revision or a dirty tracked file. Ten staging tests pass. Staging must run before the framework's `build:prod`, which rewrites the tracked `sw.js`.

## Build determinism (B3)

**Verified.** Two clean builds of the child at the same path: 4,634 files, 4,607 byte-identical, 27 differing only in an embedded build timestamp, 0 unexplained (the `.webpack-cache` directory is excluded by name). The Extended build and the Page Builder build also complete from clean locks, and the Page Builder bundle digest is identical across two builds.

Findings that remain **open** (documented, not changed):

* Absolute build paths are embedded in shipped CSS (the svg-spritemap location attribute) and in `utility-index.json`. Builds are reproducible at one path, not across paths.
* The child pins `cssnano ^4.1.10` while the Starter and framework use `^8`.
* The Starter hard-codes its plugin tier list in `webpack.config.mjs` while schema tooling reads `timberland.schemaActivePlugins` from `package.json`. Two sources of truth.
* The framework's `build:prod` rewrites the tracked `sw.js`.

## Token provenance

**Verified.** A clean build of the child at the heads above produces the token set already on disk (234 keys, 0 differences): primary `#a31a10`, success `#46732b`, info `#009dc4`, warning `#ffdc80`, danger `#a31a10`. The earlier "stale output" explanation was incomplete: the differing diagnostic builds came from a different child commit (branch divergence). See [the token inventory](DS-01-TOKEN-INVENTORY.md).

### Two defects fixed in token handling

Both were demonstrated by regression tests that fail on the old code (`tests/php/unit/ImportDataMergeTest.php`, 10 tests; the full unit suite passes, 439 tests):

1. A parent token list in a later tier was merged key by key, so 17 icons the child had dropped stayed in the merged `scssIcons` (36 entries instead of the child's 12), and font stacks gained a duplicate trailing `sans-serif`.
2. The token cache key used only the parent file's mtime, so a child-only change did not invalidate it. The key now covers every tier's path and mtime.

## Plugin-tier selection defect (C1)

**Verified defect, fixed in child `253df62`.** With the parent selecting no plugins, the child manifest still held 51 blocks because the child chose its plugin tier by directory existence. After the fix it holds 41; with Extended selected, the manifest and spritemap are byte-identical to before.
