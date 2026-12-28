// @ts-nocheck  (Node-only loader for the pinned package; the typed surface is src/contracts/types.ts and the adapter)
// Loads the pinned framework contract package and exposes its validators. Nothing here reaches outside this repository's
// `contracts/pinned/` directory, and nothing uses the network.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PINNED_DIR = path.resolve(here, '../../contracts/pinned');
const lib = await import(path.join(PINNED_DIR, 'src/tools/design-integration/lib/index.mjs'));
const identity = await import(path.join(PINNED_DIR, 'src/tools/design-integration/lib/identity.mjs'));
const runner = await import(path.join(PINNED_DIR, 'src/tools/design-integration/lib/runner.mjs'));
const canonical = await import(path.join(PINNED_DIR, 'src/tools/design-integration/lib/canonical.mjs'));

export const contracts = lib.loadContracts(path.join(PINNED_DIR, 'src/DesignIntegration'));
export const validateDocument = lib.validateDocument;
export const resolveIdentity = identity.resolveIdentity;
export const openFixtures = runner.openFixtures;
export const runCase = runner.runCase;
export const checkCase = runner.check;
export const canonicalize = canonical.canonicalize;
export const digestOf = canonical.digestOf;
export const PINNED_FIXTURES = path.join(PINNED_DIR, 'tests/design-integration/fixtures');
