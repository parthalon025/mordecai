#!/usr/bin/env node
// Goals-met checker: node tests/tools/ticket-check.mjs <ticket.md> [--run]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultOut } from "./default-out.mjs";

const ROOT = process.env.TICKET_CHECK_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = process.env.E2E_OUT || defaultOut("e2e", ROOT);
const args = process.argv.slice(2);
const run = args.includes("--run");
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: ticket-check.mjs <ticket.md> [--run]");
  process.exit(2);
}
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])
    : [];

const unquote = (s) => s.replace(/^["“](.*)["”]$/s, "$1");

function verify(item) {
  const m = item.match(/^(gen|e2e|file|shot):\s*(.*)$/s);
  if (!m) return /^n\/a\b/i.test(item) ? null : `unknown evidence "${item}"`;
  const [, kind, rest] = m;
  if (kind === "file") {
    return fs.existsSync(path.join(ROOT, rest.trim())) ? null : `file missing: ${rest.trim()}`;
  }
  if (kind === "shot") {
    const f = path.join(OUT, rest.trim());
    if (!fs.existsSync(f)) return `screenshot missing in ${OUT}: ${rest.trim()}`;
    return fs.statSync(f).size > 1000 ? null : `screenshot is empty or broken: ${rest.trim()}`;
  }
  if (kind === "gen") {
    const q = rest.match(/^(\S+)\s*(.*)$/s);
    const gen = path.join(ROOT, "tests/gen", q[1] + ".ts");
    if (!fs.existsSync(gen)) return `gen suite missing: tests/gen/${q[1]}.ts`;
    const text = unquote(q[2].trim());
    if (text && !fs.readFileSync(gen, "utf8").includes(text)) return `"${text}" not in tests/gen/${q[1]}.ts`;
    return null;
  }
  const step = unquote(rest.trim());
  const specs = walk(path.join(ROOT, "tests/e2e/specs")).filter((f) => f.endsWith(".mjs"));
  return specs.some((f) => fs.readFileSync(f, "utf8").includes(step)) ? null : `e2e step not in tests/e2e/specs: "${step}"`;
}

let fails = 0, total = 0;
const out = (ok, msg) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) fails++;
};

const st = lines.map((l) => l.match(/^\**Status:?\**:?\s*(.*)$/i)).find(Boolean);
const status = st ? st[1].replace(/^\**\s*/, "") : "";
out(/^done\b/i.test(status), `Status: ${status ? status.slice(0, 40) : "(missing)"}${/^done\b/i.test(status) ? "" : " (must be done)"}`);

for (const l of lines) {
  const b = l.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
  if (!b) continue;
  total++;
  const label = b[2].replace(/\s*\(evidence:.*\)\s*$/, "").slice(0, 70);
  if (b[1] === " ") { out(false, `[ ] ${label}: unchecked`); continue; }
  const ev = b[2].match(/\(evidence:\s*(.*)\)\s*$/);
  if (!ev) { out(false, `[x] ${label}: no evidence tag`); continue; }
  const items = ev[1].split(/\s*;\s*/).filter(Boolean);
  if (!items.length) { out(false, `[x] ${label}: empty evidence`); continue; }
  const bad = [];
  for (const it of items) {
    if (/^n\/a\b/i.test(it) && !/^n\/a\s*[—–-]\s*\S/i.test(it)) bad.push("n/a needs a reason");
    else if (run) { const r = verify(it); if (r) bad.push(r); }
  }
  out(!bad.length, `[x] ${label}: ${bad.length ? bad.join("; ") : "evidence ok" + (run ? " (verified)" : " (not verified, use --run)")}`);
}
if (!total) out(false, "no acceptance boxes found");
console.log(`\n${fails ? "FAIL" : "PASS"}: ${total} boxes, ${fails} failing`);
process.exit(fails ? 1 : 0);
