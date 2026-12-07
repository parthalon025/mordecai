// Wording check: scans every user-facing string in src/ (string literals, template text, JSX text)
// for words in banned.json. Comments, imports and identifiers are ignored. Exit 1 on any hit.
// Exceptions: an allow pattern in banned.json, or `// wording-ok: <reason>` on the line above.
// A rule with "in" applies only to files under those paths: an area whose game words come from the Skin
// (word() in src/lib/skin.ts), so a literal one is flagged. "case": true matches the word's capitals exactly.
// "labels": true also checks a one-word string that starts with a capital ("Raid"), which the id allow
// pattern would otherwise pass: there it reads as a label, while ids stay lower case ("raid").
// WORDING_ROOT scans another app folder instead of this one (tests/wording/check.test.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(process.env.WORDING_ROOT || path.resolve(HERE, "../.."));
const ts = createRequire(path.resolve(HERE, "../../package.json"))("typescript");
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "banned.json"), "utf8"));
const rules = cfg.rules.map((r) => ({ ...r, re: new RegExp(`\\b(${r.word})\\b`, r.case ? "" : "i") }));
const allow = cfg.allow.map((a) => new RegExp(a, "gi"));
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name)) files.push(p); } };
walk(path.join(APP, "src"));
/** The banned words in one file's UI strings, as report lines. */
function scan(rel, text) {
  const hits = [];
  const f = rel;
  const lines = text.split("\n");
  const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    const k = n.kind, S = ts.SyntaxKind;
    if (k === S.StringLiteral || k === S.NoSubstitutionTemplateLiteral || k === S.TemplateHead || k === S.TemplateMiddle || k === S.TemplateTail || k === S.JsxText) {
      // Skip property keys, type positions and className-ish attributes.
      const p = n.parent;
      const isKey = p && (ts.isPropertyAssignment(p) || ts.isPropertySignature(p)) && p.name === n;
      const isType = p && ts.isLiteralTypeNode(p);
      const attr = p && ts.isJsxAttribute(p) ? p.name.getText() : "";
      if (!isKey && !isType && !/^(className|to|href|path|id|key|data-.*)$/.test(attr)) {
        const raw = n.text ?? n.getText();
        let s = raw;
        for (const a of allow) s = s.replace(a, " ");
        const label = /^[A-Z][\w-]*$/.test(raw.trim()) ? raw.trim() : "";
        for (const r of rules) {
          if (r.in && !r.in.some((dir) => rel.startsWith(dir))) continue;
          const m = s.match(r.re) ?? (r.labels && label ? label.match(r.re) : null);
          if (!m) continue;
          const line = sf.getLineAndCharacterOfPosition(n.getStart()).line;
          if (/wording-ok/.test(lines[line - 1] ?? "") || /wording-ok/.test(lines[line] ?? "")) continue;
          hits.push(`${rel}:${line + 1}  "${m[0]}" -> use ${r.use}   | ${(n.text ?? "").trim().slice(0, 90)}`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return hits;
}

const hits = [];
for (const f of files) {
  const rel = path.relative(APP, f).replaceAll("\\", "/");
  if (cfg.skipFiles.some((s) => rel.includes(s))) continue;
  hits.push(...scan(rel, fs.readFileSync(f, "utf8")));
}
if (hits.length) { console.log(`Wording check: ${hits.length} banned word(s) in UI strings\n` + hits.join("\n")); process.exit(1); }
console.log(`Wording check: ok (${files.length} files)`);
