// Canonical JSON and digests. Mirrored by src/DesignIntegration/Support/Canonical.php; the two must produce byte-identical output.
//
// This is the JSON Canonicalization Scheme (RFC 8785) restricted to the values the strict reader admits, with these decisions:
//   * object keys sorted by UTF-16 code unit; array order is preserved (callers sort unordered collections explicitly);
//   * strings are not Unicode-normalised: what was read is what is written. Escapes: \" \\ \b \f \n \r \t, other C0 controls as lowercase
//     \u00xx; everything else, including "/" , U+007F and U+2028/U+2029, is written raw as UTF-8;
//   * integers (including integer-valued decimals such as 1.0 and 1e2) are written as plain integers; negative zero is 0;
//   * other numbers use the shortest round-trip digits rendered without an exponent, magnitude 1e-9 <= |n| < 1e15;
//   * undefined is not a value: a missing property is absent from the output, which is NOT the same as null, false, 0 or "".

import { createHash } from 'node:crypto';
import { MAX_SAFE } from './strict-json.mjs';

export class CanonicalError extends Error {}

const ESC = { '"': '\\"', '\\': '\\\\', '\b': '\\b', '\f': '\\f', '\n': '\\n', '\r': '\\r', '\t': '\\t' };

export function canonicalString(s) {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch in ESC) out += ESC[ch];
    else if (c < 0x20) out += '\\u' + c.toString(16).padStart(4, '0');
    else out += ch;
  }
  return out + '"';
}

export function canonicalNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new CanonicalError('canonical.unsupported-number');
  if (Number.isInteger(n)) {
    if (Math.abs(n) > MAX_SAFE) throw new CanonicalError('canonical.unsupported-number');
    return n === 0 ? '0' : String(n);
  }
  const abs = Math.abs(n);
  if (abs < 1e-9 || abs >= 1e15) throw new CanonicalError('canonical.unsupported-number');
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(n.toExponential());
  const digits = m[2] + (m[3] ?? ''); const exp = Number(m[4]);
  let body;
  if (exp >= digits.length - 1) body = digits + '0'.repeat(exp - (digits.length - 1));
  else if (exp >= 0) body = digits.slice(0, exp + 1) + '.' + digits.slice(exp + 1);
  else body = '0.' + '0'.repeat(-exp - 1) + digits;
  return m[1] + body;
}

export function canonicalize(v) {
  if (v === null) return 'null';
  switch (typeof v) {
    case 'boolean': return v ? 'true' : 'false';
    case 'number': return canonicalNumber(v);
    case 'string': return canonicalString(v);
    case 'object': {
      if (Array.isArray(v)) return '[' + v.map(canonicalize).join(',') + ']';
      const keys = Object.keys(v).filter(k => v[k] !== undefined).sort();
      return '{' + keys.map(k => canonicalString(k) + ':' + canonicalize(v[k])).join(',') + '}';
    }
    default: throw new CanonicalError('canonical.unsupported-value');
  }
}

export const digestOf = v => 'sha256:' + createHash('sha256').update(canonicalize(v), 'utf8').digest('hex');
export const digestOfText = t => 'sha256:' + createHash('sha256').update(t, 'utf8').digest('hex');
