import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { core, root } from './helpers.mjs';

test('every finding code emitted by the pinned package validators has a plain-language entry', () => {
  const dir = path.join(root, 'contracts/pinned/src/tools/design-integration');
  const files = ['components/package-validate.mjs', 'components/tokens-check.mjs', 'components/structure.mjs', 'components/readiness.mjs', 'portable/inspect.mjs'];
  const codes = new Set(); for (const f of files) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/['"`]((?:package|token|structure|selection)\.[a-z-]+)['"`]/g)) codes.add(m[1]);
  assert.ok(codes.size > 50, `${codes.size} codes`);
  const missing = [...codes].filter(c => !core.TEXT[c]); assert.deepEqual(missing, []);
  for (const [c, t] of Object.entries(core.TEXT)) { assert.ok(t.title && t.explanation && t.action, c); }
});
test('DS-02 contract findings fall back to the catalogue remediation text', () => {
  const e = core.explain('schema.enum', 'Use a listed value.'); assert.equal(e.action, 'Use a listed value.'); assert.equal(core.explain('schema.enum').action.length > 0, true);
});
