// Variable resolution over a structured variable export (the primary interchange; REST Variables access is optional and not used here).
// Mirrored by Validation/VariableResolver.php. An unresolved dependency stays unresolved: it is never turned into a literal.
//
// resolveVariable(doc, variableId, modeId) -> { status, value?, chain, reason? }
// status: resolved | unresolved | cycle | missing-variable | missing-mode | inaccessible
export function indexVariables(doc) {
  const vars = new Map(); const cols = new Map();
  for (const c of doc.collections) {
    if (!cols.has(c.id)) cols.set(c.id, c);
    for (const v of c.variables) if (!vars.has(v.id)) vars.set(v.id, { variable: v, collection: c });
  }
  return { vars, cols };
}

export function resolveVariable(doc, variableId, modeId, index = indexVariables(doc)) {
  const chain = []; const seen = new Set();
  let id = variableId; let mode = modeId; let first = true;
  for (;;) {
    const hit = index.vars.get(id);
    chain.push(id);
    if (!hit) return { status: 'missing-variable', chain };
    if (seen.has(id)) return { status: 'cycle', chain };
    seen.add(id);
    if (!hit.collection.accessible) return { status: 'inaccessible', chain };
    const has = m => hit.collection.modes.some(x => x.id === m);
    // The requested mode applies to the starting variable; an alias hop into another collection uses the mode id if that collection has it,
    // else that collection's selected mode, else its default.
    if (!first && !has(mode)) mode = doc.selectedModes[hit.collection.id] ?? hit.collection.defaultMode;
    if (!has(mode)) return { status: 'missing-mode', chain };
    first = false;
    const entry = hit.variable.values[mode];
    if (!entry) return { status: 'missing-mode', chain };
    if (entry.kind === 'literal') return { status: 'resolved', value: entry.value, chain };
    if (entry.kind === 'unresolved') return { status: 'unresolved', reason: entry.reason, chain };
    id = entry.target; // alias
  }
}
