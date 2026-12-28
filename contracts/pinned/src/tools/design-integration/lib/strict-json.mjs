// Strict JSON reader for untrusted interchange data. Mirrored by src/DesignIntegration/Support/StrictJson.php; the two must agree.
//
// Why not JSON.parse: it keeps the LAST of a duplicated key silently, so a document can carry two conflicting values and each reader may
// pick a different one. This reader refuses duplicates, bounds size and depth before building anything, rejects numbers that cannot be
// represented identically in PHP and JavaScript, and never executes anything. Objects come back as null-prototype objects so a key such
// as "__proto__" is ordinary data.
//
// Result: { ok: true, value } or { ok: false, code, message, offset }. Codes: json.syntax, json.duplicate-key, json.too-large,
// json.too-deep, json.unsupported-number, json.invalid-unicode.

export const LIMITS = Object.freeze({ maxBytes: 4 * 1024 * 1024, maxDepth: 32 });
export const MAX_SAFE = 9007199254740991;

/** UTF-8 byte length of a JS string without Buffer or TextEncoder. Equal to Buffer.byteLength(text, 'utf8'), including lone surrogates (3 bytes, as U+FFFD). */
export function utf8Length(text) {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/;
const WS = new Set([0x20, 0x09, 0x0a, 0x0d]);

class Fail extends Error {
  constructor(code, message, offset) { super(message); this.code = code; this.offset = offset; }
}

export function parseStrict(text, limits = {}) {
  const maxBytes = limits.maxBytes ?? LIMITS.maxBytes;
  const maxDepth = limits.maxDepth ?? LIMITS.maxDepth;
  if (typeof text !== 'string') return { ok: false, code: 'json.syntax', message: 'input is not text', offset: 0 };
  if (utf8Length(text) > maxBytes) return { ok: false, code: 'json.too-large', message: `input exceeds ${maxBytes} bytes`, offset: 0 };
  let i = 0;
  const fail = (code, message, at = i) => { throw new Fail(code, message, at); };
  const ws = () => { while (i < text.length && WS.has(text.charCodeAt(i))) i++; };

  function string() {
    const start = i; i++; let out = '';
    for (;;) {
      if (i >= text.length) fail('json.syntax', 'unterminated string', start);
      const c = text.charCodeAt(i);
      if (c === 0x22) { i++; return out; }
      if (c < 0x20) fail('json.syntax', 'control character in string');
      if (c === 0x5c) {
        const e = text[i + 1];
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e in simple) { out += simple[e]; i += 2; continue; }
        if (e !== 'u') fail('json.syntax', 'bad escape');
        const hex = text.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('json.syntax', 'bad unicode escape');
        let cp = parseInt(hex, 16); i += 6;
        if (cp >= 0xd800 && cp <= 0xdbff) {
          const lo = /^\\u([dD][c-fC-F][0-9a-fA-F]{2})/.exec(text.slice(i, i + 6));
          if (!lo) fail('json.invalid-unicode', 'unpaired surrogate escape');
          cp = 0x10000 + ((cp - 0xd800) << 10) + (parseInt(lo[1], 16) - 0xdc00); i += 6;
        } else if (cp >= 0xdc00 && cp <= 0xdfff) fail('json.invalid-unicode', 'unpaired surrogate escape');
        out += String.fromCodePoint(cp); continue;
      }
      if (c >= 0xd800 && c <= 0xdfff) { // raw surrogate code unit: must be a valid pair
        const d = text.charCodeAt(i + 1);
        if (c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff) { out += text[i] + text[i + 1]; i += 2; continue; }
        fail('json.invalid-unicode', 'lone surrogate');
      }
      out += text[i]; i++;
    }
  }

  function number() {
    const m = NUMBER.exec(text.slice(i, i + 400));
    if (!m) fail('json.syntax', 'bad number');
    const token = m[0]; i += token.length;
    const integerToken = !/[.eE]/.test(token);
    const n = Number(token);
    if (!Number.isFinite(n)) fail('json.unsupported-number', 'number is not finite', i - token.length);
    if (Math.abs(n) > MAX_SAFE) fail('json.unsupported-number', 'number exceeds the 2^53-1 interchange range', i - token.length);
    if (!Number.isInteger(n) && Math.abs(n) < 1e-9) fail('json.unsupported-number', 'non-integer smaller than 1e-9 is outside the interchange range', i - token.length);
    if (integerToken && token.replace('-', '').length > 16) fail('json.unsupported-number', 'integer too long', i - token.length);
    return n === 0 ? 0 : n; // negative zero is normalised at the reader so both languages hold the same value
  }

  function value(depth) {
    if (depth > maxDepth) fail('json.too-deep', `nesting exceeds ${maxDepth}`);
    ws();
    const c = text[i];
    if (c === '{') {
      i++; const obj = Object.create(null); ws();
      if (text[i] === '}') { i++; return obj; }
      for (;;) {
        ws(); if (text[i] !== '"') fail('json.syntax', 'object key must be a string');
        const at = i; const k = string();
        if (k in obj) fail('json.duplicate-key', `duplicate key "${k}"`, at);
        ws(); if (text[i] !== ':') fail('json.syntax', 'expected ":"'); i++;
        obj[k] = value(depth + 1); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return obj; }
        fail('json.syntax', 'expected "," or "}"');
      }
    }
    if (c === '[') {
      i++; const arr = []; ws();
      if (text[i] === ']') { i++; return arr; }
      for (;;) {
        arr.push(value(depth + 1)); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return arr; }
        fail('json.syntax', 'expected "," or "]"');
      }
    }
    if (c === '"') return string();
    if (text.startsWith('true', i)) { i += 4; return true; }
    if (text.startsWith('false', i)) { i += 5; return false; }
    if (text.startsWith('null', i)) { i += 4; return null; }
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    fail('json.syntax', 'unexpected token');
  }

  try {
    if (text.charCodeAt(0) === 0xfeff) fail('json.syntax', 'byte order mark', 0);
    const v = value(1); ws();
    if (i < text.length) fail('json.syntax', 'trailing content');
    return { ok: true, value: v };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, code: e.code, message: e.message, offset: e.offset };
    throw e;
  }
}
