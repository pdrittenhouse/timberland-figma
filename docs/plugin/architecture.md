# Plugin architecture and runtime portability

## Where code runs

Figma runs a plugin in two places ([How plugins run](https://developers.figma.com/docs/plugins/how-plugins-run/), [Creating a UI](https://developers.figma.com/docs/plugins/creating-ui/)):

| | Main thread sandbox (code.js) | UI iframe (ui.html) |
|---|---|---|
| Figma document | yes | **no** |
| Browser APIs, DOM, file inputs | **no** (the sandbox "does not expose browser APIs"; fetch, timers and the DOM are not available) | yes |
| Node.js | not stated by the documentation and **not assumed** | not stated, not assumed |
| Synchronous SHA-256 | not documented | SubtleCrypto is asynchronous only and its availability in the plugin iframe (a null-origin iframe) is not documented |
| Messages | `figma.ui.postMessage` / `figma.ui.onmessage`; structured-clone types incl. `Uint8Array`, not `ArrayBuffer` | `parent.postMessage({ pluginMessage }, '*')` |

## Decision

Package inspection runs **in the UI iframe**; the controller only hosts the UI and reports read-only host facts (option B, with typed, validated messages). The inspection code is the **framework's own**, extracted into environment-neutral modules (option A) and distributed through the framework's pinned contract package (option C's transport, without a new package kind):

- `lib/core.mjs`, `canonical.mjs`, `strict-json.mjs`, `digests.mjs`, `rules.mjs`, `schema.mjs`, `findings.mjs`, `identity.mjs`, `variables.mjs`: pure.
- `components/package-validate.mjs`, `tokens-check.mjs`, `readiness.mjs`, `structure.mjs`, `schema-source.mjs`: pure (DS-04a R01 to R05).
- `portable/inspect.mjs`: admission, integrity and composition. **It is also what `design-system:components validate` calls.**

Node-specific code stays in the framework: `lib/index.mjs` (file loaders), `components/cli.mjs`, the registry builder and the exporters.

Why not the alternatives: validating in the controller would need hashing and a strict parser inside a sandbox with no documented crypto and would push every package byte through the message channel; a second, plugin-owned validator would be a fork that can drift from the framework. Here there is nothing to keep in step: one function, two callers.

## The one platform seam

SHA-256 is synchronous throughout the validators. The framework isolates it in `lib/sha256.mjs` (node:crypto). The build replaces **that one module** with `src/adapters/sha256-noble.mjs`, backed by `@noble/hashes` (audited, dependency-free). Byte parity with Node is tested: random inputs of length 0 to 300, lone surrogates, a 100 KB string, and every digest in the golden packages.

`Buffer.byteLength` in the strict reader was replaced in the framework by `utf8Length` (identical, including lone surrogates; fuzzed against Buffer in the framework tests). No validator, rule, finding code, digest algorithm or contract schema changed.

## Ownership

| Concern | Owner |
|---|---|
| Contracts, validators, digests, readiness, package rules, finding codes | **framework** (pinned here, never edited here) |
| Plain-language text for findings | plugin (`src/core/explain.ts`; a test fails if a framework code has no entry) |
| Session evaluation (slots, compatibility), views, planning, report, messages | plugin core |
| Figma access | plugin host adapter (read-only) |

## Pin requirements

`contracts/pin.json` pins the framework contract package that includes the portable modules. The golden corpus under `fixtures/golden` comes from the same framework commit. Update both together: in the framework run `npm run design-system:export -- --out <dir>` and `npm run design-system:golden -- <dir>`, replace `contracts/pinned` and `fixtures/golden`, update `pin.json`, run `npm test`, commit once. `npm run contracts:verify:fresh -- <framework checkout>` exports the checkout into a new temporary directory and compares the pin with that fresh export (the plain `contracts:verify` only proves the vendored copy is intact). The pin currently names LOCAL, unpublished framework commits and must be re-pinned after they are published. The Page Builder's `sourcePackageDigest` is historical provenance for fixtures it copied, not a live dependency, so a new distribution digest does not require a Page Builder change (see DS-04B1-PUBLICATION-READINESS).

## Build

`tools/build.mjs` (esbuild) produces `dist/code.js` (IIFE, ES2020, no validators), `dist/ui.html` (script and CSS inlined into one file, because the manifest ui field takes a single HTML path) and, for tests, `dist/core.mjs` and `dist/plugin-test.mjs`. Contract JSON is embedded as text and parsed at load with the framework's strict reader. `package-lock.json` pins every build dependency; a clean `npm ci` reproduces byte-identical bundles.

## Future write behaviour

Writing to a document will live in a different module behind a different, explicitly authorised interface, introduced only when an evidence gate permits it. `Plan.executable` is the literal type `false`, the planning module imports no host adapter, and the bundle inspector enforces the absence of write APIs.
