# DS-01 identity findings: summary for independent review • 2026-12-27

Short brief for the reviewer, revised to incorporate the independent review decisions. Full report: [DS-01-FIGMA-IDENTITY-EXPERIMENT.md](DS-01-FIGMA-IDENTITY-EXPERIMENT.md). Raw output: [figma-identity-result.json](figma-identity-result.json). Overall DS-01 decision: **CONDITIONAL**. Real Figma identity experiment: **Partial**.

## Question tested

Can a node in a consumer Figma file be tied back to its source component reliably enough to drive automatic design synchronisation, and which identity channel can be trusted?

## Method

* Two new, empty synthetic files: a library (published) and a consumer (library enabled). The real Natural Rose file was not touched.
* A development plugin seeded probe nodes and read them back through the Plugin API. Each node carried a shared marker and a plugin-private marker.
* A read-only REST tool (GET only) fetched each file three ways (default, `plugin_data=shared`, `plugin_data=<plugin id>`, all at `depth=6`), plus the `/components` and Variables endpoints, and compared the Plugin API and REST views per node. Component keys are resolved from the `components` map in the file response; the `/components` endpoint answered 200 but the comparison does not consume it.
* Probes: instances, a renamed instance, an overridden label, a nested icon swap, a duplicate, a detached copy and a moved instance. 16 probe nodes (4 library, 12 consumer). One run, one account, one point in time. The tool's self-test is not evidence and was not counted.

## Findings, classified separately

| # | Finding | Class |
|---|---|---|
| 1 | Default REST returns no plugin data (0 of 16). | Verified (one run) |
| 2 | Shared data needs `plugin_data=shared`; plugin-specific data needs the plugin ID. | Verified (one run) |
| 3 | `componentId` resolves to the published key via the file response's `components` map: 9 of 9 instances. | Verified (one run) |
| 4 | Move: marker and key survive (marker set before the move). | Verified (one run) |
| 5 | Rename continuity. The probe assigns the marker after renaming; there is no before-and-after reading. | **Uncertain (not tested as previously stated)** |
| 6 | Duplicate copies the marker; markers collide. | Verified (one run) |
| 7 | Detach: becomes a FRAME, no `componentId` in REST, marker kept. | Verified (one run) |
| 8 | Distinguishing a detached node from inaccessible or incomplete identity evidence (map entry missing, permission, `depth=6` cut-off). | Missing |
| 9 | Overrides (5 of 9 instances) and `boundVariables` appear in REST. | Verified (one run) |
| 10 | Variables REST returned 403 for both files; plan versus token scope undetermined. | Blocked |

## Review decisions incorporated

1. **Overall: Partial**, with the individual results classed as above.
2. **Recognition is not occurrence identity.** Component key plus node type is acceptable for recognising a published component only. A separate occurrence identifier is required.
3. **Versioned component bindings** (occurrence identifier, key, node type, binding schema version, export schema version), with schema-compatibility checks. A reader refuses an unknown major version.
4. **Detached is a distinct, review-required state**, and it is separate from identity evidence that is inaccessible or incomplete, which must not be reported as detachment.
5. **Variables:** structured Plugin API exports are the primary interchange. REST Variables is optional. The 403 stays Blocked.
6. **Rename claim corrected** (finding 5). A genuine before-and-after rename experiment is a remaining requirement.
7. **Key-resolution description corrected** (finding 3 and the method).
8. **Acceptance gates for automatic synchronisation:** rename before and after, library republish, component restructure, variants, nested override, duplicate frame, detached versus unreadable, and Variables access. See the experiment report. Until each has a recorded run, automatic synchronisation is not accepted.

## What is not shown

Library republish, restructure, variants, nested-override attribution, duplicate-frame handling, a consumer in another team, scale, Variables content, and whether a key can change over a component's life. The files are synthetic and tiny.

## DS-02 position

Contract and fixture design may proceed, including provisional identity contracts, because they need no further Figma evidence. Acceptance of automatic synchronisation is withheld until the gates above pass. The production DesignIntegration is not built.

## Handling notes

The two test files, plugin ID and token are the owner's and are not recorded here. The token was never written to a file or shared; the REST tool never prints it. The result file holds probe names, markers and component keys of the synthetic files only.
