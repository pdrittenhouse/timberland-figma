// Plain-language text for every finding code the plugin can show. The codes themselves belong to the framework and are never renamed here; this
// table only explains them. tests/core/explain.test.mjs scans the pinned validators and fails if any emitted code lacks an entry.
export interface Text { title: string; explanation: string; action: string }
const t = (title: string, explanation: string, action: string): Text => ({ title, explanation, action });
const REGEN = 'Regenerate the package with the framework exporter; do not edit its files.';
export const TEXT: Record<string, Text> = {
  // ---- selection and session (plugin-level)
  'selection.wrong-package-kind': t('Wrong kind of package', 'The files chosen identify themselves as a different package than this slot expects.', 'Choose the token export for the Token slot and the component registry for the Component slot.'),
  'selection.no-manifest': t('No manifest.json in the selection', 'A package is identified by its manifest.json; without one the kind cannot be determined.', 'Select every file of the package, including manifest.json.'),
  'selection.read-failed': t('A selected file could not be read', 'The browser could not read one of the chosen files.', 'Choose the files again.'),
  'selection.too-many-files': t('Too many files selected', 'A package has three or six members.', 'Select only the files of one package.'),
  'session.token-evidence-absent': t('No token package supplied', 'The component package was inspected without token evidence, so its token dependencies cannot be verified against a token export.', 'Add the matching token export to report full compatibility.'),
  'session.token-package-rejected': t('Token package was rejected', 'Its token document is not trusted, so the component package is treated as having no token evidence.', 'Fix the token package findings first.'),
  // ---- admission
  'package.no-members': t('Nothing was selected', 'The selection holds no files.', 'Select the package files.'),
  'package.member-name-invalid': t('Unsafe or invalid file name', 'A selected file has a name that is not a plain file name (path separators, traversal, hidden or control characters).', 'Select the original exported files without renaming them.'),
  'package.duplicate-member': t('The same file was selected twice', 'A package member may appear once; the plugin never picks one of two candidates.', 'Select each file once.'),
  'package.member-not-bytes': t('File content unreadable', 'A member did not arrive as bytes.', 'Choose the files again.'),
  'package.unexpected-member': t('File is not part of this package', 'The package definition lists its members; any other file is refused rather than ignored.', 'Remove the extra file from the selection.'),
  'package.member-missing': t('A required package file is missing', 'The package is incomplete, so nothing in it can be trusted.', 'Select every member of the package.'),
  'package.member-too-large': t('File exceeds the size limit', 'The file is larger than the contract reader allows (4 MiB).', 'Use the exporter output; a file this large is not a valid package member.'),
  'package.member-malformed': t('File is not valid strict JSON', 'The file is not UTF-8 JSON, has a duplicate key, is too deep, or is not an object.', REGEN),
  'package.sources-not-an-object': t('Schema sources are not an object', 'schema-sources.json has the wrong shape.', REGEN),
  // ---- integrity
  'package.not-ours': t('Not written by the Timberland exporter', 'manifest.json does not name the expected exporter.', 'Use output of the matching design-system exporter.'),
  'package.unsupported-format': t('Unsupported package format', 'The manifest format is not one this plugin version reads.', 'Update the plugin or regenerate with a supported exporter.'),
  'package.kind-mismatch': t('Contract kind mismatch', 'The manifest declares a different contract kind than the package type.', REGEN),
  'package.contract-missing': t('Manifest contract identity missing', 'manifest.json has no contract kind or version, so the document version it was written against is unknown.', REGEN),
  'package.contract-malformed': t('Manifest contract identity malformed', 'The manifest contract kind or version is not a non-blank text value in MAJOR.MINOR.PATCH form.', REGEN),
  'package.contract-unsupported-version': t('Unsupported contract version', 'The manifest declares a contract version this plugin build does not list as supported. Newer versions are refused until the pinned contract lists them.', 'Regenerate with a matching exporter, or update the plugin to a build pinned to that contract version.'),
  'package.contract-disagreement': t('Manifest and document disagree', 'The manifest and the primary document declare different contract kinds or versions, so the package is inconsistent.', REGEN),
  'package.exporter-metadata-missing': t('Exporter metadata missing', 'manifest.json does not record the exporter version. (The exporter version is separate from the contract version and is not compared with it.)', REGEN),
  'package.integrity-metadata-missing': t('No integrity metadata', 'manifest.json has no file digests, so modification cannot be detected.', REGEN),
  'package.integrity-metadata-unexpected': t('Unexpected integrity metadata', 'The manifest lists different files than the package defines.', REGEN),
  'package.member-modified': t('File changed since export', 'The file bytes no longer match the digest recorded in the manifest.', REGEN),
  'package.document-digest-mismatch': t('Token document digest mismatch', 'tokens.json does not reproduce the digest recorded in the manifest.', REGEN),
  'package.content-digest-mismatch': t('Token content digest mismatch', 'The token content does not reproduce the recorded content digest.', REGEN),
  'package.token-count-mismatch': t('Token count mismatch', 'The manifest token count differs from the document.', REGEN),
  'package.not-canonicalizable': t('Document cannot be canonicalized', 'A value cannot be represented in the canonical form used for digests.', REGEN),
  'package.validation-failed': t('Package validation could not run', 'The package is shaped so unexpectedly that validation stopped; it is treated as rejected.', REGEN),
  'package.structure-unreadable': t('Component structure unreadable', 'Slots or children could not be read.', REGEN),
  // ---- package consistency
  'package.duplicate-component-id': t('Duplicate component identity', 'Two components share one logical id.', REGEN),
  'package.duplicate-schema-ref': t('Duplicate schema reference', 'Two components point at one schema source.', REGEN),
  'package.schema-source-missing': t('Schema source missing', 'A component references a schema source that is not in schema-sources.json, so its digest cannot be reproduced.', REGEN),
  'package.schema-source-malformed': t('Schema source malformed', 'A schema source does not have the expected shape.', REGEN),
  'package.schema-source-mismatch': t('Schema source is for another block', 'The source does not describe the block the component targets.', REGEN),
  'package.schema-digest-mismatch': t('Schema digest cannot be reproduced', 'The digest recorded for a component is not the digest of its schema source.', REGEN),
  'package.unreferenced-schema-source': t('Unreferenced schema source', 'A schema source belongs to no component.', REGEN),
  'package.mapping-set-differs-from-ready-set': t('Mappings and ready set disagree', 'The accepted mappings do not match the components marked ready.', REGEN),
  'package.counts-differ': t('Recorded counts differ', 'Counts in diagnostics do not match the registry.', REGEN),
  'package.diagnostics-component-set-differs': t('Diagnostics cover other components', 'diagnostics.json describes a different component set.', REGEN),
  'package.diagnostics-digest-differs': t('Diagnostics digest differs', 'A digest recorded in diagnostics does not match its source.', REGEN),
  'package.inventory-component-set-differs': t('Inventory covers other components', 'inventory.json lists a different component set.', REGEN),
  'package.manifest-differs': t('Manifest disagrees with the registry', 'A digest or count in manifest.json does not match the files.', REGEN),
  // ---- structure and readiness
  'structure.cardinality': t('Slot cardinality invalid', 'A slot declares an impossible minimum or maximum.', REGEN),
  'structure.child-not-allowed': t('Child not allowed in slot', 'A component lists a child its slot does not permit.', REGEN),
  'structure.child-without-slot': t('Child without a slot', 'A child is listed but no slot holds it.', REGEN),
  'structure.dependency-cycle': t('Required-child cycle', 'Components require each other in a loop, so none can be ready.', 'Review the component relationships.'),
  'structure.relation-asymmetric': t('Parent and child disagree', 'One side declares a relationship the other does not.', REGEN),
  'structure.required-child-not-ready': t('A required child is not ready', 'A ready component writes a child that is itself not ready.', 'Complete the child component first.'),
  'structure.required-child-unmapped': t('A required child has no accepted mapping', 'A ready component requires a child with no accepted mapping.', 'Review and accept the child mapping.'),
  'structure.required-slot-uncovered': t('Required slot has no allowed child', 'A slot with a minimum has nothing it may contain.', REGEN),
  'structure.slot-overfilled': t('Slot overfilled', 'A slot lists more children than its maximum.', REGEN),
  'structure.wrong-parent': t('Parent restriction not met', 'A child is placed under a parent it is restricted from.', REGEN),
  // ---- tokens
  'token.alias-cycle': t('Alias cycle', 'Token aliases refer to each other in a loop; no value can be resolved.', 'Fix the alias in the project theme.'),
  'token.alias-target-missing': t('Alias target missing', 'A token aliases another token that is not in the document.', 'Export the target token or fix the alias.'),
  'token.dependency-digest-missing': t('Token dependency digest missing', 'The component record has no digest binding it to its token dependencies.', REGEN),
  'token.dependency-disagreement': t('Token dependencies disagree', 'components.json and diagnostics.json declare different token dependencies. The registry statement is the minimum that is enforced.', REGEN),
  'token.dependency-evidence-missing': t('Token dependency evidence missing', 'diagnostics.json lacks the evidence for a dependency the registry declares. Removing it does not remove the requirement.', REGEN),
  'token.dependency-missing': t('Referenced token is missing', 'A token the component depends on is not in the token package.', 'Supply the matching token export.'),
  'token.dependency-stale': t('Referenced tokens changed', 'The tokens a component depends on differ from those recorded when the package was built.', 'Regenerate the component package against the current token export.'),
  'token.diagnostics-record-missing': t('Diagnostics record missing', 'A ready component has no diagnostics record.', REGEN),
  'token.document-identity-differs': t('Token document differs from the one used at export', 'Unrelated tokens changed; the component dependencies still verify. This is a warning, not proof the packages belong together.', 'Regenerate the component package if exact identity matters.'),
  'token.document-invalid': t('Token document is not valid', 'The token document supplied as evidence does not satisfy its contract.', 'Fix the token package.'),
  'token.document-required': t('Token package required', 'A ready component depends on tokens that cannot be verified without a token package.', 'Add the matching token package.'),
  'token.no-default-mode': t('No default mode', 'The token document has no default mode to evaluate.', 'Fix the token export.'),
  'token.type-mismatch': t('Token type differs from the reviewed dependency', 'A referenced token has another type than the reviewed mapping expects.', 'Review the dependency or the token.'),
  'token.unresolved': t('Referenced token is unresolved', 'A referenced token has no resolved value.', 'Fix the token source.'),
  'token.unsupported': t('Referenced token is unsupported', 'A referenced token uses an expression the exporter does not support.', 'Not usable until a supported value exists.'),
};
export function explain(code: string, remediation?: string): Text {
  const e = TEXT[code]; if (e) return e;
  const fallback = remediation ? { title: code, explanation: 'Reported by the DS-02 contract validator.', action: remediation } : { title: code, explanation: 'Reported by the framework validator.', action: 'See the framework design-integration guide for this code.' };
  return fallback;
}
