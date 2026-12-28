// The plugin's replacement for the framework's single platform seam (lib/sha256.mjs): synchronous SHA-256 backed by @noble/hashes, an audited,
// dependency-free implementation that runs in any JavaScript host. The bundler substitutes this module for the framework's `node:crypto` one
// (tools/build.mjs); tests/core/parity.test.mjs proves it byte-identical to Node's crypto on the golden corpus and on random inputs.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

/** @param {string|Uint8Array} data strings are hashed as UTF-8 @return {string} 64 lowercase hex digits */
export const sha256Hex = data => bytesToHex(sha256(typeof data === 'string' ? utf8ToBytes(data) : data));
