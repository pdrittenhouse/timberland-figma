// Reviewed token dependencies evaluated against a DS-03 tokens document. DS-04a review remediation (R03).
//
// The reviewed declaration is authoritative: it is never dropped because a token document is missing or lacks the token. Evaluation only
// decides whether the declaration is SUPPORTED by a given document. The DS-02 tokenDependencyDigest covers the declared ids; it records an
// alias token as its alias string, so a change to an alias TARGET would not move it. This module therefore also follows `{id}` aliases to
// their terminals and records a second digest, over the closure of declared ids and every alias target, with the same DS-02 function.
import { tokenDependencyDigest } from '../lib/digests.mjs';

const ALIAS = /^\{([^{}]+)\}$/;
const aliasTarget = t => (typeof t?.$value === 'string' ? ALIAS.exec(t.$value)?.[1] ?? null : null);

/** @return {{ok: boolean, problems: object[], digest: string|null, closure: string[], closureDigest: string|null}} */
export function evaluateDependencies(deps, tokensDoc) {
  const problems = [];
  const all = tokensDoc?.tokens;
  if (!all || typeof all !== 'object') return { ok: false, problems: [{ code: 'token.document-invalid', detail: 'the token document has no tokens map' }], digest: null, closure: [], closureDigest: null };
  const modes = Array.isArray(tokensDoc.modes) ? tokensDoc.modes : [];
  if (!modes.some(m => m.default === true)) problems.push({ code: 'token.no-default-mode', detail: 'the token document declares no default mode; dependencies are evaluated in the default mode' });
  const closure = new Set();
  for (const d of deps) {
    const t = all[d.token];
    if (!t) { problems.push({ code: 'token.dependency-missing', token: d.token }); continue; }
    if (d.type && t.$type !== d.type) problems.push({ code: 'token.type-mismatch', token: d.token, expected: d.type, actual: t.$type });
    // follow the alias chain; a cycle or a missing target is a problem of THIS dependency
    const seen = [];
    let cur = d.token, node = t;
    for (;;) {
      if (seen.includes(cur)) { problems.push({ code: 'token.alias-cycle', token: d.token, chain: [...seen, cur] }); break; }
      seen.push(cur); closure.add(cur);
      const status = node?.$extensions?.timberland?.resolution?.status;
      if (status !== 'resolved') { problems.push({ code: status === 'unsupported' ? 'token.unsupported' : 'token.unresolved', token: cur, status: status ?? null, via: cur === d.token ? undefined : d.token }); break; }
      const next = aliasTarget(node);
      if (!next) break;
      node = all[next];
      if (!node) { problems.push({ code: 'token.alias-target-missing', token: d.token, target: next }); break; }
      cur = next;
    }
  }
  const ids = deps.map(d => d.token);
  const closureIds = [...closure].sort();
  const intact = !problems.length;
  return { ok: intact, problems, digest: intact || ids.every(i => all[i]) ? tokenDependencyDigest(tokensDoc, ids) : null, closure: closureIds, closureDigest: intact ? tokenDependencyDigest(tokensDoc, closureIds) : null };
}
