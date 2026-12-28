# Package selection and ingestion

## Model

Two **slots**, one package each, chosen as files or a folder:

| Slot | Package | Members |
|---|---|---|
| Token export | DS-03 `design-system:tokens extract` | tokens.json, diagnostics.json, manifest.json |
| Component registry | DS-04a `design-system:components generate` | components.json, mappings.json, schema-sources.json, diagnostics.json, inventory.json, manifest.json |

The packages share file names (manifest.json, diagnostics.json), so they can never be one flat selection. The slot says which package is expected; the **kind is read from manifest.json** (exporter name) and a package in the wrong slot is refused, never guessed. No new transport or envelope exists: DS-03 and DS-04a artifacts, identities and digests are consumed exactly as the exporters wrote them.

Either package can be inspected alone. **Full compatibility is reported only when both are accepted and the component package was built from exactly the token document supplied.** A component package alone is never "compatible": ready components with token dependencies are refused without a token document (`token.document-required`).

## Compatibility states

| State | Meaning |
|---|---|
| empty | nothing selected |
| rejected | a selected package failed a check; nothing from it is trusted or listed |
| tokens-only | token package accepted |
| unverified-tokens | component package accepted, no token package: dependencies not verified |
| dependencies-verified-document-differs | both accepted, every referenced token verifies, but the token document is not the exact one used at export (warning `token.document-identity-differs`) |
| full | both accepted, exact token document |

## What is checked (all by the framework's portable/inspect.mjs)

- **Admission.** Plain file names only (no separators, traversal, leading dot, control characters, non-NFC); each name once; members outside the package definition refused; all members present; at most 4 MiB each; strict UTF-8 JSON (duplicate keys, depth and unsupported numbers refused); each member an object.
- **Manifest contract identity.** `manifest.contract` must name the package's kind and a well-formed `MAJOR.MINOR.PATCH` version that the pinned contract declaration lists as supported (a newer minor or patch is refused until the pin lists it), and must agree with the primary document (`tokens.json` or `components.json`). A missing, null, non-text, blank, whitespace-only or malformed version, an unsupported version, or a disagreement is a rejection (`package.contract-missing`, `-malformed`, `-unsupported-version`, `-disagreement`). `exporter.version` is the version of the exporting tool, is required to be present, and is deliberately **never compared** with the contract version: an exporter can change without the contract changing, and the reverse. No second list of versions exists in the plugin.
- **Integrity.** Exporter identity, manifest format, contract kind, integrity metadata, every member's bytes against the manifest, recorded token document and content digests, token count.
- **Contracts.** DS-02 tokens, components and mapping, including supported versions.
- **Package.** DS-04a R01 to R05: schema sources complete and reproducing their digests, identities and mapping revisions, cross-file consistency, required-child readiness, structure, token dependencies bound to the supplied token document (the registry statement is enforced even when diagnostics are removed), dependency and closure digests.

Digests shown in the UI are recomputed from the bytes selected; they are not read back from the package. Revisions are caller declarations by whoever ran the exporter, not authentication. Coordinated rewriting of members and manifest together is not detectable (no signatures), the same stated limit as the framework.

## What is not done

No archive support (so no archive traversal exists); no network; no evaluation of any imported content; no inspection of a Figma document.

The component package's schema-sources.json can approach the 4 MiB member limit as the block set grows (the Natural Rose package is 3.8 MB, about 9 percent below it). The limit is the framework's and is not raised here.

## Rejected means untrusted

A rejected selection yields no inventory for the rejected slot, no ready count, no "full" compatibility and **no change plan** (`planApplication` returns an empty plan with an explanation whenever any selected package is rejected).

## Comparing two exports

`compareExports(earlier, newer)` and `planApplication` follow the same trust rule. **Any rejected selection blocks the plan** (state `blocked`, basis `blocked`, zero actions, no inferred creation, update, conflict or removal); the plan says which selection failed (`earlier`, `newer`, or `selection` for a single-selection plan) and the UI shows that selection's errors next to the message. A blocked plan is an input problem, never an empty destination. Otherwise only scopes that are accepted and present on **both** sides are compared: a package present on one side only is reported as "not compared" and never as removed or created; if no scope is shared the state is `blocked` with reason `nothing-to-compare`. A legitimately empty accepted inventory is a valid baseline. Replacing or removing the loaded packages resets the basis, so a successful plan cannot outlive the selection it was computed from. The comparison describes differences between two exports; it says nothing about a Figma document.

### Diagnostics and reports for a comparison (R03)

A comparison has two selections: the **loaded packages** (the earlier side) and the **comparison selection** (the newer side). Each is evaluated once
and kept separately, so Diagnostics can show either or both, and every finding belongs to exactly one selection (never counted twice). Replacing,
removing or clearing a selection drops any plan built from it.

`timberland-plugin-validation-report/1` gains `schemaRevision: 2`. The change is additive: `compatibility`, `identity`, `packages`, `inventory`,
`totals`, `findings` and `plan` keep their `/1` meaning and still describe the **loaded packages** only. New members: `findings[].selection`
(`loaded`), `comparison` (`null`, or `{ status: selected | compared | blocked, blockedBy, compatibility, identity, packages, totals, findings }`
whose findings carry `selection: newer`) and `totalsAllSelections`. A `/1` consumer that ignores unknown members is unaffected; one that wants the
newer selection's errors reads `comparison`.
