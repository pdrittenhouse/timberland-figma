# Pinned contract package

`pinned/` is the framework's design-integration contract package, vendored **unchanged**: JSON Schemas, the finding catalogue, the transform vocabulary, the JavaScript validators and the shared synthetic fixtures, with a manifest of file digests (`pinned/contract-package.json`). `pin.json` records which package this repository expects.

**Provisional and synthetic.** The contracts are version 1.x and the fixtures are generated test data. Passing them is not evidence of Figma behaviour and does not change any DS-01 classification.

```bash
npm run contracts:verify                              # pinned copy is intact and matches pin.json
node tools/contracts-verify.mjs --against <dir>       # ...and matches a fresh framework export in <dir>
npm run contracts:verify:fresh -- <framework checkout>  # exports the checkout into a new temp dir and does the above
```

To update the pin: in the framework run `npm run design-system:export -- --out <dir>`, replace `contracts/pinned/` with `<dir>`, set `packageDigest` and `fileCount` in `pin.json`, run `npm test`, and commit all three together. Never edit a file under `pinned/` by hand: `contracts:verify` reports changed, missing and unlisted files.
