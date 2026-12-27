# DS-01 Figma identity experiment • 2026-12-26

**Blocked** on actions only the owner can take. Nothing here is identity proof. The existing Natural Rose Figma file was read earlier (read-only) and is unsuitable: 2,215 nodes carry variable bindings and 312 have image fills, but it has no component instances, no shared plugin data and the Variables REST API returns 403. It was not modified.

## What is ready

* **Specimen plugin** (`tools/identity-probe/`): a development plugin with three commands. *Seed empty synthetic library* creates a button component with Auto Layout, a TEXT property (`Label`), an INSTANCE_SWAP property (`Symbol`) over two icon components, a primitive colour variable, a semantic alias bound to the button fill, and both shared and plugin-private metadata. *Seed empty synthetic consumer* creates two instances of the published button, a renamed instance, an overridden label, a nested icon swap, a duplicate, a detached copy and a moved instance. *Read probe identities* prints each probe node's Plugin API reading. It refuses to run in a file that is not an empty page named `DS01 Library` or `DS01 Consumer`, so it cannot touch another file. It compiles cleanly under TypeScript 5.9.3 with `@figma/plugin-typings` 1.143.0.
* **`tools/figma-identity-rest.mjs`**: a read-only REST comparison. It reads the token from `FIGMA_ACCESS_TOKEN`, issues only GET requests to `api.figma.com`, never prints the token, and records counts and per-probe results rather than file content. Its `--self-test` checks the comparison logic on built-in payloads and states that this is not evidence.

## What the experiment will establish

For each probe node: whether the shared marker and the plugin-specific marker are returned by default REST, by `plugin_data=shared`, and by `plugin_data=<plugin id>`; whether the instance's `componentId` resolves to the Plugin API's published component key; how renaming, moving, duplicating and detaching change those channels; whether overrides, variable bindings and aliases appear; and which Variables endpoints answer for this account. The tool's `summary.operations` block records the result per operation. A clone copies plugin data, so a shared marker alone cannot separate an original from its duplicate; the duplicate probe measures exactly that.

## Minimum steps for the owner

No credential goes in chat or in a file in this repository.

1. In Figma, create two **new, empty** design files (one page each, nothing on the page) named exactly `DS01 Library` and `DS01 Consumer`, in a team or draft space used only for tests. Do not use the Natural Rose file.
2. In the Figma desktop app choose Plugins, Development, *New plugin…*, then create a plugin from the empty template so Figma assigns it an ID. Note that ID from the generated manifest. Replace the generated `manifest.json` with `tools/identity-probe/manifest.template.json`, put your assigned ID in `id`, and put `tools/identity-probe/code.js` beside it (it is compiled from `code.ts` with `npx tsc -p .` after `npm ci`).
3. In `DS01 Library` run *Seed empty synthetic library*, then publish the library (Assets panel, Publish). Run *Read probe identities* and save the panel text as `library.json`.
4. In `DS01 Consumer` enable the published library, run *Read probe identities* once in the library first (it stores the component keys), then run *Seed empty synthetic consumer*. Save the panel text as `consumer.json`.
5. Create a personal access token with read-only scopes (file content; library content; file variables if your plan allows it) and export it in your own terminal only: `export FIGMA_ACCESS_TOKEN=...`.
6. Run `node tools/figma-identity-rest.mjs --library-file <key> --consumer-file <key> --plugin-id <id> --library-readings library.json --consumer-readings consumer.json --out result.json` and return `result.json`. It holds no token and no file content beyond probe names.

## Classification

| Capability | Class |
|---|---|
| Specimen plugin and read-only REST tool exist | Implemented |
| Comparison logic | Verified on synthetic payloads only |
| Plugin, shared and REST identity channels in real Figma | Blocked |
| Published component key continuity | Blocked |
| Rename, move, duplicate, detach behaviour | Blocked |
| Variable alias resolution and Variables REST access | Blocked |
| Automatic synchronisation feasibility | Uncertain until the experiment runs |
