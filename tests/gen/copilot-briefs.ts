// Copilot round trip at the Raid tree seam: filled briefs, paste import, fix loop. And the company file's
// round trip: the draft brief, and Copilot's draft read back with the reader every Manager's app runs.
import fs from "node:fs";
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import TEST_COMPANY_FILE from "../fixtures/company/test-company.company.json";
import { fillDraftBrief, fillFixBrief, fillCompanyFileBrief, readCompanyDraft, BRIEF_FILES } from "@/lib/copilot-briefs";
import { importRaid, exportRaid, commitImport, roomFromTree } from "@/lib/raid-tree";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const root = process.cwd().replace(/tests[\\/]gen[\\/]?$/, ""); // either separator: Windows runs the gate too
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/* ---------- Brief text matches the contract files ---------- */
{
  for (const [file, text] of Object.entries(BRIEF_FILES)) {
    const p = `${root}docs/specs/${file}`;
    ok(fs.existsSync(p) && fs.readFileSync(p, "utf8") === text, `embedded copy of ${file} matches the docs file`);
    // A contract file is frozen at its version (ADR 0007): a change is a new file, its title naming the version its name does.
    const version = file.match(/[-.](x\d+\.\d+)\./)?.[1];
    ok(!!version && text.match(/\bx\d+\.\d+\b/)?.[0] === version, `${file} names its own version, ${version}, in its title (got ${text.match(/\bx\d+\.\d+\b/)?.[0]})`);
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

/* ---------- Names: first names alone, whole words only (#58) ---------- */
{
  const roster = ["Avery Brooks", "Noor Haddad"];
  const nb = (notes: string, names = roster) => fillDraftBrief({ category: "customer-escalation", pressures: [], notes }, names).split("My notes on the situation:")[1]!.split("\n")[0]!;
  ok(nb("Avery asked twice.").includes("[person] asked twice.") && !nb("Avery asked twice.").includes("Avery"), "a first name alone is scrubbed when the roster has the full name");
  ok(nb("NOOR and Avery's idea").includes("[person] and [person]'s idea"), "a first name in capitals and a possessive are scrubbed");
  ok(nb("Averyville is far").includes("Averyville") && nb("Noorish").includes("Noorish"), "a first name inside a longer word stays");
  ok(nb("A third-party tool, said Avery.").includes("A third-party tool, said [person]."), "a hyphenated word that names no one stays");
  ok(nb("An Avery-led review").includes("An [person]-led review"), "a name joined by a hyphen is scrubbed (privacy first)");
  ok(nb("will Wait", ["Will Tran"]).includes("will Wait"), "a lower-case ordinary word is not a first name");
  ok(!nb("avery brooks left").includes("avery"), "a full name is scrubbed in any case");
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

/* ---------- Company file: the draft brief carries the company's own documents ---------- */
{
  const docs = "Our leadership principles\n\n1. Set direction: say where we're going and why.\n2. Grow people: coach every week.";
  const b = fillCompanyFileBrief(docs);
  ok(b.includes("## Our leadership documents\n" + docs + "\n"), "the documents go in as pasted, line breaks kept");
  ok(b.includes("Use only what the documents say."), "asks Copilot to use only the documents");
  ok(b.includes("Leave out any optional part the documents don't describe."), "optional parts the documents don't describe are left out");
  ok(b.includes("ask me up to 3 short questions"), "asks up to three questions first");
  // The 34 Themes, spelled as Gallup spells them (a few, written out here).
  for (const t of ["Achiever", "Self-Assurance", "Woo", "Includer", "Strategic"]) ok(b.includes(t), `the Theme list names ${t}`);
  ok(b.includes('"$id": "<product>.company/1"'), "the company file schema is appended");
  ok(b.includes('"format": "<product>.company/1"'), "says which format to write");
  // The schema refers to the Skin schema for a company's own Skins, which the brief doesn't carry. Copilot leaves
  // `skins` out (the Company admin adds a company's own Skins afterwards), so it never drafts a Skin whose shape it
  // can't see; every other reference resolves inside the brief.
  const external = [...b.matchAll(/"\$ref": "([^"#][^"]*)"/g)].map((m) => m[1]);
  ok(external.join() === "skin-1.x1.0.schema.json", `the only reference the brief can't resolve is the Skin schema (got ${external.join()})`);
  ok(b.includes("Leave out `callsOn` and `skins`"), "and Copilot is told to leave out `skins`, the company's own Skins");
  ok(!/\{\{/.test(b) && !b.includes("<!--"), "every placeholder filled; Mordecai comment dropped");
  ok(!/\b(Party|Crawlers?|Guilds?|Raids?|Loot|Duels?|Battles?|Quests?)\b/.test(b), `the brief leaves the app, so it uses plain words (found ${b.match(/\b(Party|Crawlers?|Guilds?|Raids?|Loot|Duels?|Battles?|Quests?)\b/)?.[0]})`);
  // Pasted text is data: a placeholder or a replacement pattern inside it stays as typed.
  const odd = fillCompanyFileBrief("Values: {{schema:company-1}} and $& stay as typed.");
  ok(odd.includes("Values: {{schema:company-1}} and $& stay as typed."), "a placeholder in the documents is not filled");
  ok(fillCompanyFileBrief("  \n  ").includes("## Our leadership documents\n(none)\n"), "no documents says so");
}

/* ---------- Company file: Copilot's draft, pasted back, is checked by the loader's reader ---------- */
{
  const labels = (f: Json | null) => (f?.model?.principles ?? []).map((p: Json) => p.label).join(" | ");
  const TEST_COMPANY = "Set direction | Grow people | Get results | Speak plainly | Serve customers";
  ok(labels(TEST_COMPANY_FILE) === TEST_COMPANY, "the test company's Principles, as its file names them");
  // Copilot's reply as it comes: fenced, with a byte-order mark, a smart-quoted key and a trailing comma.
  const reply = "﻿```json\n" + JSON.stringify(TEST_COMPANY_FILE, null, 2).replace(/"format":/, "“format”:").replace(/\n(\s*)\]/, ",\n$1]") + "\n```";
  const clean = readCompanyDraft(reply);
  ok(labels(clean.draft) === TEST_COMPANY && clean.problems.length === 0, `a clean draft opens for review with no problems (got ${labels(clean.draft)}; ${clean.problems.join(" / ")})`);

  const wrong: Json = structuredClone(TEST_COMPANY_FILE);
  wrong.model.principles[0].proficiencies[0].themes = ["Charisma"];
  const invalid = readCompanyDraft("```\n" + JSON.stringify(wrong) + "\n```");
  ok(labels(invalid.draft) === TEST_COMPANY, "a draft with problems still opens for review, so it can be fixed");
  ok(
    invalid.problems.join(" / ") === `"Charisma" under the Proficiency "Paint the picture" isn't one of the 34 CliftonStrengths Themes.`,
    `its problems are the ones every Manager's app reads on load (got ${invalid.problems.join(" / ")})`,
  );

  const prose = readCompanyDraft("Here are your principles: set direction, grow people.");
  ok(prose.draft === null && prose.problems.join(" / ") === "This isn't readable JSON. Paste only the company file, from { to }.", `text that isn't JSON doesn't open (got ${prose.problems.join(" / ")})`);
  const list = readCompanyDraft("[1, 2]");
  ok(list.draft === null && list.problems.join(" / ") === "The company file isn't a JSON object.", `a JSON list doesn't open (got ${list.problems.join(" / ")})`);
  // Without a model there is nothing to review: the problems are listed instead.
  const noModel = readCompanyDraft(JSON.stringify({ format: "<product>.company/1", allowedSkins: ["dungeon"], defaultSkin: "dungeon" }));
  ok(noModel.draft === null && noModel.problems.join(" / ") === 'The company file is missing "model".', `a draft with no model doesn't open (got ${noModel.problems.join(" / ")})`);
}

console.log(`copilot-briefs: ${checks - fails}/${checks}`);
if (fails) process.exit(1);
