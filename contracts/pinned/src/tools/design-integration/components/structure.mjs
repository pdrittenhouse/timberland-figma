// Structural checks on a generated registry and its mappings that the DS-02 rules do not make. DS-04a.
//
// DS-02 verifies that a mapping child is a registered block whose declared parents include the mapped component. It does not verify that
// a slot's cardinality is covered, that the child a slot names is the child the mapping writes, or that the parent and child declarations
// agree with each other. Those are checked here, as findings with stable codes, and never by weakening a DS-02 rule.
import { resolveReadiness } from './readiness.mjs';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** @return {{code: string, severity: 'error', subject: string, detail: object}[]} sorted, deterministic */
export function structuralFindings(components, mappings) {
  const out = [];
  const E = (code, subject, detail) => out.push({ code, severity: 'error', subject, detail });
  const byId = new Map(components.components.map(c => [c.id, c]));
  const byTarget = new Map(components.components.map(c => [c.target.name, c]));

  // declaration symmetry: a parent's allowed children and a child's parents must agree
  for (const c of components.components) {
    for (const p of c.parents ?? []) {
      const parent = byId.get(p); if (!parent) continue;
      const declared = new Set([...(parent.children ?? []), ...parent.slots.flatMap(s => s.allowedChildren ?? [])]);
      if (parent.properties.length || parent.slots.length) if (declared.size && !declared.has(c.id)) E('structure.relation-asymmetric', c.id, { parent: p, reason: 'parent does not list this child' });
    }
    for (const ch of c.children ?? []) {
      const child = byId.get(ch); if (!child) continue;
      if (!(child.parents ?? []).includes(c.id)) E('structure.relation-asymmetric', c.id, { child: ch, reason: 'child does not name this parent' });
    }
    for (const s of c.slots) for (const ch of s.allowedChildren ?? []) {
      const child = byId.get(ch); if (child && !(child.parents ?? []).includes(c.id)) E('structure.relation-asymmetric', c.id, { slot: s.id, child: ch, reason: 'slot allows a child that does not name this parent' });
    }
  }

  for (const m of mappings.mappings) {
    const c = byId.get(m.component); if (!c) continue;
    const kids = m.recipe.children ?? [];
    for (const s of c.slots) {
      const covering = kids.filter(k => k.slot === s.id || k.repeatFor === s.id);
      if (s.min >= 1 && covering.length === 0) E('structure.required-slot-uncovered', m.id, { slot: s.id, min: s.min });
      if (s.max !== null) {
        const fixed = kids.filter(k => k.slot === s.id && k.repeatFor === undefined).length;
        if (fixed > s.max) E('structure.slot-overfilled', m.id, { slot: s.id, max: s.max, written: fixed });
        if (kids.some(k => k.repeatFor === s.id) && s.max === 1) E('structure.cardinality', m.id, { slot: s.id, reason: 'a repeating child targets a slot with maximum 1' });
      }
    }
    for (const k of kids) {
      if (k.wrapper === true) continue;
      const bc = byTarget.get(k.block); if (!bc) continue; // unknown targets are a DS-02 finding
      const slotId = k.repeatFor ?? k.slot;
      const slot = c.slots.find(s => s.id === slotId);
      if (!slot) { E('structure.child-without-slot', m.id, { block: k.block, slot: slotId }); continue; }
      if ((slot.allowedChildren ?? []).length && !slot.allowedChildren.includes(bc.id)) E('structure.child-not-allowed', m.id, { slot: slot.id, block: k.block, allowed: slot.allowedChildren });
      if (!(bc.parents ?? []).includes(c.id)) E('structure.wrong-parent', m.id, { block: k.block, parents: bc.parents ?? [] });
    }
  }
  // Required children of every accepted mapping must themselves be ready AND mapped (a child that is merely registered is not enough),
  // and the required-child graph must be acyclic. A child is required when it is written into a slot whose minimum is at least 1.
  const mapped = new Set(mappings.mappings.map(m => m.component));
  const nodes = new Map();
  for (const m of mappings.mappings) {
    const c = byId.get(m.component); if (!c) continue;
    const requires = [];
    for (const k of m.recipe.children ?? []) {
      if (k.wrapper === true) continue;
      const bc = byTarget.get(k.block); if (!bc) continue;
      const slot = c.slots.find(s => s.id === (k.repeatFor ?? k.slot));
      if (!slot || slot.min < 1) continue;
      requires.push(bc.id);
      if (bc.readiness !== 'ready') E('structure.required-child-not-ready', m.id, { child: bc.id, readiness: bc.readiness });
      if (!mapped.has(bc.id)) E('structure.required-child-unmapped', m.id, { child: bc.id });
    }
    nodes.set(c.id, { standalone: true, why: [], requires: [...new Set(requires)] });
  }
  for (const cyc of resolveReadiness(nodes).cycles) E('structure.dependency-cycle', cyc[0], { members: cyc });
  return out.sort((a, b) => cmp(a.code + a.subject + JSON.stringify(a.detail), b.code + b.subject + JSON.stringify(b.detail)));
}
