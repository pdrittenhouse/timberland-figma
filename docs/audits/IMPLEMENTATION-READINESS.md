# Decision record • DS-01 and FS-01

[Verification closeout](DS-01-VERIFICATION-CLOSEOUT.md) supersedes the initial access and build findings below. Direct canvas access succeeded. Published-instance parity and WordPress acceptance remain open.

**Proceed with evidence collection. Hold implementation acceptance.** Existing discovery, build and editing tools cover much of the plumbing. The durable translation and comparison layer is missing. A working reader and a passing validator cannot establish identity or permission to overwrite anything.

[Baseline and test protocol](DS-01-INFRASTRUCTURE-AUDIT.md) · [checkout keys](CROSS-REPOSITORY-DEPENDENCIES.md) · [detailed Builder matrix](https://github.com/pdrittenhouse/timberland-ai-page-builder/blob/test/markup-validator/docs/audits/FS-01-DESIGN-SYNC-READINESS.md). T = Timberland, F = timberland-figma, B = Builder. PHP evidence under T/src or B/includes unless qualified.

|Capability|Current implementation|Repository|Evidence|Verification status|Reuse strategy|Missing work|Risk|Milestone|
|---|---|---|---|---|---|---|---|---|
|Bootstrap|PSR-4 and optional features|T, Starter|Framework.php:98,406 and Starter functions.php:97|Implemented|Extend default off|Admin-only wiring and disabled parity|High|DS-05|
|Token extraction|Sass snapshots and CSS|T, Starter, child|[Comparison](DS-01-TOKEN-INVENTORY.md)|Verified|Adapt existing JSON|Resolve drift, aliases, units, DTCG|High|DS-03|
|Block discovery|Build indices and MCP catalogue|T, Extended, B|[Reconciliation](DS-01-COMPONENT-INVENTORY.md)|Partial|Adapt read APIs|Live eligibility, resolved keys and Twig|High|DS-01|
|Asset and template loading|Manifest selection|T|PatternLoader:254, TemplateDispatcher, ManifestMerger:51|Implemented|Keep unchanged|Capture selected handles and traces|High|DS-01|
|Figma intake|URL parsing and node retrieval|T|FigmaUrl, FigmaClient:67|Implemented|Reuse parser and errors|Separate identity projection|High|FS-04|
|Design interpretation|Heuristic bands|T|FigmaStructure:259, FigmaDecomposer:39|Implemented|Retain for legacy review|Separate deterministic resolver|Medium|DS-02/05|
|Library and plugin|Specification only|F|[Specification](../timberland-design-system.md)|Documented only|New|Bindings, instance metadata and export|High|DS-04|
|Remote parity|Metadata opt-in documented|F, T|[Experiment](DS-01-FIGMA-CAPABILITIES.md)|Blocked|New adapter|Paired file and rights|Critical|DS-01/FS-04|
|Native standalone import|Builder assembly only identified for proposed flow|T, B|B MarkupAssembler, MarkupValidator|Missing|Independent T module|Contracts, validation, serializer and draft review|Critical|DS-02/05|
|Provenance|Media references and transient evidence|B|FigmaAssets:44, GenerationReceipt:21|Partial|Extend successful save evidence|Post binding, adoption and paired snapshots|High|FS-02/03|
|Comparison|Scoped edits without semantic merge|B|ScopedContent, ProjectEditing:141|Missing|New pure comparison|Ordered occurrence graph, conflict and policy rules|High|FS-05|
|Recovery|Isolated guarded editing|B|GuardedSave:179, ProjectEditing:251|Partial|Preserve isolation|Preview binding, race tests, history and paired restore|Critical|FS-06/07|
|Automation|Plan only|B|FIGMA-DESIGN-SYNC-PLAN.md FS-09|Documented only|Independent optional worker|Authorized fresh reads, throttling, dedupe|High|FS-09|

## Decisions before expansion

1. Keep T/src/design-system intact. Place versioned contracts and authored allowlists in T/src/DesignIntegration/, explicit export tooling in T/src/tools/design-integration/. Preserve generators, merged manifest formats, registration order, asset handles and public routes. Target [DTCG 2025.10](https://www.designtokens.org/tr/2025.10/format/) with [typed colors](https://www.designtokens.org/tr/2025.10/color/). Agree on units, mode ownership, unresolved values, reference cycles, list merging, tier precedence and release fingerprint before DS-02.
2. T should resolve a reviewed library key through a versioned logical recipe against live inventory. Verify slot cardinality, parent, field types and ACF companions. Reject arbitrary target names. Validate and serialize via native WordPress APIs with explicit core adapters, slashing and editor fixtures. Never bootstrap B for this. Compare independently against B oracle results later. Consider consolidating pure validators only after parity, with legacy regression fixtures.
3. Adopt separate definition, occurrence, viewport, slot and saved block IDs. Preserve a private map even for one-to-many recipes. Confirm ownership of external bindings, storage lifetime, stale link cleanup and duplication semantics before FS-02. No automatic adoption of legacy posts. Preserve metadata.taipbId semantics in B. Do not force B metadata onto standalone content. Verify Gutenberg persistence on actual editor saves.
4. Add explicit gates to both plans for plugin_data projection parity per mapping, project fingerprint freshness and separate authentication for source and target. No change to repository ownership needed. Missing metadata or dependency coverage requires a refreshed export. Explicit file exchange can proceed independently of remote parity once plugin identity is proven. Current automatic sync also lacks persistent baselines, comparator, policies and recovery evidence.
5. Highest risks are silent ACF corruption, stale manifest or credentials, duplicate identities, changed shared references and concurrent saves. Keep original receipts and isolated endpoints unchanged. Use private versioned metadata with migration, retention and deletion tests. Revisions alone cannot restore external evidence. Require a crash-safe journal coupling content and baseline. Exercise denied access and failure between every write.

## Order and effort

Person-days for one experienced engineer with designer and QA time included. Planning ranges based on distinct proof tasks, not measured velocity. Exclude procurement, waiting for permissions, production hosting and additional component families.

|Work remaining|Days|Confidence and rationale|
|---|---:|---|
|DS-01 / FS-01 closure|4–8|Low, provision matching workers, run editor and library experiments|
|DS-02 plus sync extension|3–5|Medium, PHP/TypeScript canonical fixtures and adverse cases|
|DS-03 and DS-04|9–16|Low, reconcile divergent token sources and author first published component|
|DS-05|7–12|Low, independent serializer, editor reopen and guarded draft|
|DS-06–08|13–22|Low, homepage expansion, rendering and rollback across tiers|
|FS-02–05 incremental|12–21|Low, binding lifecycle, adoption, paired snapshots, parity and merge|
|FS-06–07 and FS-10 incremental|12–22|Low, preview, concurrent writers, recovery and acceptance|
|Optional FS-08–09|6–12|Low, consent and automation only after manual proof|

First run provisioning and file experiments concurrently. After baseline approval freeze DS-02 with B consumer review. FS-02 can proceed in parallel with token work once its own disposable baseline passes. Develop comparison against pinned fixtures before enabling remote checks. Require DS-04 and DS-05 evidence before accepting actual mapping and write paths. Keep standalone release independent of optional sync.

First proof uses one ordinary button twice in a valid container, one local sibling and one locked negative case. With B absent, resolve the published key, inspect label and link, create one disposable draft, reopen/edit/save and compare Twig. Repeat without changes, then move one instance and conflict on one label. In a separate B run adopt the pair, show a zero-model diff, apply only the explicitly selected draft change and restore both checkpoints. Expand to [nested pilot tests](DS-01-NATURAL-ROSE-PILOT.md) only after that succeeds.
