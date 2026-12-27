# DS-01 Figma identity experiment • 2026-12-26, run 2026-12-27

**Partial.** The owner ran the experiment on 2026-12-27 against two new synthetic files ([results](#results-2026-12-27)). Plugin-data and component-key behaviour is now measured; Variables REST access is not (403). The paragraph below describes the state before that run.

Before the run: blocked on actions only the owner can take. Nothing here was identity proof. The existing Natural Rose Figma file was read earlier (read-only) and is unsuitable: 2,215 nodes carry variable bindings and 312 have image fills, but it has no component instances, no shared plugin data and the Variables REST API returns 403. It was not modified.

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

## Results (2026-12-27)

One run against two new synthetic files (`DS01 Library`, published; `DS01 Consumer`, with the library enabled), read through a development plugin and the read-only REST tool. Raw output: [`figma-identity-result.json`](figma-identity-result.json) (probe names, markers and component keys only; no token, file key or file content). One run on one account; not repeated.

| Question | Observed |
|---|---|
| Does default REST return plugin data? | No. 0 of 21 probe nodes carried it by default. |
| Shared plugin data over REST | Returned for every probe when requested with `plugin_data=shared` (21 of 21). |
| Plugin-specific data over REST | Returned for every probe when requested with the plugin ID (21 of 21). The plugin ID is required. |
| Instance to published component key | All 9 consumer instances resolve: REST `componentId` maps through the components endpoint to the key the Plugin API reports (9 of 9). |
| Rename | Shared marker and key both survive. |
| Move into another frame | Shared marker and key both survive. |
| Duplicate | The copy carries the original's marker. Colliding markers: `first`, `second`, `Square`, `Circle`. A marker alone cannot tell original from copy. |
| Detach | Becomes a FRAME with no component key; it still carries the instance's marker (`second`). The marker would wrongly suggest it is still linked. |
| Overrides, variable bindings | Overrides appear in REST (1 on each overridden instance). Variable bindings (`boundVariables`) appear in REST (1 on each bound node), including on the detached frame. |
| Variables REST (`variables/local`) | 403 for both files. Not determined whether the plan or the token scope caused it. |

Tool limitation, not a finding: for the three library COMPONENT nodes `component_key_rest` is null because the tool resolves keys from an instance's `componentId`; component-node keys were read from the Plugin API only.

### What this supports

* Component-key continuity (instance `componentId` to published key) survives rename and move and is readable over REST. It is the usable identity channel for instances.
* Plugin data is readable over REST only on explicit request, and a marker is copied by duplication and by detach. A marker may be used as an additional hint but must not be the sole identity: it needs the component key (and type) alongside it.
* Not shown: behaviour under library republish, component rename or restructure, variants, or a consumer in a different team; Variables REST content; whether the 403 is a plan limit.

Classification: Plugin, shared and REST channels in real Figma, Verified (synthetic, one run). Published component key continuity, Verified (rename and move, instances). Rename, move, duplicate, detach, Verified. Variables REST access, Blocked (403). Automatic synchronisation feasibility, Partial.

## Classification before the run

| Capability | Class |
|---|---|
| Specimen plugin and read-only REST tool exist | Implemented |
| Comparison logic | Verified on synthetic payloads only |
| Plugin, shared and REST identity channels in real Figma | Blocked |
| Published component key continuity | Blocked |
| Rename, move, duplicate, detach behaviour | Blocked |
| Variable alias resolution and Variables REST access | Blocked |
| Automatic synchronisation feasibility | Uncertain until the experiment runs |
