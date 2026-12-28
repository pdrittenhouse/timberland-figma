# Design Sync extension

Optional, version 1.0.0, carried inside a `design-export` as `sync`. **Contract and test shape only in DS-02.** No synchronisation exists: no importer, no WordPress write, no Page Builder execution. FS-02 remains ON HOLD.

## What the extension adds

| Field | Meaning |
| --- | --- |
| `version` | Extension version; an unsupported version is rejected (`contract.unsupported-version`) |
| `scope.regions` | Coverage regions the design owns for a future sync; each must exist in `coverage.regions` |
| `anchors` | Per occurrence, the sibling `before` and `after` that locate it; both must be siblings under the same parent (`export.invalid-anchor`) |
| `fieldPaths` | Which fields of which occurrence a future sync may consider, with an ownership label (`design`, `editorial` or `protected`); the path must be a field of that occurrence (`export.invalid-field-path`) |
| `dependencies` | Digests the sync depends on, including `libraryMapDigest`, which must equal the digest of the library map in use |

## Sync companion

`sync-companion` (a separate contract, `target.kind: "synthetic-test-only"`) records, per occurrence, which recipe slot produced which block (`taipbId`, recipe slot, block, parent, order) and which fields are design- or protected-owned, plus tombstones for removed blocks. The validator checks that every block's recipe slot and block name exist in the occurrence's mapping, that every non-repeated recipe slot is present, that `taipbId`s are unique, that parents exist within the companion, and that a tombstone never names a live block.

`taipbId` is exactly 32 lowercase hex characters, matching the Page Builder's identifier. Page Builder owns real post-level bindings; the companion here is a test shape so the Page Builder side can pin compatibility fixtures.

## Safety properties tested

Missing evidence is not deletion (a removal needs explicit evidence inside a complete region); a removal that contradicts a present occurrence is an error; an occurrence listed as excluded or unsupported cannot also appear as a node of the page intent; a stale library-map digest is reported. None of these upgrades a DS-01 classification or enables a write.
