# Timberland Design System plugin (developer preview, DS-04b.1)

A standalone Figma plugin that **reads** Timberland project exports from files you choose and reports whether they can be trusted. It needs no WordPress, AI Page Builder, AI model, Figma REST access, access token or hosted service, makes no network request, and **cannot modify a Figma document**: its controller has no operation that creates, changes, deletes, stores or publishes anything.

Status: DS-04b.1 foundation. Not published. Component generation, variable creation, library publishing and synchronisation do not exist yet (DS-04b.2 and later).

Installing, rebuilding, reinstalling and removing the development plugin in Figma Desktop: see [manual-installation.md](manual-installation.md).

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
npm run manifest          # (re)write dist/manifest.json from the stored local identity; --status, --adopt <file>, --id <id>, --generate-local-id
npm run typecheck         # four TypeScript projects: contracts, core+controller, UI, Figma typings conformance
npm run test:core         # portable core, parity with the framework, controller, tooling, experiments
npm run inspect:bundle    # the built plugin contains no Node runtime, network, dynamic code, HTML sinks or document-write API
npm run test:ui           # headless Chrome against dist/ui.html (offline; TIMBERLAND_CHROME overrides the Chrome path)
npm test                  # all of the above, plus the pinned contract tests
```

`TIMBERLAND_REAL_DIR=<dir> npm run test:core` additionally runs the real-project inspection tests against local, uncommitted exports (`tokens/`, `components-historical/`, `components-stale-revision/`).

## Run it in Figma Desktop (owner steps)

Plugin development requires the Figma **desktop** app ([plugin quickstart](https://developers.figma.com/docs/plugins/plugin-quickstart-guide/)).

**The plugin id.** Figma's [manifest documentation](https://developers.figma.com/docs/plugins/manifest/) says the id "will be assigned to you by Figma" and is obtained with **Plugins > Development > New plugin**, which creates a manifest with a new id. The documentation does **not** state whether Figma Desktop accepts a manifest carrying an id it did not assign, and does not document an "import plugin from manifest" menu item. This repository therefore never invents an id silently, never commits one, and keeps the one you configure across every build.

1. `npm ci && npm run build`. This works on a clean checkout with no identity; it reports that no manifest was written.
2. **Owner step (the only one that needs you):** in Figma Desktop open any blank scratch design file and choose **Plugins > Development > New plugin**, create any throwaway plugin (the sample content is irrelevant), and note where Figma saved its `manifest.json`.
3. `npm run manifest -- --adopt <path to that manifest.json>`. This copies **only the id** into `.local/identity.json` (gitignored) and writes `dist/manifest.json`. `npm run manifest -- --status` says whether an identity is configured without printing it.
4. Run the plugin from the **Plugins > Development** menu using the manifest at `dist/manifest.json`. How Figma Desktop attaches a manifest to that menu is not documented in the pages reviewed: the usual route is the Development menu's import entry, **unconfirmed**. Record what you see. If Figma will not take `dist/manifest.json` directly, copy `dist/code.js`, `dist/ui.html` and `dist/manifest.json` into the folder Figma created in step 2 (replacing its manifest.json with ours **after** step 3 so the id is the same) and run that plugin.
5. Alternative, **unverified**: `npm run manifest -- --generate-local-id` invents a random id (labelled `unverified-local`). Whether Figma accepts it is exactly what step 4 would measure.

After every rebuild (`npm run build` or `npm run build:dev`) `dist/manifest.json` is rewritten from the stored identity; run the plugin again from the Development menu. Never share or commit `.local/` or `dist/manifest.json`.

Unverified until first run in Figma Desktop: the import route above, that a file chooser and a folder chooser work inside the plugin iframe, that drag and drop of files from the desktop works, that downloads work, and that the clipboard works (the UI falls back to `execCommand('copy')`). Each is exercised in headless Chrome; none has been observed in Figma. The acceptance checklist is DS-04B1-DESKTOP-ACCEPTANCE.md in the verification folder.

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
docs/          this documentation; docs/experiments for the identity-experiment owner cards (an owner-operated track; see its roadmap note)
```

See [architecture](architecture.md) and [package ingestion](package-ingestion.md).
