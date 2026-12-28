// A minimal RFC 6902 subset (add, replace, remove) used to derive deliberately invalid fixtures and mutations from a valid base document
// without copying whole documents. Mirrored by Support/JsonPatch.php. Never applied to untrusted input; it edits the repository's own fixtures.
const unesc = s => s.replace(/~1/g, '/').replace(/~0/g, '~');
export function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (v !== null && typeof v === 'object') { const o = Object.create(null); for (const k of Object.keys(v)) o[k] = clone(v[k]); return o; }
  return v;
}
export function applyPatch(doc, ops) {
  let root = clone(doc);
  for (const op of ops) {
    const parts = op.path === '' ? [] : op.path.split('/').slice(1).map(unesc);
    if (parts.length === 0) { if (op.op === 'remove') throw new Error('cannot remove the root'); root = clone(op.value); continue; }
    let parent = root;
    for (const p of parts.slice(0, -1)) { parent = Array.isArray(parent) ? parent[Number(p)] : parent[p]; if (parent === undefined) throw new Error(`patch path not found: ${op.path}`); }
    const last = parts[parts.length - 1];
    if (Array.isArray(parent)) {
      const idx = last === '-' ? parent.length : Number(last);
      if (op.op === 'add') parent.splice(idx, 0, clone(op.value));
      else if (op.op === 'replace') { if (idx >= parent.length) throw new Error(`patch path not found: ${op.path}`); parent[idx] = clone(op.value); }
      else if (op.op === 'remove') { if (idx >= parent.length) throw new Error(`patch path not found: ${op.path}`); parent.splice(idx, 1); }
      else throw new Error(`unsupported patch op ${op.op}`);
    } else {
      if (op.op === 'add') parent[last] = clone(op.value);
      else if (op.op === 'replace') { if (!(last in parent)) throw new Error(`patch path not found: ${op.path}`); parent[last] = clone(op.value); }
      else if (op.op === 'remove') { if (!(last in parent)) throw new Error(`patch path not found: ${op.path}`); delete parent[last]; }
      else throw new Error(`unsupported patch op ${op.op}`);
    }
  }
  return root;
}
