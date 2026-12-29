# Timberland for Figma

A standalone, **read-only** Figma development plugin that loads Timberland project exports (DS-03 token package, DS-04a component registry package), validates them with the framework's own validators, and shows an inventory, diagnostics and an offline change preview. It makes no network request and cannot modify a Figma document. Component generation, variable creation and synchronisation are not built (DS-04b.2 and later). The plugin is not published.

Quick start: `npm ci && npm run build && npm run manifest`, then see [owner setup](docs/plugin/README.md).

## Documentation

- [Plugin overview, commands and owner setup](docs/plugin/README.md)
- [Architecture and runtime portability](docs/plugin/architecture.md)
- [Package selection and ingestion](docs/plugin/package-ingestion.md)
- [Button pilot evidence checklist](docs/button-pilot-evidence.md)
- [Owner cards for the real-Figma identity experiments (an owner-operated evidence track, not part of DS-04b.2 itself)](docs/experiments/owner-cards.md) (all gates NOT RUN)
- [Design system specification](docs/timberland-design-system.md)
- [Natural Rose implementation plan](docs/timberland-design-system-plan.md)
- [Contract pin and vendored framework code](contracts/README.md)

Timberland exports the project design system. The plugin consumes that bundle. The `DesignIntegration` module in Timberland validates results. This workflow requires neither the AI Page Builder nor a separate WordPress importer plugin.

A synthetic Design Sync fixture with a dependency-free reference check lives in [fixtures/design-sync/button-pair](fixtures/design-sync/button-pair/scenario.json). Run `node fixtures/design-sync/button-pair/check.mjs`.

## Never commit

Real exports, real-project screenshots, Figma file keys, the private plugin id (`.local/plugin-id`), generated `manifest.json`, `dist/`, `node_modules/`.
