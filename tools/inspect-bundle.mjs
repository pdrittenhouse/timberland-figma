#!/usr/bin/env node
// Inspects the BUILT plugin (dist/code.js, dist/ui.html) for what must not be there, and writes dist/bundle-inspection.json.
//   node tools/inspect-bundle.mjs            exit 0 clean, 1 findings
// Controller (Figma main-thread sandbox): no Node runtime (require/import/node:/process/Buffer), no network, no dynamic code, and no
//   document-writing API of any kind. UI (browser iframe): no network, no dynamic code, no HTML injection sinks, no external resources, a
//   Content-Security-Policy that forbids connections, and a manifest template that requests no permission and no network.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTemplate } from './make-manifest.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NODE = [/\brequire\s*\(/, /["'`]node:[a-z_/]+["'`]/, /\bprocess\s*\.\s*(env|argv|platform|cwd|versions)/, /\bBuffer\s*\./, /\b__dirname\b/, /\bmodule\.exports\b/, /^\s*import\s/m, /\bimport\s*\(/];
const NET = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bEventSource\b/, /\bsendBeacon\b/, /\bimportScripts\b/, /\bnew\s+Worker\b/, /\bSharedWorker\b/];
const DYN = [/\beval\s*\(/, /\bnew\s+Function\b/, /\bFunction\s*\(\s*['"`]/, /\bsetTimeout\s*\(\s*['"`]/];
const SINK = [/\binnerHTML\b/, /\bouterHTML\b/, /\binsertAdjacentHTML\b/, /\bdocument\.write\b/, /\bsrcdoc\b/, /\bcreateContextualFragment\b/, /\bDOMParser\b/];
// Every Figma API that creates, changes, deletes, stores or publishes something. The controller may call none of them.
const WRITE = [/figma\s*\.\s*(create[A-Za-z]*|variables|importComponentByKeyAsync|importComponentSetByKeyAsync|importStyleByKeyAsync|loadFontAsync|group|ungroup|flatten|union|subtract|intersect|exclude|commitUndo|triggerUndo|saveVersionHistoryAsync|clientStorage|setFileThumbnailNodeAsync|openExternal|showUI\b(?!\()|teamLibrary|payments|currentPage\s*=[^=]|loadAllPagesAsync|getNodeByIdAsync|getLocal[A-Za-z]*Async|root\s*\.\s*set[A-Za-z]*)/,
  /(?<!\bui|\bui\s)\.resize\s*\(/,
  /\.(setPluginData|setSharedPluginData|setRelaunchData|appendChild|insertChild|remove|resizeWithoutConstraints|setValueForMode|addMode|createInstance|swapComponent|detachInstance)\s*\(/];
const hits = (text, res) => res.flatMap(re => { const m = text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')); return m ? [...new Set(m.map(x => x.trim().slice(0, 60)))] : []; });

export function inspectTexts(code, ui, tpl) {
const report = { controller: { bytes: code.length, node: hits(code, NODE), network: hits(code, NET), dynamic: hits(code, DYN), documentWrites: hits(code, WRITE) }, ui: { bytes: ui.length, node: hits(ui.replace(/<style[\s\S]*?<\/style>/, ''), [/\brequire\s*\(/, /["'`]node:[a-z_/]+["'`]/, /\bprocess\s*\.\s*(env|argv|platform|cwd)/, /\b__dirname\b/]), network: hits(ui, NET), dynamic: hits(ui, DYN), htmlSinks: hits(ui, SINK) } };
const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(ui)?.[1] ?? '';
report.ui.csp = csp; report.ui.cspForbidsConnections = /connect-src 'none'/.test(csp) && /default-src 'none'/.test(csp);
report.ui.externalResourceTags = (ui.match(/<(?:script|link|img|iframe|source|audio|video)\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//gi) ?? []).length + (ui.match(/<script[^>]+\bsrc=/gi) ?? []).length;
// URLs that appear as DATA (contract schema ids etc.) are listed, not forbidden; none may be fetched because no network API exists and the CSP forbids it.
report.ui.urlLiterals = [...new Set(ui.match(/https?:\/\/[A-Za-z0-9._~:/?#@!$&*+,;=%-]+/g) ?? [])].sort().slice(0, 40);
report.controller.urlLiterals = [...new Set(code.match(/https?:\/\/[^\s"'`]+/g) ?? [])];
// Typography (DS-04b.1 R04): the page names no web font, defines no @font-face and fetches no font file; the CSP keeps font-src at data: only.
const css = (ui.match(/<style[^>]*>([\s\S]*?)<\/style>/g) ?? []).join('\n');
report.ui.typography = { fontFaceRules: (css.match(/@font-face/g) ?? []).length, namesInter: /\bInter\b/.test(css), externalCssUrls: (css.match(/url\(\s*["']?(?!data:)[^)]*\)/gi) ?? []).length, fontSrc: /font-src ([^;]+)/.exec(csp)?.[1] ?? null, systemStack: /--sans:\s*system-ui/.test(css) && /font:[^;}]*var\(--sans\)/.test(css) };
report.manifest = { problems: checkTemplate(tpl), permissions: tpl.permissions ?? null, networkAccess: tpl.networkAccess?.allowedDomains };
const bad = [...report.controller.node, ...report.controller.network, ...report.controller.dynamic, ...report.controller.documentWrites, ...report.controller.urlLiterals, ...report.ui.node, ...report.ui.network, ...report.ui.dynamic, ...report.ui.htmlSinks, ...report.manifest.problems];
const ty = report.ui.typography; if (ty.fontFaceRules || ty.namesInter || ty.externalCssUrls) bad.push('UI CSS declares or names a web font'); if (ty.fontSrc !== 'data:') bad.push('CSP font-src must be exactly data:'); if (!ty.systemStack) bad.push('UI text must use the system font stack'); if (/static\.figma\.com/.test(csp)) bad.push('CSP must not allow Figma hosts');
if (!report.ui.cspForbidsConnections) bad.push('UI has no connection-forbidding CSP'); if (report.ui.externalResourceTags) bad.push('UI references an external resource');
report.clean = bad.length === 0; report.problems = bad;
return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
const code = read('dist/code.js'), ui = read('dist/ui.html'); const report = inspectTexts(code, ui, JSON.parse(read('plugin/manifest.template.json')));
fs.writeFileSync(path.join(root, 'dist/bundle-inspection.json'), JSON.stringify(report, null, 2) + '\n');
console.log(report.clean ? `bundle inspection clean: controller ${code.length} bytes, UI ${ui.length} bytes; ${report.ui.urlLiterals.length} URL literals in UI data (none fetchable)` : "bundle inspection FAILED:\n  " + report.problems.join("\n  "));
process.exit(report.clean ? 0 : 1);
}
