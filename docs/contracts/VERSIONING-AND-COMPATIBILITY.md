# Versioning and compatibility

Provisional. Versions are 1.0.0 across the family. They are *contract* versions: a bump says the rules a reader must follow changed, not that a project upgraded.

## Where versions live

One file in the framework, `contract-versions.json`, lists each document kind (`bundle`, `tokens`, `components`, `mapping`, `library-map`, `design-export`, `variable-export`, `page-intent`, `sync-companion`, `validation-report`) with `current` and `supported`, the `design-sync` extension, and the independent `bindingVersions`, `exportSchemaVersions` and `transformVocabulary`. Each document states its own `contract: {kind, version}`.

## Reader rules

1. A reader accepts only a version listed in `supported` for that kind and **fails closed** on any other, including a newer minor version it has not been told about (`contract.unsupported-version`).
2. A document whose declared kind differs from the kind asked for is rejected (`contract.kind-mismatch`).
3. A binding record or export schema version outside the supported list is reported and blocks import and sync.

## Change classes

| Class | Allowed | Reader obligation |
| --- | --- | --- |
| Patch | Wording, remediation text, examples | none |
| Minor | Additive and optional: a new optional field, a new `info` or `warning` code, a new allowed value a reader may ignore | Older readers still read documents that do not use it; a producer must not emit it to a consumer that has not listed the version |
| Major | Anything that changes meaning, makes a field required, removes or retargets a code, tightens a rule that used to pass, or changes an identity state's meaning | Readers must opt in |

Finding codes are append-only; a code's meaning never changes and its severity rises only in a major. Identity states and reasons are part of the contract: adding one is a minor, changing one's meaning is a major.

## Pinned distribution

The framework exports a package (`npm run design-system:export`) with a manifest of file digests and a package digest, labelled provisional and synthetic. This repository vendors it unchanged under [contracts/pinned/](../../contracts/README.md) and records the digest in `pin.json`.

* `npm run contracts:verify` fails on any changed, missing or unlisted file and on a pin mismatch.
* `node tools/contracts-verify.mjs --against <fresh framework export>` reports drift file by file.
* The vendored package runs alone from a copy of itself (tested), so independent checkouts need no sibling path.

## Schema change isolation

A component's `schemaDigest` changes only when that component's effective schema changes. That makes its mapping and its library-map binding stale and nothing else; other components still resolve as recognised. This is the DS-02 exit criterion "a changed schema invalidates the affected mapping without invalidating unrelated component identities", and a framework test enforces it with synthetic data.

## What would change these versions

Measured results for DS-01's open gates, a real project export (DS-03), or a REST Variables adapter that demonstrates equivalent semantics. Until then the contracts are provisional.
