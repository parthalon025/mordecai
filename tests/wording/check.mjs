// Wording check: scans every user-facing string in src/ (string literals, template text, JSX text)
// for words in banned.json. Comments, imports and identifiers are ignored. Exit 1 on any hit.
// Exceptions: an allow pattern in banned.json, or `// wording-ok: <reason>` on the line above.
// A rule names its words with "word" (a regex), "names" (a company file whose Principle and Proficiency
// names it adds) or "finder": "skins" (every registered Skin's own words, read by game-words.mjs, which the
// logic suites and the e2e use too: a file in a Skin's folder, src/lib/skins/<id>/, may say that Skin's own
// words, and no file may say another's). "except" lists the paths a rule skips. "case": true matches the word's
// capitals exactly. "labels": true also checks a one-word string that starts with a capital ("Raid"), which the
// id allow pattern would otherwise pass: there it reads as a label, while ids stay lower case ("raid").
// It also checks that code names no Skin outside the Skin's own folder: a file outside src/lib/skins/ reaches the
// Skins through the registry (src/lib/skins/index.ts) and the plain words (src/lib/skins/plain-words.ts), never a
// Skin's folder, passes none of the registry's members on (every caller imports them from @/lib/skins itself),
// and uses no registered Skin's id as one (the registry's PLAIN, SKINS and START_SKIN, and the company file's ids,
// name them): `usedAsSkinId` says where a string stands for a Skin, so the same letters elsewhere (the ":plain" fill
// option, a canvas node's "plain" state) pass with no waiver. A Skin's folder reaches no other Skin's folder.
// WORDING_ROOT scans another app folder instead of this one (tests/wording/check.test.mjs): the Skins come from
// its registry (src/lib/skins/index.ts), or this repo's when it has none; company files always come from this repo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { principleNames, skinWordFinder } from "./game-words.mjs";
import { loadSkins } from "./skin-registry.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const APP = path.resolve(process.env.WORDING_ROOT || REPO);
const ts = createRequire(path.resolve(REPO, "package.json"))("typescript");
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "banned.json"), "utf8"));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const registry = [APP, REPO].map((d) => path.join(d, "src/lib/skins/index.ts")).find((f) => fs.existsSync(f));
const skins = skinWordFinder(await loadSkins(registry));
/** The registered Skin whose folder holds this file, or null for any other file. */
const folderOf = (rel) => skins.ids.find((id) => rel.startsWith(`src/lib/skins/${id}/`)) ?? null;
const SKINS_DIR = "src/lib/skins/";
/** The src/ path an import from this file names ("@/lib/skins" and "./skins" from src/lib both give "src/lib/skins"). */
const importedPath = (rel, spec) => (spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? path.posix.join(path.posix.dirname(rel), spec) : "");
/** The Skin folder (src/lib/skins/<id>/) an import from this file reaches, or null: the registry and the plain words are no Skin's. */
const skinFolderImported = (rel, spec) => {
  const [, first] = importedPath(rel, spec).match(/^src\/lib\/skins\/([^/]+)/) ?? [];
  return first && !/^(index|plain-words)(\.ts)?$/.test(first) ? first : null;
};
const S = ts.SyntaxKind;
const SKINNY = /skin/i;
/** True when an expression or a name mentions a Skin: `skin.id`, `settings.skin`, `file.defaultSkin`, `builtInSkin`, `SKINS.find`. */
const mentionsSkin = (e) => SKINNY.test(e.getText());
/** True for `<p>.id` where <p> is a parameter of a callback given to a call that mentions a Skin (`SKINS.find((s) => s.id …)`). */
function idInSkinCallback(e) {
  if (!ts.isPropertyAccessExpression(e) || e.name.text !== "id" || !ts.isIdentifier(e.expression)) return false;
  for (let f = e.parent; f; f = f.parent)
    if ((ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && f.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === e.expression.text))
      return ts.isCallExpression(f.parent) && mentionsSkin(f.parent.expression);
  return false;
}
const skinSide = (e) => mentionsSkin(e) || idInSkinCallback(e);
const EQUALITY = [S.EqualsEqualsEqualsToken, S.ExclamationEqualsEqualsToken, S.EqualsEqualsToken, S.ExclamationEqualsToken];
/**
 * True when a string stands where a Skin's id goes: compared with or assigned to something that mentions a Skin
 * (`skin.id === "dungeon"`, `settings.skin = "plain"`, an `.id` in a callback over the Skins), passed to a call that
 * mentions one (`builtInSkin("plain")`, `allowedSkins.includes("plain")`), the value of a property, variable,
 * parameter or JSX attribute named for one (`defaultSkin: "plain"`, `allowedSkins: ["dungeon"]`, `skin="dungeon"`),
 * or a case of a switch on one. Elsewhere the same letters are another thing's: a fill option, a node's state.
 */
