// Entry points: load the contracts from disk, validate one document. Mirrored by Validation/DocumentValidator.php.
// The validation itself lives in core.mjs (environment-neutral); this file adds only the Node filesystem loaders.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contractsFromData, parseJsonBytes } from './core.mjs';

export * from './core.mjs';

export const CONTRACTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../DesignIntegration');

export function readJsonFile(file) { return parseJsonBytes(fs.readFileSync(file)); }
const must = file => { const r = readJsonFile(file); if (!r.ok) throw new Error(`${file}: ${r.code} ${r.message}`); return r.value; };

export function loadContracts(dir = CONTRACTS_DIR) {
  const versions = must(path.join(dir, 'Contracts/contract-versions.json'));
  const catalogue = must(path.join(dir, 'Contracts/findings.json'));
  const schemas = {};
  for (const f of fs.readdirSync(path.join(dir, 'Contracts/schemas')).sort()) if (f.endsWith('.schema.json')) schemas[f] = must(path.join(dir, 'Contracts/schemas', f));
  const vocab = must(path.join(dir, 'Mappings/transforms.json'));
  return contractsFromData({ versions, catalogue, schemas, vocab }, dir);
}
