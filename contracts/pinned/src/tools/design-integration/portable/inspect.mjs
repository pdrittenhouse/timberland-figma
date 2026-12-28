// Environment-neutral inspection of a DS-03 token package or a DS-04a component package, from the bytes of its members.
//
// This is the ONE implementation of "is this package accepted": the `design-system:components validate` command and the Figma plugin both
// call it, so a rejection in the command line cannot become an acceptance in a host that reads files differently. It performs no I/O: the
// caller supplies the members as `{ name, bytes }` entries (a list, so a duplicate member is visible) and the loaded contracts. It never
// evaluates imported content (strict JSON parse only) and never touches the network.
//
// Admission (before any parsing of meaning) is conservative: a member name must be a plain file name; a name may appear once; members
// outside the package definition are refused when `strictMembers` is set; every member must be strict UTF-8 JSON within the DS-02 size
// and depth limits (a duplicate key is a rejection, never "last one wins").
//
// Findings use { code, severity, source, subject, path, ... }. DS-02 reports are folded in under their own codes.
import { parseJsonBytes, validateDocument } from '../lib/core.mjs';
import { digestOf, digestOfBytes } from '../lib/canonical.mjs';
import { LIMITS } from '../lib/strict-json.mjs';
import { validatePackage } from '../components/package-validate.mjs';

export const TOKEN_PACKAGE = Object.freeze({ kind: 'tokens', exporterName: 'timberland-token-exporter', manifestFormat: 1,
  members: Object.freeze(['tokens.json', 'diagnostics.json', 'manifest.json']), integrity: Object.freeze(['tokens.json', 'diagnostics.json']) });
export const COMPONENT_PACKAGE = Object.freeze({ kind: 'components', exporterName: 'timberland-component-registry', manifestFormat: 'timberland-component-registry/1',
  members: Object.freeze(['components.json', 'mappings.json', 'schema-sources.json', 'diagnostics.json', 'inventory.json', 'manifest.json']),
  integrity: Object.freeze(['components.json', 'mappings.json', 'schema-sources.json', 'diagnostics.json', 'inventory.json']) });
export const PACKAGE_SPECS = Object.freeze({ tokens: TOKEN_PACKAGE, components: COMPONENT_PACKAGE });

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const SEV = { error: 0, warning: 1, info: 2 };
const sortFindings = list => list.slice().sort((a, b) => (SEV[a.severity] - SEV[b.severity]) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (String(a.subject) < String(b.subject) ? -1 : String(a.subject) > String(b.subject) ? 1 : 0) || (String(a.path ?? '') < String(b.path ?? '') ? -1 : 1));
const fromDs02 = (rep, source, subject) => rep.findings.map(f => ({ code: f.code, severity: f.severity, source, subject, path: f.path, ...(f.expected !== undefined ? { expected: f.expected } : {}), ...(f.actual !== undefined ? { actual: f.actual } : {}), remediation: f.remediation }));
const fromPackage = list => list.map(f => ({ code: f.code, severity: f.severity, source: 'package-validation', subject: f.subject, path: '', ...(f.detail ? { detail: f.detail } : {}) }));

/** Which package kind does this member list claim to be? Reads only manifest.json's exporter name. 'unknown' is never accepted. */
export function detectKind(entries) {
  const m = (entries ?? []).filter(e => e && e.name === 'manifest.json');
  if (m.length !== 1) return 'unknown';
  const r = parseJsonBytes(m[0].bytes);
  const name = r.ok && isObj(r.value) && isObj(r.value.exporter) ? r.value.exporter.name : undefined;
  return Object.values(PACKAGE_SPECS).find(s => s.exporterName === name)?.kind ?? 'unknown';
}

const badName = n => typeof n !== 'string' || n === '' || n === '.' || n === '..' || /[\\/\u0000-\u001f\u007f]/.test(n) || n.startsWith('.') || n !== n.normalize('NFC');

/**
 * Admit members: names, duplicates, size, strict parse. Returns the parsed documents of every admissible member.
 * @param {{name: string, bytes: Uint8Array}[]} entries
 * @return {{raw: Map<string, Uint8Array>, docs: Record<string, any>, findings: object[]}}
 */
