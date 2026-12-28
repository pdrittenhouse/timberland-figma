# Manual installation of the development plugin (Figma Desktop)

This is the developer guide for building the Timberland read-only development plugin from this repository and loading it into **Figma Desktop**. It
covers first installation, rebuilding, reinstalling and removal. It never contains a plugin id, a Figma file key, a token or a machine-specific path:
wherever one is needed this guide says where it comes from.

> Scope: DS-04b.1 only. The plugin is **read-only and offline**. It reads token and component exports you choose, validates them and describes
> what a future version would do. It cannot create, change or delete anything in a Figma document, and its manifest requests no permission and no
> network (`networkAccess.allowedDomains` is `["none"]`).

Commands below are the repository's own `npm` scripts (see `package.json`). They are run from the repository root.

## 1. Prerequisites

| Need | Detail |
|---|---|
| Figma Desktop | The plugin loads as a *development plugin*. The browser version of Figma cannot import a local plugin manifest. |
| Node.js | A current LTS release (the repository is developed on Node 22). `node --version` must work in the terminal you use. |
| npm | Installed with Node. |
| Google Chrome | Only for the browser tests (`npm run test:ui`). Not needed to build or run the plugin. Set `TIMBERLAND_CHROME` if Chrome is not in the default macOS location. |
| Exports to load | A token export (DS-03) and a component registry (DS-04a) produced by the framework exporters. Loading them is covered in section 8. |

Assumption: you have this repository checked out in a folder of your choice. Nothing here depends on where. Use the folder's real path wherever
`<repo>` appears.

## 2. Install dependencies

```bash
cd <repo>
npm ci
```

`npm ci` installs exactly what `package-lock.json` pins. Use `npm install` only when you intend to change dependencies.

## 3. Build

| Command | Result |
|---|---|
| `npm run build` | Production build into `dist/` (minified). |
| `npm run build:dev` | Development build into `dist/` (readable, with an inline source map). |

Both commands also rewrite `dist/manifest.json` **if a plugin identity is configured** (section 4). Neither command creates, changes or deletes the
identity. A build with no identity still succeeds; it just has no `dist/manifest.json` to import.

### What the build produces

```
<repo>/
  plugin/manifest.template.json      committed; carries the placeholder id __PLUGIN_ID__, never a real id
  .local/identity.json               gitignored; your plugin id, created by `npm run manifest`
  dist/                              gitignored; everything below is generated
    manifest.json                    the file Figma imports (template + your id)
    code.js                          the plugin controller (a few KiB; read-only)
    ui.html                          the whole user interface in one file (scripts, styles, validators inlined)
    core.mjs, plugin-test.mjs        build by-products used by the tests; Figma ignores them
    bundle-inspection.json           written by `npm run inspect:bundle`
```

Figma needs exactly three files: `manifest.json`, `code.js` and `ui.html`, side by side in `dist/`. `.local/`, `dist/`, `manifest.json` and
`*.local.json` are all gitignored: none of them can be committed by accident.

## 4. The plugin identity (`manifest.json`)

Figma identifies a development plugin by the `id` in its manifest. The id is private to the machine that owns the plugin. Keep it out of commits,
issues, screenshots and chat.

Check what is configured (this never prints the id):

```bash
npm run manifest -- --status
```

### Adopt an id Figma generated (supported path)

1. In Figma Desktop choose **Plugins > Development > New plugin** and create any throwaway plugin. Figma writes a `manifest.json` containing an id
   it assigned.
2. Store that id for this repository:

   ```bash
   npm run manifest -- --adopt <path to the manifest.json Figma wrote>
   ```
3. Rebuild (`npm run build`). `dist/manifest.json` now carries your id.

### Other ways to supply an id

| Command | Use |
|---|---|
| `npm run manifest -- --id <id>` | Store an id Figma assigned to you. |
| `TIMBERLAND_PLUGIN_ID=<id>` in the environment | Use an id for one shell without storing it. |
| `npm run manifest -- --generate-local-id` | Opt-in: invent a random id. Figma's documentation says the id is assigned by Figma and does not say that an invented one is accepted, so treat this route as unverified on your machine. |

