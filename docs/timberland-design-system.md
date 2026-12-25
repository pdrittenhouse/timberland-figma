# Timberland Design System Specification

**Draft 0.3 · Natural Rose pilot · Proposed behavior**

A designer should be able to change a brand once, compose a page from supported instances, and inspect exactly what will become editable WordPress content before a draft is created. A developer should be able to trace every generated value back to a component, token, content slot or explicit default.

[Natural Rose implementation plan](./timberland-design-system-plan.md) · [Repository overview](../README.md)

This document defines requirements for the pilot. Proposed files, mappings and plugin actions do not ship with this guide. “Must” describes a release condition. “Should” allows an exception recorded in the pilot report.

## 1. Ownership and change direction

| Decision | Authority | Figma responsibility |
| --- | --- | --- |
| Theme values | Selected project build, verified against rendered CSS | Bind variables and styles, report local overrides |
| Semantic aliases | Reviewed framework definitions and explicit project overrides | Retain alias relationships |
| Twig component and template | Effective project catalogue, including winning override | Show developer composition and preview |
| Block eligibility | Fresh editor catalogue for the intended post and user, current schemas and nesting rules | Offer supported choices and flag unavailable ones |
| Page copy, asset intent and order | Selected design regions, then reviewed editorial decisions | Export explicit content slots and stable occurrence IDs |
| Saved editorial changes | Current WordPress revision | Compare against last accepted import before changing anything |

### Repository boundaries

| Location | Responsibility |
| --- | --- |
| `timberland-figma` | These documents, Figma plugin, designer UI, library bindings, sync, local validation and structured export |
| `timberland/src/DesignIntegration/` | Framework-owned contracts, mappings, project inventory, deterministic resolution, validation, serialization, review and draft creation |
| `timberland/src/tools/design-integration/` | Explicit build-time export from existing artifacts, independent of the runtime feature switch |
| `timberland/src/design-system/` | Existing Twig patterns and macros, unchanged |
| Starter and Natural Rose | Parent configuration and child-specific branding, assets, templates and overrides |

Use the existing PSR-4 namespace `Timberland\Framework\DesignIntegration`. Group new PHP services under Export, Import, Validation and Admin as needed. Keep Contracts and Mappings alongside them. Start with the smallest working slice. Do not relocate existing classes, change public interfaces, alter existing manifest formats or require child-theme migrations.

Register the runtime through a proposed `design_integration` feature flag, off by default for the pilot. Load admin handlers only on relevant authorized requests. With the flag off, expose no import handlers or screens and add no frontend queries or assets. Existing frontend behavior, block registration and AI Page Builder workflows must continue unchanged.

The entire pilot must pass with the AI Page Builder absent, without model calls, plugin endpoints, plugin-generated snapshots or plugin-owned verification infrastructure. No separate WordPress importer is required. The optional AI Page Builder may later consume public contracts. Timberland must never depend on it for this workflow.

The framework publishes tool-neutral contract versions with synthetic fixtures. The Figma repository pins a compatible release and tests its adapter against those fixtures. Keep project snapshots, credentials, client assets and raw design payloads private.

Changes flow from code to design for capabilities and tokens, and from selected design instances to reviewed content for page composition. A new color, new component or unsupported property creates a proposal for its owner. Import must never silently change shared code or theme settings.

## 2. Release artifacts

Publish a versioned bundle for one effective project build. The following logical names are proposed. Generate derived files in build output, keeping authored rules in source control.

| Artifact | Required contents |
| --- | --- |
| `bundle.json` | Contract version, project ID, framework and tier revisions, selected child, catalogue digest, build fingerprint, artifact digests and capability flags |
| `timberland.tokens.json` | DTCG token groups, typed values, aliases and Timberland source metadata |
| `components.json` | Stable component IDs, revisions, owners, target kinds, slots, properties, defaults, constraints, resolved schema digests and support status |
| `library-map.json` | Library release, approved component and variant keys, property identities, token bindings and migrations |
| `page-intent.json` | Selected scope, design provenance, bundle reference, ordered occurrences, media references, responsive observations and unresolved decisions |
| `review.json` | Per-occurrence resolution, source evidence, proposed operations, diagnostics, decisions and verification references |

The framework generates the first three artifacts. The Figma adapter pairs them with a project-specific library map on first sync. Review and pin that map against the bundle before accepting exports. Keep Figma keys in the adapter. The framework validates logical IDs against its own registry. The last two artifacts are private per-job records. Use JSON Schema for envelopes and explicit semantic validation for references, aliases, field compatibility and nesting. Reject unknown major versions, duplicate IDs, mismatched digests and unsupported required capabilities. Sort unordered keys for repeatable exports. Preserve child order. Exclude timestamps from content digests.

## 3. Foundations and theme binding

Read the selected child's compiled `dist/wp/data/_data/scssVariables.json` using the existing build. Resolve missing values only through documented tier inheritance. Report conflicts with theme.json, runtime options, CSS custom properties and computed styles. Never edit generated exports to fix upstream values.