function usedAsSkinId(n) {
  let c = n;
  let p = c.parent;
  const climb = () => { c = p; p = c.parent; };
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || (ts.isConditionalExpression(p) && p.condition !== c) || (ts.isBinaryExpression(p) && (p.operatorToken.kind === S.BarBarToken || p.operatorToken.kind === S.QuestionQuestionToken)))) climb();
  if (p && ts.isArrayLiteralExpression(p)) {
    climb();
    while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p))) climb();
  }
  if (!p) return false;
  if (ts.isBinaryExpression(p)) {
    const other = p.left === c ? p.right : p.left;
    if (EQUALITY.includes(p.operatorToken.kind)) return skinSide(other);
    return p.operatorToken.kind === S.EqualsToken && p.right === c && skinSide(p.left);
  }
  if (ts.isCallExpression(p) || ts.isNewExpression(p)) return !!p.arguments?.includes(c) && mentionsSkin(p.expression);
  if ((ts.isPropertyAssignment(p) || ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p)) && p.initializer === c) return SKINNY.test(p.name.getText());
  if (ts.isJsxAttribute(p)) return SKINNY.test(p.name.getText());
  if (ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent)) return SKINNY.test(p.parent.name.getText());
  if (ts.isCaseClause(p) && p.expression === c) return skinSide(p.parent.parent.expression);
  return false;
}
/** True when an import from this file is the registry itself (src/lib/skins/index.ts). */
const registryImported = (rel, spec) => /^src\/lib\/skins(\/index(\.ts)?)?$/.test(importedPath(rel, spec));
/** The local names this file gives the registry's members (`import { PLAIN as P } from "@/lib/skins"` gives "P" → "PLAIN"). */
function registryNamesIn(sf, rel) {
  const names = new Map();
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !registryImported(rel, s.moduleSpecifier.text) || !s.importClause?.namedBindings || !ts.isNamedImports(s.importClause.namedBindings)) continue;
    for (const el of s.importClause.namedBindings.elements) names.set(el.name.text, (el.propertyName ?? el.name).text);
  }
  return names;
}
const rules = cfg.rules.map((r) => {
  if (r.finder === "skins") return { ...r, findIn: (rel) => skins.foreignTo(folderOf(rel)) };
  const word = [r.word, r.names && principleNames(read(r.names))].filter(Boolean).join("|");
  const re = new RegExp(`\\b(${word})\\b`, r.case ? "" : "i");
  const find = (s) => s.match(re)?.[0] ?? "";
  return { ...r, findIn: () => find };
});
const allow = cfg.allow.map((a) => new RegExp(a, "gi"));
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name)) files.push(p); } };
walk(path.join(APP, "src"));
/** Text helpers whose string arguments are words on screen ("3 crawlers"), not ids: module → names. */
const NOUN_HELPERS = { "@/lib/text": ["plural"] };
const LABEL_ATTRS = /^(aria-label|title|label|placeholder|alt)$/;
/**
 * True when a string is put on screen as it stands: a JSX child, the text of a template, a label attribute,
 * or the noun of a count; through any conditional, parentheses or "+" on the way. Elsewhere a one-word
 * lower-case string reads as an id ("raid").
 */
