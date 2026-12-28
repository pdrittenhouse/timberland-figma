# DS-02 implementation report

Status: **CONDITIONAL**. The contracts, validators, fixtures and tests are implemented and pass offline. The real-Figma gates from DS-01 remain unverified. DS-01 stays CONDITIONAL, FS-01 stays CONDITIONAL and FS-02 stays ON HOLD. Nothing here upgrades any of those.

## Scope

Contracts, schemas, offline validation, synthetic fixtures, compatibility rules, tests and documentation. There is no production runtime, no automatic sync, no WordPress hook or REST route, no model call, no live Figma write and no Page Builder execution path.

## What was built

| Repository | Change |
|---|---|
| Framework | Eleven schemas, a 151-code finding catalogue, JS and PHP validators with parity, canonical JSON and digests, identity and variable resolvers, 209 catalogue cases, a mutation harness, `design-system:validate` and `design-system:export`, and a guide. |
| This repository | A pinned copy of the contract package, a drift check, TypeScript types, an identity-evidence adapter, simulated plugin readings, 28 tests and the contract docs in `docs/contracts/`. |
| Page Builder | A pinned companion fixture set, a compatibility test and contract-version notes in the Design Sync docs. |

## Results

Updated after the final semantic validation (context documents are checked semantically before use; supplied optional identifiers are never treated as absent) — see the framework-side final review in the verification handoff folder. Numbers are from the corrected package, digest `sha256:5012f9c8…`.

| Check | Result |
|---|---|
| Catalogue cases against hand-authored expectations | 950 of 950 (576 are the identity decision table, checked against a hand-written oracle) |
| Finding codes covered by a negative case | 150 of 150 non-reserved (151 in the catalogue; `identity.detached` is reserved and never emitted) |
| JS versus PHP canonical results | 950 cases and 5465 mutants and identity attacks, no differences |
| Mutation harness | 8918 mutants, 0 surviving (5428 schema and semantic, 37 identity attacks, 3453 expectation tamperings) |
| Independent schema check (AJV 6.15) | 5683 documents compared, 0 disagreements |
| Framework Node suite | 974 of 974 |
| Framework PHPUnit, full | 1404 tests OK |
| This repository contract tests | 35 of 35 |
| This repository typecheck and pin verification | clean |
| Page Builder PHPUnit, full | 967 tests OK; JavaScript 87 of 87 |

## Known gaps in verification

* Framework `test:tools`: 2 of 604 tests fail (`project-catalogue` freshness and the Copilot entrypoint check). Both fail identically on an unmodified baseline worktree at the reviewed baseline commit, so they are pre-existing. The 15 failures reported earlier were a missing-development-dependency artefact (`.npmrc` omits dev dependencies; `npm ci --include=dev` resolved them).
* `gen:capability-index:check` is out of date identically at the baseline, because `dist/` bundle sizes are absent without a build. `test:workspace` has one failure, identical at the baseline.
* Page Builder JavaScript failures reported earlier were the same missing-development-dependency artefact (`@babel/core`), not checkout layout; all 87 tests pass after `npm ci`.
* Nothing in the Figma desktop app or the real Natural Rose file was touched.

## Provisional decisions

See the acceptance matrix and the DS-02 handoff for the full list.
