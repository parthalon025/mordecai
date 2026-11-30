// Copilot round trip at the Raid tree seam: filled briefs, paste import, fix loop.
import fs from "node:fs";
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { fillDraftBrief, fillFixBrief, BRIEF_FILES } from "@/lib/copilot-briefs";
import { importRaid, exportRaid, commitImport, roomFromTree } from "@/lib/raid-tree";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const root = process.cwd().replace(/tests\/gen\/?$/, "");
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/* ---------- Brief text matches the contract files ---------- */
{
  for (const [file, text] of Object.entries(BRIEF_FILES)) {
    const p = `${root}docs/specs/${file}`;
    ok(fs.existsSync(p) && fs.readFileSync(p, "utf8") === text, `embedded copy of ${file} matches the docs file`);
  }
}

/* ---------- Copy for Copilot: draft-raid x1.1 filled, no names ---------- */
{
  const b = fillDraftBrief({ category: "customer-escalation", pressures: ["time", "conflict"], notes: "Ana Lima asked twice. Support is short on people." }, ["Ana Lima", "Bo"]);
  ok(b.includes("Work category: Customer escalation"), "category label filled");
  ok(b.includes("Pressures (1–3): time, conflict"), "pressures filled");
  ok(b.includes("[person] asked twice. Support is short on people."), "notes filled with Party names removed");
  ok(!/Ana|Lima/.test(b), "no Party name in the brief");
  ok(!/\{\{/.test(b) && !b.includes("<!--"), "every placeholder filled; Mordecai comment dropped");
  ok(b.includes('"$id"') || b.includes('"$schema"'), "the x1.1 schema is appended");
  ok(b.includes("ask me up to 3 short questions"), "asks up to three questions first");
  const empty = fillDraftBrief({ category: "customer-escalation", pressures: [], notes: "  " }, []);
  ok(/My notes on the situation: \(none\)/.test(empty) && /Pressures \(1–3\): \(none chosen\)/.test(empty), "empty notes and pressures say so");
  ok(!/\bBo\b/.test(fillDraftBrief({ category: "customer-escalation", pressures: [], notes: "Bo and Bob" }, ["Bo"]).split("## Before")[0]!.replace("Bob", "")), "short names removed on word boundaries only");
}

/* ---------- Exit: 3 seeded errors fixed through one fix loop ---------- */
{
  const o: Json = JSON.parse(JSON.stringify(OWNER));
  o.approaches[0].goesTo = "R99"; // missing-ref
  o.reactions[0].source = "Carrier pigeon"; // shape
  o.room.title = "A team escalation"; // banned word
  o.extraField = true; // unknown field
  const pasted = "\uFEFF```json\n" + JSON.stringify(o, null, 2).replace(/"title": "A team escalation"/, "\u201Ctitle\u201D: \u201CA team escalation\u201D").replace(/\n(\s*)\]/, ",\n$1]") + "\n```";
  const first = importRaid(pasted, { names: ["Ana Lima"] });
  ok(!first.errors.ok && first.tree === null, "the seeded paste parses but fails its checks");
  const rules = new Set(first.errors.issues.map((i) => i.rule));
  ok(rules.has("unknown-field") && rules.has("schema-shape"), `issues name the rules: ${[...rules]}`);
  const fix = fillFixBrief(first.errors, pasted, ["Ana Lima"]);
  ok(fix.includes('"format": "mordecai.importerrors/1"') && fix.includes('"rule": "unknown-field"'), "fix brief carries the importerrors object");
  ok(fix.includes('"extraField": true') && !fix.includes("```json\n```"), "fix brief carries the last pasted JSON, unfenced");
  ok(!/\{\{/.test(fix) && !fix.includes("<!--"), "fix brief fully filled");
  ok(!fix.includes("\uFEFF"), "byte-order mark not passed on");
  // Copilot's reply: fixes only the listed fields.
  const back: Json = JSON.parse(JSON.stringify(o));
  back.approaches[0].goesTo = OWNER.approaches[0].goesTo; back.reactions[0].source = OWNER.reactions[0].source; back.room.title = OWNER.room.title; delete back.extraField;
  const second = importRaid("```\n" + JSON.stringify(back) + "\n```", { names: ["Ana Lima"] });
  ok(second.errors.issues.filter((i) => i.severity === "error").length === 0 && second.tree !== null, `one loop gives a clean draft: ${JSON.stringify(second.errors.issues)}`);
  const h = commitImport(commitImport([], second.tree!), second.tree!);
  ok(h.length === 2 && h.every((t) => !t.locked) && h[1]!.version === 2, "each import is a new unlocked version");
  const rf = roomFromTree(second.tree!);
  ok(rf.happening === OWNER.room.scenario && rf.approaches.map((a) => a.text).join() === OWNER.approaches.map((a) => a.text).join() && !("role" in rf), "the import fills the room editor's fields, not its role");
  ok(JSON.parse(exportRaid(second.tree!)).format === "mordecai.raid/1", "draft exports in the Raid format");
}

/* ---------- Fix brief with unparsable text or names ---------- */
{
  const bad = importRaid("not json at all, Ana Lima");
  const fix = fillFixBrief(bad.errors, "not json at all, Ana Lima", ["Ana Lima"]);
  ok(fix.includes("not json at all, [person]") && bad.errors.issues[0]!.rule === "parse", "unparsable text is passed back as text, names removed");
}

console.log(`copilot-briefs: ${checks - fails}/${checks}`);
if (fails) process.exit(1);