function onScreen(n, nounHelpers) {
  let c = n;
  let p = c.parent;
  while (p && (ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.PlusToken))) {
    if (ts.isConditionalExpression(p) && p.condition === c) return false;
    c = p;
    p = c.parent;
  }
  if (!p) return false;
  if (ts.isTemplateSpan(p)) return true;
  if (ts.isJsxExpression(p)) {
    const q = p.parent;
    if (q && (ts.isJsxElement(q) || ts.isJsxFragment(q))) return true;
    return !!q && ts.isJsxAttribute(q) && LABEL_ATTRS.test(q.name.getText());
  }
  return ts.isCallExpression(p) && p.arguments.includes(c) && nounHelpers.has(p.expression.getText());
}

/** The local names this file gives the noun helpers (`import { plural as p } from "@/lib/text"` gives "p"). */
function nounHelpersIn(sf) {
  const names = new Set();
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !s.importClause?.namedBindings || !ts.isNamedImports(s.importClause.namedBindings)) continue;
    const helpers = NOUN_HELPERS[s.moduleSpecifier.text] ?? [];
    for (const el of s.importClause.namedBindings.elements) if (helpers.includes((el.propertyName ?? el.name).text)) names.add(el.name.text);
  }
  return names;
}

/** The banned words in one file's UI strings, as report lines. */
function scan(rel, text) {
  const hits = [];
  const f = rel;
  const lines = text.split("\n");
  const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nouns = nounHelpersIn(sf);
  const hit = (n, what) => {
    const line = sf.getLineAndCharacterOfPosition(n.getStart()).line;
    if (/wording-ok/.test(lines[line - 1] ?? "") || /wording-ok/.test(lines[line] ?? "")) return;
    hits.push(`${rel}:${line + 1}  ${what}`);
  };
  const inSkins = rel.startsWith(SKINS_DIR);
  const fromRegistry = inSkins ? new Map() : registryNamesIn(sf, rel);
  const reexport = (n, what) => hit(n, `${what} -> a re-export of the registry: import it from @/lib/skins where it's used`);
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      const spec = n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : "";
      const into = spec && skinFolderImported(rel, spec);
      if (into && (!inSkins || (folderOf(rel) !== null && folderOf(rel) !== into)))
        hit(n, `"${spec}" -> a Skin's folder: reach the Skins through the registry (@/lib/skins) or the plain words (@/lib/skins/plain-words)`);
      // The registry is the one way in: outside src/lib/skins/ nothing passes its members on.
      if (!inSkins && ts.isExportDeclaration(n) && !n.isTypeOnly) {
        if (spec && registryImported(rel, spec)) reexport(n, n.exportClause && ts.isNamedExports(n.exportClause) ? n.exportClause.elements.map((e) => (e.propertyName ?? e.name).text).join(", ") : `"${spec}"`);
        else if (!spec && n.exportClause && ts.isNamedExports(n.exportClause))
          for (const e of n.exportClause.elements) {
            const member = fromRegistry.get((e.propertyName ?? e.name).text);
            if (member && !e.isTypeOnly) reexport(e, member);
          }
      }
      return;
    }
    const k = n.kind;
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
        // One word: a label when capitalized or put on screen, otherwise an id.
        const one = /^[\w-]+$/.test(raw.trim()) ? raw.trim() : "";
        const label = one && (/^[A-Z]/.test(one) || onScreen(n, nouns)) ? one : "";
        for (const r of rules) {
          if (r.except?.some((dir) => rel.startsWith(dir))) continue;
          const find = r.findIn(rel);
          const m = find(s) || (r.labels && label ? find(label) : "");
          if (m) hit(n, `"${m}" -> use ${r.use}   | ${(n.text ?? "").trim().slice(0, 90)}`);
        }
        if (!inSkins && skins.ids.includes(raw) && usedAsSkinId(n)) hit(n, `"${raw}" -> a Skin's id: name it through the registry (PLAIN, SKINS, START_SKIN in @/lib/skins) or the company file`);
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
if (hits.length) { console.log(`Wording check: ${hits.length} banned word(s) in UI strings or Skin(s) named outside their folders\n` + hits.join("\n")); process.exit(1); }
console.log(`Wording check: ok (${files.length} files)`);
