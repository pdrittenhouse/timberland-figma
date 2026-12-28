# DS-02 interoperability report

## Distribution

The framework owns the canonical contract package. This repository vendors it unchanged under `contracts/pinned/` and records its digest in `contracts/pin.json`. `tools/contracts-verify.mjs` fails on any file added, removed or edited, and with `--against <dir>` it compares the pin with a fresh framework export. Page Builder pins only the companion fixtures it consumes and checks them against the same package digest.

## Cross-language agreement

The JS and PHP validators run every catalogue case and every generated mutant. Results are compared as canonical JSON. No differences were found. A schema keyword that either side does not implement throws, so the two cannot drift silently.

## Cross-repository agreement

* Framework to this repository: the vendored libraries load and validate the same fixtures. Plugin-side readings are converted to identity evidence and resolved by the vendored resolver.
* Framework to Page Builder: the companion fixtures use `taipbId` values that Page Builder's `ScopedContent` index accepts as durable. Duplicates and malformed ids are refused there.

## Simulated versus measured

| Source | Label | Meaning |
|---|---|---|
| `docs/audits/figma-identity-result.json` | measured | A single run on real Figma. Recorded as Partial. |
| `fixtures/contracts/plugin-readings.synthetic.json` | simulated | Twelve hand-written plugin readings. |
| Framework fixtures and the synthetic registry | simulated | Components carry readiness evidence `synthetic:ds02`. |

Passing simulated fixtures proves that the contracts handle those situations. It does not upgrade any DS-01 classification. The real button remains `needs-mapping`.

## Gates still open

Genuine rename, main-component rename with republish, republish without rename, restructure, variants, nested overrides, duplicate frames, detached versus inaccessible, and variable interchange. Each needs a real-Figma run.

## Variables transport

Structured Plugin API variable export is the primary path. REST Variables is optional and Blocked (HTTP 403). The core contracts need no REST access, authentication or network.
