# Timberland Design System plugin (developer preview, DS-04b.1)

A standalone Figma plugin that **reads** Timberland project exports from files you choose and reports whether they can be trusted. It needs no WordPress, AI Page Builder, AI model, Figma REST access, access token or hosted service, makes no network request, and **cannot modify a Figma document**: its controller has no operation that creates, changes, deletes, stores or publishes anything.

Status: DS-04b.1 foundation. Not published. Component generation, variable creation, library publishing and synchronisation do not exist yet (DS-04b.2 and later).

## What it does

| Tab | Purpose |
|---|---|
| Overview | Loaded project identity (digests recomputed from the bytes you chose, declared revisions), compatibility, validation status, read-only badge |
| Packages | Two slots: **token export** (DS-03) and **component registry** (DS-04a). Choose files or a folder, replace, remove, clear the session. Missing and unexpected members are listed |
| Tokens | Searchable, filterable inventory with value, tier, origin, resolution, alias target and a preview for supported types. Unsupported expressions are shown verbatim and get no preview |
| Components | Registry inventory with the distinct states *registered, schema available, mapping reviewed, runtime verified, design-only, ready, needs mapping, blocked*. Button and Accordion shortcuts |
| Diagnostics | Findings with stable codes, field paths, plain explanations and corrective actions; copy or download a report that holds no paths and no file contents |
| Change preview | Dry run. Default: no destination evidence, nothing claimed. Optional: a clearly labelled SIMULATION against a synthetic destination, or a comparison of two exports. No Apply |

## Commands

```bash
npm ci                    # deterministic install from package-lock.json
npm run build             # production bundle  -> dist/code.js, dist/ui.html (minified)
npm run build:dev         # development bundle (readable, inline source maps)
npm run manifest          # dist/manifest.json for THIS machine (see below)
npm run typecheck         # four TypeScript projects: contracts, core+controller, UI, Figma typings conformance
npm run test:core         # portable core, parity with the framework, controller, tooling, experiments
npm run inspect:bundle    # the built plugin contains no Node runtime, network, dynamic code, HTML sinks or document-write API
npm run test:ui           # headless Chrome against dist/ui.html (offline; TIMBERLAND_CHROME overrides the Chrome path)
npm test                  # all of the above, plus the pinned contract tests
```

`TIMBERLAND_REAL_DIR=<dir> npm run test:core` additionally runs the real-project inspection tests against local, uncommitted exports (`tokens/`, `components-historical/`, `components-stale-revision/`).

## Run it in Figma Desktop (owner steps)

Plugin development requires the Figma **desktop** app ([plugin quickstart](https://developers.figma.com/docs/plugins/plugin-quickstart-guide/)).

1. `npm ci && npm run build && npm run manifest`. This writes `dist/manifest.json` with a private development id stored in `.local/plugin-id` (gitignored). Do not share or commit the id. To use your own, pass `--id <id>` or set `TIMBERLAND_PLUGIN_ID`.
2. In Figma Desktop open any **blank scratch design file** (not a customer file; the plugin does not write, but use a scratch file anyway).
3. Menu **Plugins > Development > Import plugin from manifest…** and choose `dist/manifest.json`. *(The quickstart documents Plugins > Development; the exact "import from manifest" menu wording was not confirmed in this environment. Confirm on first run and correct this line.)*
4. Run **Plugins > Development > Timberland Design System (dev)**. The window title says *read-only*. Open **Packages** and choose the files of a token export and a component registry.
5. Unverified until first run in Figma Desktop: that a file chooser and folder chooser work inside the plugin iframe, that drag and drop of files from the desktop works, that downloads work, and that the clipboard works (the UI falls back to `execCommand('copy')`). Each is exercised in headless Chrome; none has been observed in Figma.

After every rebuild: run `npm run build`, then run the plugin again from the Plugins > Development menu.

## Safety properties (each enforced by a test)

- **Read-only.** `dist/code.js` is about 2 KiB and calls only `showUI`, `ui.resize`, `ui.postMessage`, `ui.onmessage`, `notify`, `closePlugin`, `editorType` and `root.name`. The bundle inspector fails if any node-creating, variable, library, storage, plugin-data or removal API appears. The Figma fake used in tests throws on anything else.
- **Offline.** Manifest `networkAccess.allowedDomains` is `["none"]`; the UI page carries a Content-Security-Policy with `default-src 'none'; connect-src 'none'`; a test proves `fetch`, `WebSocket` and `sendBeacon` fail and no request leaves the page.
- **Minimum permissions.** The manifest requests no permission, no capability, no proposed or private API and no menu entry. `tools/make-manifest.mjs` refuses a template that does.
- **Imported content is data.** Files are bytes parsed by the framework's strict JSON reader; nothing is evaluated; every string reaches the page through `textContent` or `setAttribute`, never HTML.
- **Typed boundary.** UI and controller exchange the small messages in `src/core/messages.ts`; both sides validate every message; package bytes never cross it.

## Layout

```
src/core/      portable domain: inspection session, token/component views, planning engine, report, messages (no Figma API, no DOM)
src/plugin/    controller, read-only host adapter, Figma fake for tests, API conformance check
src/ui/        plugin UI (browser iframe)
src/adapters/  SHA-256 adapter (@noble/hashes) substituted for the framework's single platform seam
contracts/     pinned framework contract + portable validator package (do not edit; see contracts/README.md)
fixtures/      golden corpus (generated by the framework, vendored unchanged); synthetic experiment themes
tools/         build, manifest generation, bundle inspection, screenshots, experiment tooling
docs/          this documentation; docs/experiments for the DS-04b.2 owner cards
```

See [architecture](architecture.md) and [package ingestion](package-ingestion.md).
