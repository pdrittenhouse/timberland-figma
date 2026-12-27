# DS-01 identity findings: summary for independent review • 2026-12-27

Short brief for the reviewer. Full report: [DS-01-FIGMA-IDENTITY-EXPERIMENT.md](DS-01-FIGMA-IDENTITY-EXPERIMENT.md). Raw output: [figma-identity-result.json](figma-identity-result.json). Overall DS-01 decision: **CONDITIONAL**.

## Question tested

Can a node in a consumer Figma file be tied back to its source component reliably enough to drive automatic design synchronisation, and which identity channel can be trusted?

## Method

* Two new, empty synthetic files: a library (published) and a consumer (library enabled). The real Natural Rose file was not touched.
* A development plugin seeded probe nodes and read them back through the Plugin API. Each node carried a shared marker and a plugin-private marker.
* A read-only REST tool (GET only) then fetched both files three ways (default, `plugin_data=shared`, `plugin_data=<plugin id>`) plus the components endpoint and the Variables endpoint, and compared the two views per node.
* Probes: two instances, a renamed instance, an overridden label, a nested icon swap, a duplicate, a detached copy and a moved instance. 16 probe nodes in total (4 library, 12 consumer).
* One run, one account, one point in time. The tool's self-test is not evidence and was not counted.

## Findings

| # | Finding | Class |
|---|---|---|
| 1 | Default REST returns no plugin data (0 of 16 nodes). Shared data needs `plugin_data=shared`; plugin-specific data needs the plugin ID. Both returned for 16 of 16 when requested. | Verified (one run) |
| 2 | An instance's `componentId` resolves through the components endpoint to the published component key. 9 of 9 consumer instances matched the key the Plugin API reported. | Verified (one run) |
| 3 | Rename and move: key and marker both survive. | Verified (one run) |
| 4 | Duplicate: the copy carries the original's marker, so markers collide (`first`, `second`, plus nested `Square`, `Circle`). A marker cannot tell original from copy. | Verified (one run) |
| 5 | Detach: the node becomes a FRAME with no component key but keeps the marker. A marker alone would report a detached node as still linked. | Verified (one run) |
| 6 | Overrides and variable bindings appear in REST (overrides on 5 of 9 consumer instances; bindings on each bound node, including the detached frame). | Verified (one run) |
| 7 | Variables REST (`variables/local`) returned 403 for both files. Plan limit versus token scope is undetermined. | Blocked |
| 8 | Library COMPONENT nodes show no REST key in the result. This is a tool limitation (it resolves keys from an instance's `componentId`), not a finding about Figma. | Tool limitation |

## What this supports

* Identity for an instance should be component key plus node type. The marker may be kept as a hint and must never be the sole identity.
* A node with no component key (detached, or a frame) must be treated as unlinked regardless of its marker.
* Automatic synchronisation feasibility: **Partial**. Key-based matching of instances looks feasible; variable synchronisation is not shown.

## What is not shown

Library republish, component rename or restructure, variants, a consumer in another team, a larger file, Variables content, and whether a key can change over a component's life. The files are synthetic and tiny, so scale and performance are untested.

## Questions for the reviewer

1. Is component key plus type an acceptable identity contract, given findings 4 and 5? Is a version or republish counter also needed?
2. Should a detached node be reported as a distinct state (unlinked) or as a failure?
3. Is the one-run evidence enough to design on, or should republish and restructure be tested before DS-02 scoping?
4. For the Variables 403: block variable sync until access is confirmed, or design around the Plugin API as the only variable source?

## Handling notes

The two test files, plugin ID and token are the owner's and are not recorded here. The token was never written to a file or shared; the REST tool never prints it. The result file holds probe names, markers and component keys of the synthetic files only.