| Export group | Design representation | Required handling |
| --- | --- | --- |
| scssColors | Color variables | Preserve alpha and palette identity even when values coincide |
| scssSpacing, contentWidths | Number variables | Preserve source units and reference root |
| scssBreakpoints | Layout references | Preserve all thresholds and units |
| fontFamilies, fontSizes, fontWeights | Text styles and supported variables | Resolve actual family, face, weight, line height and tracking |
| scssBootstrap, buttonVariables | Audited foundation and component values | Classify each supported key and report omissions |
| scssIcons | Swappable icon instances | Resolve against the generated SVG registry |
| scssZIndexes, transitionDurations | Layer and interaction documentation | Keep runtime behavior in code |

Use three levels. Primitives carry raw values. Semantic roles express purpose. Component aliases express specific use. For example, a reviewed mapping may bind Button/Primary/Fill to Action/Primary and then Color/Primary. An equal RGB value is insufficient evidence for an alias. Reject cycles and missing targets. Record derived values such as shadows, radii or hover colors with their actual source and test them against a rendered fixture.

Natural Rose baseline observations from compiled artifacts are primary **#A31A10**, secondary **#0D2D82**, tertiary **#46732B**, quaternary **#FAC1E6**, Varela Round for body text and Chunkfive for headings and buttons. The starter primary was **#FE5D04**. Verify these on a fresh build. At a 16px reference root, spacing 6 is 16px and spacing 10 is 32px. Preserve 1rem and 2rem for implementation.

Use one shared component library and a project binding layer. Test modes and published-library permissions before choosing a deployment model. If modes cannot express the required overrides, generate a project-scoped library from the same definitions. Missing fonts, inaccessible variables and unresolved assets must be visible in the sync report. A second identical sync must create zero duplicates. Preview additions, updates, conflicts and deprecations before applying. Never delete a referenced variable automatically.

## 4. Component identity and authoring

Organize library pages using Timberland's 00 foundations through 05 pages hierarchy, plus a dedicated editor block catalogue. Expose **Ready**, **Design only**, **Needs mapping** and **Deprecated** status. Only Ready targets may generate content.

| Kind | Output |
| --- | --- |
| Primitive or Twig pattern | Nested visual implementation or developer handoff |
| Editor block | One validated block with ACF fields or native attributes |
| Composition | Explicit recipe expanding to ordered, legal children |
| Template or chrome | Template selection or scoped review of an existing partial or option |
| Dynamic slot | Reviewed query, menu or media binding with preview data excluded |
| Page | One ordered content tree plus separate template and chrome decisions |

Each registry entry must identify its logical ID, kind, owner, version, effective target, permitted parents and children, slot cardinality, exposed property types, conversion rules, defaults, preview-only state and evidence fixture. Resolve published component identity through the approved library map. A node ID locates an occurrence within a file. A display name or file-local component ID alone cannot authorize a match. Renaming a layer must preserve resolution. Copying an instance must create a distinct occurrence.

Use Auto Layout for flow and wrapping, explicit fill/hug/fixed sizing, bound styles, named content slots, nested instances and constrained swaps. Use variants for meaningful visual choices, booleans for optional parts and text properties for copy. Keep transient interaction states out of saved content. Document keyboard and focus behavior alongside each interactive example. Avoid generating every possible ACF combination.

### Button contract example

This proposed fragment illustrates a single verified source field. Complete the mapping against the effective schema and a real editor round trip before marking the block Ready.

```json
{
  "id": "timberland/block/button",
  "kind": "editor-block",
  "target": "acf/button",
  "status": "needs-mapping",
  "properties": {
    "Dropdown": {
      "type": "boolean",
      "field": "dropdown",
      "default": false
    },
    "State": { "purpose": "preview-only" }
  }
}
```

The framework's button Twig branches on dropdown. A pilot that implements only ordinary links must reject Dropdown enabled. Resolve label, destination, style and size through tested field or child mappings. Do not assume a visible label equals an ACF key. Preserve explicit false, zero and empty values separately from missing values. Validate URL schemes, text formatting and required accessible names before assembly.

## 5. Responsive composition

Model a single logical tree with explicit breakpoint overrides. Associate viewport examples by persistent occurrence identity. Never concatenate mobile and desktop content. Conflicting copy, unexplained reorderings and unsupported visibility changes require review.

Use 390, 768 and 1440px as reference frames and 1920px for wide review. At a 16px reference root the observed thresholds are 0, 300, 540, 768, 1024, 1200, 1440, 1780 and 2400px. Test immediately below and at thresholds used by the pilot. Encode widths, gutters, stacking and containment as supported layout settings. A visual wrapper is a block only when an explicit recipe says so. Heading and paragraph slots may map to native blocks or fields after eligibility checks.

## 6. Intake and resolution

