# DS-02 acceptance matrix

"Pending" means the item depends on real-Figma evidence or a later phase. It is not claimed.

| # | Requirement | Contract or code | Evidence | Status |
|---|---|---|---|---|
| 1 | Component key plus node type recognizes definitions only, never occurrence identity or authority | `identity` rules, `COMPONENT-IDENTITY.md` | catalogue identity cases, mutation attacks | Done (simulated) |
| 2 | Occurrence identity contract with 11 labelled identifiers | `COMPONENT-IDENTITY.md`, components schema | schema and identity cases | Done, provisional |
| 3 | Machine-readable identity states, at least 12 situations, review required unless recognized, no destructive authority | identity resolver (JS and PHP) | 17 simulated readings, 576-row decision table, `authorizes` false everywhere | Done (simulated). Confirmed detachment is **not obtainable** under the 1.0.0 evidence contract |
| 4 | DS-01 treated as a single observation, nine gates unverified, simulated fixtures never upgrade DS-01 | interoperability report, `[simulated]` labels | tests assert labels | Done. Gates **Pending** |
| 5 | Plugin API export primary, REST optional and Blocked, core works offline | variable-export schema, variable resolver | offline test run | Done |
| 6 | No runtime, sync, hooks, model calls, Figma writes or PB execution | inert-layer test in framework | grep test passes | Done |
| 7 | Traceability and provisional-decision list | DS-02 handoff | handoff | Done |
| 8 | Schemas, fixtures, pin | framework and `contracts/` | pin verify | Done |
| 9 | Button and nested accordion fixtures with key maps, node ids, transformations, viewports, expected review | framework fixtures | catalogue | Done (synthetic) |
| 10 | Validators report severity, code, node, property, expected value and remediation | findings catalogue | 148 non-reserved codes covered (149 listed) | Done |
| 11 | JS and PHP comparison, scripts and tests | `parity.mjs`, `package.json` scripts | 0 differences | Done |
| 12 | Changed schema invalidates affected mapping but not unrelated identities | framework isolation test | passes | Done |
| 13 | Real project export, REST Variables equivalence | none | none | **Pending** (DS-03 and later) |
| 14 | Supplied binding identifiers agree with the resolved definition (review DS02-R01) | `identity.contradictory`, `binding-*-mismatch` reasons | catalogue, decision table, mutants | Done (simulated) |
| 15 | An INSTANCE needs affirmative component-map evidence (review DS02-R02) | decision table | 576 rows in both languages | Done (simulated); Plugin API and REST semantics documented, real behaviour unverified |
| 16 | A prior binding never proves detachment (review DS02-R03) | `suspected-detachment`, `detached` reserved | catalogue, mutants | Done (conservative); trustworthy history is **Pending** a future contract |
| 17 | Missing or malformed validation context never yields an accepted result | `context.missing`, `context.invalid` | catalogue, mutants | Done |
