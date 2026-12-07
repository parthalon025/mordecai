// Wording check: scans every user-facing string in src/ (string literals, template text, JSX text)
// for words in banned.json. Comments, imports and identifiers are ignored. Exit 1 on any hit.
// Exceptions: an allow pattern in banned.json, or `// wording-ok: <reason>` on the line above.
// A rule with "files" applies only to those files (a path, or a folder ending in "/"); others apply everywhere.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, "../..");
const ts = createRequire(path.join(APP, "package.json"))("typescript");
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "banned.json"), "utf8"));
const rules = cfg.rules.map((r) => ({ ...r, re: new RegExp(`\\b(${r.word})\\b`, "i") }));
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
        let s = n.text ?? n.getText();
        for (const a of allow) s = s.replace(a, " ");
        for (const r of rules) {
          if (r.files && !r.files.some((f) => (f.endsWith("/") ? rel.startsWith(f) : rel === f))) continue;
          const m = s.match(r.re);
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

// The check checks itself first: a literal game word in a migrated area is caught, the Skin's
// placeholder text is not, and an area not yet migrated is left alone.
const SELF = [
  ["src/pages/guilds.tsx", 'const t = "Form a guild";', 1],
  ["src/components/strengths/loot-card.tsx", "const x = <p>No loot yet</p>;", 1],
  ["src/lib/versions.ts", "const t = `Duel prep for ${n}`;", 1],
  ["src/pages/guilds.tsx", 'const t = fill("Form {guild:a}");', 0],
  ["src/lib/party-overview.ts", 'const t = fill("{Duel prep:plain} and {Party:many}");', 0],
  ["src/pages/tactics.tsx", 'const t = "Plan a duel";', 1],
  ["src/lib/boss-content.ts", 'const t = "Form a guild";', 0],
];
for (const [rel, text, want] of SELF) {
  const got = scan(rel, text).length;
  if (got !== want) {
    console.log(`Wording check: self-test failed on ${rel} (${text}): ${got} hit(s), expected ${want}`);
    process.exit(1);
  }
}

const hits = [];
for (const f of files) {
  const rel = path.relative(APP, f).replaceAll("\\", "/");
  if (cfg.skipFiles.some((s) => rel.includes(s))) continue;
  hits.push(...scan(rel, fs.readFileSync(f, "utf8")));
}
if (hits.length) { console.log(`Wording check: ${hits.length} banned word(s) in UI strings\n` + hits.join("\n")); process.exit(1); }
console.log(`Wording check: ok (${files.length} files)`);