### Preserving an existing identity

**Never delete `.local/identity.json` or change the id while the plugin is imported.** The id is what ties your imported development plugin to the
files in `dist/`. Builds leave it alone. If you re-clone the repository, copy `.local/identity.json` across (or `--adopt` the manifest Figma
already holds) instead of creating a second plugin.

## 5. Import the plugin into Figma Desktop

1. Build (`npm run build`) and confirm `dist/manifest.json`, `dist/code.js` and `dist/ui.html` exist.
2. In Figma Desktop open any design file. **Plugins > Development > Import plugin from manifest…** (menu wording as shown in Figma Desktop; check
   Figma's current plugin documentation if it differs).
3. In the file chooser select **`dist/manifest.json`**.

   Choosing the wrong manifest is the usual mistake. The repository has other files named `manifest.json` (the token and component packages you load
   *into* the plugin, and `plugin/manifest.template.json`). The one Figma needs is `manifest.json` **inside `dist/`**.
4. Launch it from **Plugins > Development > Timberland Design System (dev)**.

### Finding the folder in the macOS file chooser

* Press **Command-Shift-G** in the chooser and paste the full path of `<repo>/dist`, then press Return.
* **Hidden folders.** If any folder on the path starts with a dot (for example a `.development` folder), the chooser hides it. Press
  **Command-Shift-.** (period) in the chooser to show hidden files, or use Command-Shift-G with the full path.
* **Hidden extensions.** Finder may show `manifest` instead of `manifest.json`. Turn on *Finder > Settings > Advanced > Show all filename
  extensions*, or rely on the file *kind* column (JSON) and the folder (`dist`).

## 6. Rebuild and reimport

| Situation | What to do |
|---|---|
| You changed the source and rebuilt | Close the plugin window and launch it again from **Plugins > Development**. Figma reads `code.js` and `ui.html` from `dist/` each time it launches. No reimport is needed. |
| Figma still shows old behaviour | Close the plugin, then run it again. If it persists, remove and reimport (below). |
| You changed the **manifest** (name, id, network or other fields) | Reimport the manifest: **Plugins > Development > Import plugin from manifest…** and choose `dist/manifest.json` again. |
| You moved or re-cloned the repository, or `dist/` was deleted and recreated at another path | Reimport, because Figma remembers the folder. |
| You rebuilt but `dist/manifest.json` is missing | Configure an identity (section 4) and rebuild. |

A reimport with the *same id* updates the existing development plugin rather than creating a second one.

## 7. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| **No `dist/manifest.json`** | No identity configured. Run `npm run manifest -- --status`; follow section 4; rebuild. |
| `npm run build` prints a notice about a missing identity | Same: the build is complete, only the manifest is withheld. |
| Figma says the manifest is invalid or the plugin id is invalid | The id is not one Figma accepts. Create a plugin with **Plugins > Development > New plugin**, `--adopt` its manifest, rebuild, reimport. |
| The file chooser will not let you select the manifest | You are inside the wrong folder, or the chooser hides the dot-folder on the path (section 5). |
| The plugin opens but loading a package does nothing | Select **all** files of the package (section 8). The Packages tab lists which members are missing. |
| A package is "Rejected" | Open **Diagnostics**: every finding says what is wrong and what to do. A package in the wrong slot is refused, never guessed. |
| A comparison is "Blocked" | One of the two selections was rejected. **Open Diagnostics** from the message: the findings are labelled *Loaded packages* or *Newer selection*. |
| **Console shows font errors** for `static.figma.com` | See "Console font errors" below. |
| Console shows errors for LaunchDarkly, Statsig, Datadog or other Figma vendors | These are Figma's own telemetry and feature-flag requests. They are not made by this plugin, which makes no network request. |

### Console font errors

If Figma's developer console shows Content Security Policy errors such as `font-src data:` for Inter web fonts on `static.figma.com`:

* The plugin's own page names no web font, defines no `@font-face` and uses the system font stack; the bundle inspection fails the build if that changes.
* **Known Figma Desktop host behaviour (controlled reproduction).** An empty plugin UI that contains no Timberland code, with the manifest's
  `themeColors` on or off, produces the same 36 blocked font URLs as this plugin. Figma injects 18 `@font-face` rules into the plugin frame, and Chromium logs
  a violation for every `@font-face` URL a document defines that its CSP forbids, whether or not any text uses the font (also measured in headless
  Chromium by the browser tests). The messages are therefore expected and harmless here.
* The page's CSP deliberately keeps `font-src data:`, `connect-src 'none'` and `allowedDomains: ["none"]`. Do not loosen them, do not allow Figma hosts, and do not try to suppress the messages.

## 8. Load token and component exports

Open the **Packages** tab. There is one card per package: **Token export (DS-03)** and **Component registry (DS-04a)**. Each card accepts:

* **Choose files…** (a native chooser; select every file of the package),
* **Choose folder…** (the package folder),
* **drag and drop** of the files onto the card.

Each card shows one status line: how many files were selected and whether the package was **Accepted** or **Rejected**. The plugin shows file *names*
only, never paths. A token export holds `tokens.json`, `diagnostics.json` and `manifest.json`; the component registry holds six files listed on its
card.

**Historical versus stale evidence.** A component registry exported against the revisions its runtime evidence was captured at shows its reviewed
components as *Ready*. The same registry exported at newer source revisions keeps the package valid, but the components whose runtime evidence no
longer matches become *Blocked*. That is a freshness statement, not a package error. Overview > Status keeps *package integrity* and *runtime
evidence freshness* separate.

## 9. Simulations, comparisons and reports

* **Change preview** shows what a future version would need. With no destination evidence every item is *Unverified*. The three **Simulate**
  options use a synthetic destination (empty, already matching, or drifted) so you can see each outcome; they are labelled as simulations and
  say nothing about the open Figma document.
* **Compare with a newer export** compares two exports of one project. Choose the newer token export and/or component registry. Only scopes that
  both selections hold and accept are compared; an omitted package never implies that anything was created or removed. A rejected selection blocks
  the comparison: **no change is proposed**, and the message names the failing selection.
* **Diagnostics** shows findings for the loaded packages, and, when a comparison selection exists, a switch between *Loaded packages (earlier
  selection)*, *Comparison selection (newer)* and *Both selections*. Each finding belongs to exactly one selection.
* **Copy report** and **Download report** produce the same JSON: identities, counts, findings (labelled by selection), the comparison status and
  the plan summary. No file contents and no file-system paths. The report format is `timberland-plugin-validation-report/1` with
  `schemaRevision` 2; revision 2 only *adds* members (`comparison`, `totalsAllSelections`, `findings[].selection`) and leaves every `/1` member
  unchanged.

## 10. Limitations

* Read-only: **Apply is unavailable** and cannot be enabled from this build.
* The plugin does not inspect the open Figma document. Whether any component or variable exists in Figma is **unknown** to it.
* No network, no file-system access beyond the files you choose, no storage.
* Registry "Ready" is a statement about the WordPress framework (reviewed mapping plus runtime evidence). It is not Figma availability.

## 11. Remove the development plugin safely

1. In Figma Desktop open **Plugins > Development**, find *Timberland Design System (dev)*, and use its menu to **Remove** it. This removes only the
   development registration. It does not touch your design files.
2. To start over locally: `rm -r <repo>/dist` is safe (it is generated). **Keep `.local/identity.json`** unless you intend to retire the identity; with
   it, `npm run build` regenerates a matching `dist/manifest.json` and a reimport reuses the same plugin.
3. To retire the identity entirely: remove the plugin from Figma first, then delete `.local/identity.json`.

Removing the plugin never deletes anything from the exports you loaded: they are read-only inputs.
