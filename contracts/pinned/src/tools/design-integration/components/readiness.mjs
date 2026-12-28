// Dependency-aware readiness. DS-04a review remediation (R01).
//
// A component is `ready` only when it stands on its own AND every child its mapping REQUIRES is ready. This module is pure: it takes nodes
// and answers; it never looks at input order (nodes are processed in sorted order, and the answer is a function of the graph).
//
//   node   { standalone: boolean, why: string[], requires: string[] }       requires = ids of required child components
//   result { ready: Set, reasons: Map(id -> string), cycles: string[][] }
//
// Required children are those written into a slot whose minimum is at least 1. A child in an optional slot, or a theoretically permitted
// child the mapping never writes, is not a dependency. Cycles are found with Tarjan's algorithm; every member of a cycle, and everything
// that requires one, is withheld.
const short = id => id.replace(/^timberland\/block\//, '');

export function resolveReadiness(nodes) {
  const ids = [...nodes.keys()].sort();
  // Tarjan
  let index = 0; const idx = new Map(), low = new Map(), onStack = new Set(), stack = []; const cycles = [];
  const strong = v => {
    idx.set(v, index); low.set(v, index); index++; stack.push(v); onStack.add(v);
    for (const w of [...(nodes.get(v).requires ?? [])].sort()) {
      if (!nodes.has(w)) continue;
      if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const comp = []; let w;
      do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1 || nodes.get(v).requires.includes(v)) cycles.push(comp.sort());
    }
  };
  for (const v of ids) if (!idx.has(v)) strong(v);
  cycles.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const inCycle = new Map(); for (const c of cycles) for (const m of c) inCycle.set(m, c);

  const memo = new Map(); // id -> null (ready) | string (reason)
  const why = id => {
    if (memo.has(id)) return memo.get(id);
    memo.set(id, `${short(id)}: dependency evaluation in progress`); // guards re-entry; cycles never reach here
    const n = nodes.get(id);
    let r = null;
    if (!n) r = `${short(id)}: not a registered component`;
    else if (inCycle.has(id)) r = `${short(id)} is part of a mapping dependency cycle: ${inCycle.get(id).map(short).join(' -> ')} -> ${short(inCycle.get(id)[0])}`;
    else if (!n.standalone) r = `${short(id)}: ${n.why[0] ?? 'not ready on its own'}`;
    else for (const dep of [...n.requires].sort()) {
      const d = why(dep);
      if (d) { r = `${short(id)} requires ${short(dep)}, which is not ready (${d})`; break; }
    }
    memo.set(id, r);
    return r;
  };
  const ready = new Set(), reasons = new Map();
  for (const id of ids) { const r = why(id); if (r === null) ready.add(id); else reasons.set(id, r); }
  return { ready, reasons, cycles };
}
