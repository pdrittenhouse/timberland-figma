// The one platform seam in the validation core: SHA-256 of text (UTF-8) or bytes, as lowercase hex.
//
// Everything else in lib/ and components/ is environment-neutral JavaScript. A host that has no `node:crypto` (the Figma plugin sandbox and
// its UI iframe expose no synchronous SHA-256) supplies this ONE module's replacement at bundle time, backed by an audited implementation,
// and must prove byte parity with this file against the shared golden corpus. Nothing in the validators may call crypto directly.
import { createHash } from 'node:crypto';

/** @param {string|Uint8Array} data  strings are hashed as UTF-8 @return {string} 64 lowercase hex digits */
export const sha256Hex = data => createHash('sha256').update(data).digest('hex');
