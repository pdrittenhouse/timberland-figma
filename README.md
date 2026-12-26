# Timberland for Figma

This repository will host the Figma plugin for designing with Timberland components. It currently contains the specification and implementation plan. The plugin has not been built yet.

- [Design system specification](docs/timberland-design-system.md) defines ownership, interchange formats and component behavior.
- [Natural Rose implementation plan](docs/timberland-design-system-plan.md) lists milestones, regression checks and pilot acceptance criteria.

Timberland exports the project design system. The Figma plugin consumes that bundle and exports selected designs as structured page intent. The proposed `DesignIntegration` module in Timberland validates the result, previews changes and creates a draft after confirmation. This workflow requires neither the AI Page Builder nor a separate WordPress importer plugin.

A synthetic Design Sync fixture with a dependency-free reference check lives in [fixtures/design-sync/button-pair](fixtures/design-sync/button-pair/scenario.json). Run `node fixtures/design-sync/button-pair/check.mjs`.
