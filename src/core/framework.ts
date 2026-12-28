// The ONLY module that touches the pinned framework code. Everything else in the plugin consumes this typed surface. The framework modules are
// bundled unchanged (see tools/build.mjs); nothing here re-implements a validator, a digest or a canonical form.
import { inspectTokenPackage, inspectComponentPackage, detectKind, TOKEN_PACKAGE, COMPONENT_PACKAGE } from '@framework/portable/inspect.mjs';
import { contractsFromData } from '@framework/lib/core.mjs';
import { parseStrict } from '@framework/lib/strict-json.mjs';
import { digestOf, digestOfBytes, digestOfText, canonicalize } from '@framework/lib/canonical.mjs';
import { mappingSetDigest, inventoryDigest } from '@framework/lib/digests.mjs';
import raw from 'virtual:contracts';
import type { FileEntry } from './types';

export { inspectTokenPackage, inspectComponentPackage, detectKind, TOKEN_PACKAGE, COMPONENT_PACKAGE, digestOf, digestOfBytes, digestOfText, canonicalize, mappingSetDigest, inventoryDigest, parseStrict };
export const PINNED_PACKAGE_DIGEST: string = raw.packageDigest;

let cached: any;
/** The DS-02 contracts, parsed with the framework's strict reader from the text embedded at build time. */
export function contracts(): any {
  if (cached) return cached;
  const must = (name: string, text: string) => { const r = parseStrict(text); if (!r.ok) throw new Error(`embedded contract data ${name} is unreadable: ${r.code}`); return r.value; };
  cached = contractsFromData({
    versions: must('contract-versions', raw.versions), catalogue: must('findings', raw.catalogue), vocab: must('transforms', raw.vocab),
    schemas: Object.fromEntries(Object.entries(raw.schemas).map(([k, v]) => [k, must(k, v)])),
  });
  return cached;
}
export const supportedContractVersions = (): Record<string, string[]> => Object.fromEntries(Object.entries<any>(contracts().versions.kinds).map(([k, v]) => [k, [...v.supported]]));
export type { FileEntry };
