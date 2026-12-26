# button-pair reference fixture

Synthetic. No Figma content, no credentials, no real site data.

| File | Role |
|---|---|
| `baseline.export.json`, `*.export.json` | Designer-export inputs (two instances of one ordinary button) |
| `scenario.json` | The WordPress side (block tree, occurrence-to-destination mapping, tombstones, protected siblings) and six export-based runs |
| `cases.json` | 47 patch-based cases: identity (15), comparison (17), editorial preservation (15) |
| `oracle.mjs` | The reference comparison/preservation rules the cases are judged against |
| `check.mjs` | Runs every run and case; exits nonzero on any mismatch or violated invariant |
| `mutations.mjs` | Corrupts private copies of the fixture and requires `check.mjs` to fail each time (22 mutations) |

```
node check.mjs        # 56 checks
node mutations.mjs    # 22 mutations, each must be caught by an explicit FAIL line
```

## What this is, and is not

This is an audit-level **test oracle** and reference fixture. It states precisely what a correct comparison and editorial-preservation
result looks like for synthetic inputs. It is **not** the production DesignIntegration resolver or a Design Sync comparison engine,
it reads no Figma data, and passing it proves nothing about production code. A future implementation is to be held against these
cases; the oracle itself is not a dependency of any production path.

Expectations are exact: every result bucket is compared, unknown expectation keys are errors, and each case also has to satisfy
invariants that do not depend on what the case declares (applied writes equal reported changes; local, protected and structural
blocks are never altered; a result with no changes leaves the WordPress tree identical).

Movement is reported but the oracle does not apply it to the WordPress tree.