1. Select the project release, scope and regions. Capture file identity, node IDs, reading origin, payload digest and revision when available. Preserve unknown revision as null.
2. Export structured intent from the Figma plugin using its approved library map. Treat supplied JSON as untrusted. Enforce size, depth, version and scope limits before resolution. Require no remote Figma access in WordPress.
3. Resolve approved component identities and property mappings without inference. Validate the effective owner, current schema, editor eligibility, nesting, conditional fields and required slots. An invalid known mapping must stop with a diagnostic.
4. Report unknown, detached or unsupported instances with a node reference and remediation. Require manual correction, approved mapping or explicit scope exclusion. Never silently substitute another component.
5. Produce a read-only review of transformed fields, defaults, missing data and proposed operations. For a separate confirmed save, verify user capabilities, nonce, reviewed payload digest, current project state and allowed targets server-side. Reject arbitrary code, filesystem paths and raw block markup. Build blocks only from validated properties.
6. For the pilot, assemble only a confirmed draft in a disposable project. Resolve media by verified attachment identity, crop and alt intent. Keep menus, products, queries and header settings outside the page body. Route new Twig or template work to a development handoff.
7. Record the saved revision and per-occurrence mapping. On reimport compare the accepted baseline, incoming design and current saved content. Show a diff only during the pilot. Flag conflicting edits and deletions. An unchanged design must propose zero changes.

### Example page intent fragment

```json
{
  "scope": "section",
  "origin": "supplied-figma-unverified",
  "occurrences": [
    {
      "id": "faq",
      "node": "20:1",
      "component": "timberland/block/accordion",
      "children": [
        {
          "id": "faq-shipping",
          "node": "20:2",
          "component": "timberland/block/accordion-item",
          "slots": { "question": "When will my order ship?" }
        }
      ]
    }
  ]
}
```

Slot names are design intent. The adapter must supply a tested mapping and validate completeness. Moving the item to the root must produce a blocking parent error with its node ID. No partial save is allowed for an invalid selected scope.

## 7. Release and compatibility

Version contracts separately from library releases and source revisions. Additive optional fields are minor changes. Removed slots, incompatible types and changed target semantics require a major version and migration notes. Retain old identity mappings until dependencies are inventoried. Roll back by selecting the prior matching library and bundle together, then revalidating against a fresh catalogue.

Release requires passing schema, sync, editor round-trip, accessibility, responsive and visual checks in the [pilot plan](./timberland-design-system-plan.md). Record accepted visual deviations by node, viewport, owner and reason. A successful functional check alone cannot certify visual parity.

## 8. Design Sync handoff

The optional [Figma Design Sync specification](https://github.com/pdrittenhouse/timberland-ai-page-builder/blob/test/markup-validator/docs/FIGMA-DESIGN-SYNC.md) extends the use of page intent beyond initial import. The standalone pilot still ends at diff-only reimport. Ongoing checks, policies, selective updates, history and rollback belong to AI Page Builder. The Figma plugin does not need a WordPress connection to export.

### Proposed sync extension 1.0

Include the following evidence for sync-capable exports. A missing extension leaves a valid legacy import eligible for manual adoption only. A partial export cannot imply removals outside its verified coverage.

| Field | Contract |
| --- | --- |
| Source | Canonical file key and root node, credential-free frame URL when available, selected region IDs, capture time, nullable source revision and reading origin |
| Coverage | Complete or partial per region, included categories, omitted nodes, unsupported properties and missing dependencies |
| Identity | Persistent occurrence ID scoped to the linked design, node locator, parent, ordered sibling anchors, component ID and revision, named recipe slots |
| Responsive association | Logical occurrence shared across viewport examples, distinct viewport nodes and explicit breakpoint overrides |
| Properties | Typed values, presence, semantic paths, field category, design-only states and normalized units |
| Dependencies | Library map and bundle digests, relevant aliases and resolved modes, asset identity and crop, shared versus page-local intent |
| Comparison | Projection version, per-region and per-occurrence semantic digests, dependency digest and any comparison limitations |

Issue occurrence IDs during authoring and persist them across rename and movement. Detect copied identities before export. Assign a fresh identity to a verified new copy and flag ambiguous replacements for remapping. Never assume a duplicated frame is an update to its source. A matching layer name, position or component key alone cannot distinguish repeated instances.

Define canonicalization in the framework contract with shared golden fixtures. Sort object keys, preserve ordered children and distinguish missing, null, zero, false and empty text. Exclude capture time, unrelated canvas geometry and display-only names from semantic comparisons. Represent structural order separately from field changes. Retain normalized values alongside digests for three-way comparison.

### Example fragment

```json
{
  "sync": {
    "version": "1.0",
    "source": { "fileKey": "fixture", "rootNode": "10:1", "revision": null },
    "regions": [{ "id": "hero", "coverage": "partial" }],
    "occurrences": [{
      "id": "hero-cta-01",
      "parent": "hero",
      "component": "timberland/block/button",
      "viewportNodes": { "desktop": "10:8", "mobile": "20:5" },
      "fields": [{ "path": "label", "category": "content", "value": "Shop now" }]
    }]
  }
}
```

A remote reader must prove it can recover equivalent identities, properties and dependencies from an authorized reading. Never assume plugin-local data is visible remotely. If parity fails, require a refreshed structured export. A file timestamp alone cannot establish a managed change. WordPress target IDs, accepted D0/W0 pairs, editorial decisions and credentials remain server-side.
