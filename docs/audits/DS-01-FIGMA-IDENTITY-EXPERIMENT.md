# DS-01 Figma identity experiment • 2026-12-26, run 2026-12-27

**Partial.** The owner ran the experiment on 2026-12-27 against two new synthetic files ([results](#results-2026-12-27)). Most plugin-data and component-key behaviour is measured, each result classed separately; rename continuity is not established, occurrence identity is not designed or tested, and Variables REST access is Blocked (403). The paragraph below describes the state before that run.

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

One run against two new synthetic files (a published library, and a consumer with the library enabled), read through a development plugin and the read-only REST tool. Raw output: [`figma-identity-result.json`](figma-identity-result.json) (probe names, markers and component keys only; no token, file key or file content). One run on one account; not repeated. **Overall: Partial.** Each measured result carries its own class below; the overall class is not an average of them.

### Measured results, classified separately

| # | Result | Class |
|---|---|---|
| 1 | Default REST returns no plugin data (0 of 16 probe nodes). | Verified (one run, synthetic) |
| 2 | Shared plugin data is returned with `plugin_data=shared`; plugin-specific data only with the plugin ID (16 of 16 each). | Verified (one run, synthetic) |
| 3 | An instance's `componentId` resolves to a published component key through the `components` map in the file response (the tool reads the file at `depth=6`). 9 of 9 consumer instances matched the key the Plugin API reported. | Verified (one run, synthetic) |
| 4 | The separate `/components` endpoint answered 200 but the comparison does not consume it. | Not used (no claim made) |
| 5 | Move into another frame: marker and key both survive. The marker was assigned before the move, so this is a genuine before-and-after. | Verified (one run, synthetic) |
| 6 | Rename continuity. The probe renames the instance and only then assigns its marker, and the key is read once after renaming. There is no before-and-after reading. | **Uncertain: not tested as previously claimed** |
| 7 | Duplicate: the copy carries the original's marker. Colliding markers: `first`, `second`, and the nested `Square` and `Circle`. | Verified (one run, synthetic) |
| 8 | Detach: the node becomes a FRAME, the REST node has no `componentId`, and it keeps the marker. | Verified (one run, synthetic) |
| 9 | Telling a detached node apart from a node whose identity evidence is inaccessible or incomplete (missing from the components map, permission-limited, or cut off by the `depth=6` read). | Missing |
| 10 | Overrides appear in REST on 5 of 9 consumer instances; `boundVariables` appears on each bound node, including the detached frame. | Verified (one run, synthetic) |
| 11 | Variables REST (`variables/local`) returned 403 for both files. Plan limit versus token scope is undetermined. | Blocked |
| 12 | Library COMPONENT nodes show no REST key in the result: a tool limitation (keys are resolved from an instance's `componentId`), not a finding about Figma. | Tool limitation |

### What this supports, and what it does not

* **Published component recognition.** Component key plus node type is acceptable for recognising which published component an instance points to (results 3, 5, 8). It is not an identity for a particular occurrence.
* **Occurrence identity is a separate thing and is not established.** Two nodes can share a marker (result 7) and a detached node keeps its marker (result 8), so a marker, a key, or both cannot name one placed occurrence. A separate occurrence identifier, assigned by the synchronisation and recorded in a versioned binding, is required (see the next section). Nothing in this run tests such an identifier.
* **Detached is a state that needs a person.** A node with no `componentId` is reported as detached and review-required. It is a different state from identity evidence that could not be read (result 9), which must not be reported as detachment.
* **Variables.** Structured Plugin API exports are the primary interchange for variables. REST Variables access is optional, and its 403 stays Blocked.

## Provisional identity contract (design requirement, not implemented, not tested)

1. **Recognition** = component key + node type, with the binding's library or component version recorded alongside.
2. **Occurrence identity** = a separate identifier per placed occurrence, written by the synchronisation (shared plugin data) and recorded in the binding. Two live nodes presenting the same occurrence identifier are a duplicate-occurrence state and need review; the marker is never the sole identity.
3. **Versioned component bindings** record the occurrence identifier, component key, node type, a binding schema version and an export schema version. A reader refuses a schema major version it does not know, and states the refusal.
4. **States:** linked, detached (review required), identity unreadable (review required, reported as such, never as detached), duplicate occurrence (review required).
5. **Variables** come from a structured, versioned Plugin API export (collections, modes, variables, aliases). REST Variables is an optional cross-check only.

## Remaining verification requirements (acceptance gates for automatic synchronisation)

Automatic synchronisation is not accepted until each of these has a recorded run. The identity design and fixtures may proceed without them; acceptance may not.

| Gate | What to run |
|---|---|
| Rename, before and after | Assign a marker to an instance, read it, rename the instance, read again; repeat with the main component renamed in the library and the library republished. |
| Library republish | Change and republish the library; confirm component keys, instance links and bindings in the consumer afterwards. |
| Component restructure | Move or restructure the main component (nested change, property add or remove) and republish; read the consumer. |
| Variants | A variant set: key per variant versus per set, variant switch on an instance, property overrides. |
| Nested override | An override inside a nested instance, readable and attributable to the right occurrence. |
| Duplicate frame | Duplicate a frame that contains several marked instances; show the identifier collisions and that they are detected. |
| Detached versus unreadable | Produce a genuinely detached node and an inaccessible or incomplete identity read (for example a component missing from the map, or a read cut off by depth), and show the two states are distinguished. |
| Variables access | Resolve the 403 (plan or scope), or confirm the Plugin API export as the only variable source. |

## Classification before the run (historical)

| Capability | Class |
|---|---|
| Specimen plugin and read-only REST tool exist | Implemented |
| Comparison logic | Verified on synthetic payloads only |
| Plugin, shared and REST identity channels in real Figma | Blocked |
| Published component key continuity | Blocked |
| Rename, move, duplicate, detach behaviour | Blocked |
| Variable alias resolution and Variables REST access | Blocked |
| Automatic synchronisation feasibility | Uncertain until the experiment runs |