export function admitMembers(entries, spec, { strictMembers = true } = {}) {
  const findings = []; const E = (code, subject, detail) => findings.push({ code, severity: 'error', source: 'admission', subject, path: '', ...(detail ? { detail } : {}) });
  const raw = new Map(); const docs = {}; const seen = new Map();
  if (!Array.isArray(entries)) { E('package.no-members', '(selection)'); return { raw, docs, findings }; }
  for (const e of entries) {
    const name = e?.name;
    if (badName(name)) { E('package.member-name-invalid', typeof name === 'string' ? name.slice(0, 80) : '(unnamed)'); continue; }
    seen.set(name, (seen.get(name) ?? 0) + 1);
    if (seen.get(name) > 1) { if (seen.get(name) === 2) E('package.duplicate-member', name); continue; }
    if (!(e.bytes instanceof Uint8Array)) { E('package.member-not-bytes', name); continue; }
    raw.set(name, e.bytes);
  }
  for (const name of [...raw.keys()].sort()) {
    if (!spec.members.includes(name)) { if (strictMembers) E('package.unexpected-member', name); raw.delete(name); }
  }
  for (const m of spec.members) if (!raw.has(m) && !seen.has(m)) E('package.member-missing', m);
  for (const [name, bytes] of [...raw].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (bytes.length > LIMITS.maxBytes) { E('package.member-too-large', name, { bytes: bytes.length, limit: LIMITS.maxBytes }); raw.delete(name); continue; }
    const r = parseJsonBytes(bytes);
    if (!r.ok) { E('package.member-malformed', name, { reason: r.code, offset: r.offset }); continue; }
    if (!isObj(r.value)) { E('package.member-malformed', name, { reason: 'not-an-object' }); continue; }
    docs[name] = r.value;
  }
  return { raw, docs, findings };
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/**
 * Manifest contract identity. The manifest's `contract` says which DS-02 contract kind and CONTRACT version the package's primary document
 * was written against; `exporter.version` is the version of the exporting tool and is a different thing (an exporter may change without
 * the contract changing, and the reverse), so the two are never compared. Supported versions come from the loaded contract-versions
 * declaration (`contracts.versions.kinds[kind].supported`), the same list DS-02 applies to the document: nothing is listed here.
 */
function contractChecks(spec, man, primary, contracts) {
  const out = []; const E = (code, detail) => out.push({ code, severity: 'error', source: 'integrity', subject: 'manifest.json', path: '/contract', ...(detail ? { detail } : {}) });
  const c = man?.contract;
  if (!isObj(c)) { E('package.contract-missing', { field: 'contract' }); return out; }
  for (const f of ['kind', 'version']) {
    if (c[f] === undefined || c[f] === null) E('package.contract-missing', { field: f });
    else if (typeof c[f] !== 'string' || c[f].trim() === '') E('package.contract-malformed', { field: f, reason: typeof c[f] !== 'string' ? 'not-a-string' : 'blank' });
  }
  const v = typeof c.version === 'string' && c.version.trim() !== '' ? c.version : null;
  if (v !== null) {
    if (!SEMVER.test(v)) E('package.contract-malformed', { field: 'version', reason: 'not-semver' });
    else {
      const supported = contracts?.versions?.kinds?.[spec.kind]?.supported;
      if (!Array.isArray(supported)) E('package.contract-unsupported-version', { actual: v, supported: [], reason: 'no-declaration-for-kind' });
      else if (!supported.includes(v)) E('package.contract-unsupported-version', { actual: v, supported: [...supported] });
    }
  }
  if (primary && isObj(primary.contract)) {
    if (typeof c.kind === 'string' && primary.contract.kind !== c.kind) E('package.contract-disagreement', { field: 'kind', manifest: c.kind, document: primary.contract.kind ?? null });
    if (v !== null && primary.contract.version !== v) E('package.contract-disagreement', { field: 'version', manifest: v, document: primary.contract.version ?? null });
  }
  const ex = man?.exporter;
  if (!isObj(ex) || typeof ex.version !== 'string' || ex.version.trim() === '') E('package.exporter-metadata-missing', { field: 'exporter.version' });
  return out;
}

function manifestChecks(spec, man, raw) {
  const out = []; const E = (code, subject, detail) => out.push({ code, severity: 'error', source: 'integrity', subject, path: '', ...(detail ? { detail } : {}) });
  if (man?.exporter?.name !== spec.exporterName) E('package.not-ours', 'manifest.json');
  if (man?.format !== spec.manifestFormat) E('package.unsupported-format', 'manifest.json', { expected: spec.manifestFormat, actual: man?.format ?? null });
  if (man?.contract?.kind !== spec.kind) E('package.kind-mismatch', 'manifest.json', { expected: spec.kind, actual: man?.contract?.kind ?? null });
  const files = isObj(man?.files) ? man.files : null;
  if (!files) E('package.integrity-metadata-missing', 'manifest.json');
  else {
    if (Object.keys(files).sort().join() !== [...spec.integrity].sort().join()) E('package.integrity-metadata-unexpected', 'manifest.json', { listed: Object.keys(files).sort() });
    for (const f of spec.integrity) if (raw.has(f) && files[f] !== digestOfBytes(raw.get(f))) E('package.member-modified', f);
  }
  return out;
}

const summarise = (findings, accepted) => ({ accepted, errors: findings.filter(f => f.severity === 'error').length, warnings: findings.filter(f => f.severity === 'warning').length });

/** DS-03 token package: members, integrity, recorded digests, and the DS-02 tokens contract. */
export function inspectTokenPackage({ entries, contracts, strictMembers = true }) {
  const spec = TOKEN_PACKAGE; const adm = admitMembers(entries, spec, { strictMembers }); const findings = [...adm.findings];
  const { docs, raw } = adm; const man = docs['manifest.json']; const tokens = docs['tokens.json'];
  let contract = null; const digests = { document: null, content: null, files: {} };
  if (man) findings.push(...manifestChecks(spec, man, raw), ...contractChecks(spec, man, tokens, contracts));
  for (const f of spec.integrity) if (raw.has(f)) digests.files[f] = digestOfBytes(raw.get(f));
  if (tokens) {
    contract = validateDocument('tokens', tokens, { contracts }, { artifact: 'tokens.json' });
    findings.push(...fromDs02(contract, 'ds02-tokens', 'tokens.json'));
    if (contract.accepted) {
      try {
        digests.document = digestOf(tokens); digests.content = digestOf({ modes: tokens.modes, tokens: tokens.tokens });
      } catch { findings.push({ code: 'package.not-canonicalizable', severity: 'error', source: 'integrity', subject: 'tokens.json', path: '' }); }
      if (man) {
        if (digests.document && man.documentDigest !== digests.document) findings.push({ code: 'package.document-digest-mismatch', severity: 'error', source: 'integrity', subject: 'tokens.json', path: '' });
        if (digests.content && man.contentDigest !== digests.content) findings.push({ code: 'package.content-digest-mismatch', severity: 'error', source: 'integrity', subject: 'tokens.json', path: '' });
        if (man.tokenCount !== Object.keys(tokens.tokens ?? {}).length) findings.push({ code: 'package.token-count-mismatch', severity: 'error', source: 'integrity', subject: 'manifest.json', path: '' });
      }
    }
  } else if (!findings.some(f => f.subject === 'tokens.json')) findings.push({ code: 'package.member-missing', severity: 'error', source: 'admission', subject: 'tokens.json', path: '' });
  const sorted = sortFindings(findings); const accepted = !sorted.some(f => f.severity === 'error');
  return { kind: 'tokens', ...summarise(sorted, accepted), findings: sorted, documents: { tokens, manifest: man, diagnostics: docs['diagnostics.json'] }, contract, digests };
}

/**
 * DS-04a component package. The token document is the caller's ACCEPTED token package document (or undefined). A package with ready
 * components and no token document is rejected by validatePackage (token.document-required); a supplied document is never trusted beyond
 * what its own package inspection accepted.
 */
export function inspectComponentPackage({ entries, contracts, tokens, strictMembers = true }) {
  const spec = COMPONENT_PACKAGE; const adm = admitMembers(entries, spec, { strictMembers }); const findings = [...adm.findings];
  const { docs, raw } = adm; const man = docs['manifest.json'];
  const complete = spec.members.every(m => docs[m]);
  const out = { kind: 'components', documents: docs, components: null, mappings: null, package: [], integrity: [] };
  if (man) { out.integrity = [...manifestChecks(spec, man, raw), ...contractChecks(spec, man, docs['components.json'], contracts)]; findings.push(...out.integrity); }
  if (complete) {
    const comps = docs['components.json'], maps = docs['mappings.json'], sources = docs['schema-sources.json'];
    out.components = validateDocument('components', comps, { contracts, tokens, schemaSources: sources }, { artifact: 'components.json' });
    out.mappings = validateDocument('mapping', maps, { contracts, registry: comps }, { artifact: 'mappings.json' });
    findings.push(...fromDs02(out.components, 'ds02-components', 'components.json'), ...fromDs02(out.mappings, 'ds02-mapping', 'mappings.json'));
    try {
      out.package = validatePackage({ components: comps, mappings: maps, sources, diagnostics: docs['diagnostics.json'], inventory: docs['inventory.json'], manifest: man, tokens, tokenReport: tokens ? { accepted: true } : undefined });
    } catch (e) {
      out.package = [{ code: 'package.validation-failed', severity: 'error', subject: '(package)', detail: { reason: String(e?.message ?? e).slice(0, 120) } }];
    }
    findings.push(...fromPackage(out.package));
  }
  const sorted = sortFindings(findings); const accepted = complete && !sorted.some(f => f.severity === 'error');
  return { ...out, ...summarise(sorted, accepted), findings: sorted, tokenEvidence: tokens ? 'supplied' : 'absent', digests: { componentsDigest: complete ? digestOf(docs['components.json']) : null, files: Object.fromEntries(spec.integrity.filter(f => raw.has(f)).map(f => [f, digestOfBytes(raw.get(f))])) } };
}
