// Add/Edit crawler rules at the crawler-intake interface: imports (complete, partial,
// image, sensitivity label), typed and pasted lists, hand-placed ranks, name from the
// report vs typed, consent, and what a save writes to the roster (memory Drive).
import fs from "node:fs";
import path from "node:path";
import * as I from "@/lib/crawler-intake";
import { ingest, ingestText, type IngestResult } from "@/lib/ingest";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { ROSTER_PATH, THEME_DOMAIN } from "@/lib/roster";
import { upsertProfile } from "@/lib/roster-write";
import { LENGTHS, THEMES, done, ok, shuffle } from "./lib/shapes";
import { runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { skinById } from "./lib/skin";
import { ISSUE_MESSAGES } from "@/lib/ingest";

// run.sh runs suites from tests/gen; the e2e fixtures are invented reports.
const FX = path.resolve(process.cwd(), "../e2e/fixtures");
const pdf = (file: string) => ingest({ kind: "pdf", fileName: file, mimeType: "application/pdf", bytes: new Uint8Array(fs.readFileSync(path.join(FX, file))) });
const ALL34: string[] = JSON.parse(fs.readFileSync(path.join(FX, "all34-order.json"), "utf8"));
const TOP5 = ["Achiever", "Relator", "Focus", "Learner", "Arranger"];
const TODAY = "2026-10-15";
const party = (...names: string[]) => names.map((name) => ({ name }));
const CTX: I.IntakeContext = { people: [], busy: false };
const TAG = { kind: "tag" as const, key: "tag:g1", name: "Platform guild" };
const ORG = { kind: "org" as const, key: "org:42", name: "Kim's guild" };
const draft = (p: Partial<I.IntakeDraft>): I.IntakeDraft => ({ ...I.emptyDraft(""), ...p });
const names = (v: { themes: { theme: string }[] }) => v.themes.map((t) => t.theme).join(",");

/* ---------- Typed and pasted lists ---------- */
{
  const typo = draft({ name: "Robin Typo", text: "Achiever, Strategy, Focuss, Woo, banana, woo", consent: true });
  const v = I.intakeView(typo, CTX);
  ok(names(v) === "Achiever,Woo", `typed: only real themes count (${names(v)})`);
  ok(v.typed.unknown.map((u) => `${u.token}>${u.suggestion ?? ""}`).join("|") === "Strategy>Strategic|Focuss>Focus|banana>", `typed: unknown words with suggestions (${JSON.stringify(v.typed.unknown)})`);
  ok(v.typed.duplicates.map((d) => d.toLowerCase()).includes("woo"), "typed: duplicate flagged");
  ok(v.canSave && v.showTyping, "typed list with consent can save");
  const fixed = I.intakeView({ ...typo, text: "Achiever, Strategic, Focus, Woo, banana, woo" }, CTX);
  ok(names(fixed) === "Achiever,Strategic,Focus,Woo", `fixed words count, in typed order (${names(fixed)})`);
  ok(fixed.themes.map((t) => t.rank).join() === "1,2,3,4", "ranks follow the typed order");

  const gap = draft({ name: "Robin Typo", text: "1. Achiever\n3. Woo\n4. Focus\n5. Learner", consent: true });
  const g = I.intakeView(gap, CTX);
  ok(!g.canSave, "pasted list with a missing rank can't save");
  ok(!I.crawlerSave(gap, CTX, TODAY), "no save plan for a partial pasted list");
  ok(/^\d+ of \d+ ranks read\.$/.test(g.pastedPartial), `partial paste says how many ranks were read (${g.pastedPartial})`);
  const placed = I.placeTheRest(gap);
  ok(placed.slots !== null && placed.slots[0] === "Achiever" && placed.slots[1] === "", `place the rest keeps found ranks, leaves the gap (${placed.slots?.slice(0, 5)})`);
  const pv = I.intakeView(placed, CTX);
  ok(!pv.canSave && !pv.showTyping && pv.empty === "Place a different theme at every rank to save.", "slots open: typing hidden, can't save until placed");
  ok(I.intakeView(draft({ ...gap, text: "1. Achiever\n2. Woo\n3. Focus" }), CTX).canSave, "same list without the gap can save");
  ok(I.intakeView(draft({ name: "Robin" }), CTX).empty === "No CliftonStrengths themes found yet.", "empty preview line");

  // Any length the manager can type, any order.
  for (const len of LENGTHS)
    for (let k = 0; k < 5; k++) {
      const order = shuffle(THEMES).slice(0, len);
      const v2 = I.intakeView(draft({ name: "Ng Ola", text: order.join(", "), consent: true }), CTX);
      ok(names(v2) === order.join(",") && v2.canSave, `typed ${len}: saved as typed`);
      ok(v2.themes.every((t) => t.domain === THEME_DOMAIN[t.theme]), `typed ${len}: domains`);
    }
}

/* ---------- Ranks placed by hand ---------- */
{
  const hand = I.enterByHand(draft({ name: "Lee Manual", consent: true }));
  ok(hand.slots?.length === 5 && hand.slots.every((s) => s === ""), "enter by hand opens five empty ranks");
  ok(!I.intakeView(hand, CTX).canSave, "empty slots can't save");
  const four = { ...hand, slots: ["Achiever", "Relator", "Focus", "Learner", ""] };
  ok(I.slotsComplete(four.slots) === null && !I.intakeView(four, CTX).canSave, "one rank missing: incomplete");
  const dup = { ...hand, slots: ["Achiever", "Relator", "Focus", "Learner", "Achiever"] };
  ok(I.slotsComplete(dup.slots) === null && !I.intakeView(dup, CTX).canSave, "a theme placed twice: incomplete");
  const full = { ...hand, slots: TOP5 };
  const fv = I.intakeView(full, CTX);
  ok(fv.canSave && names(fv) === TOP5.join(","), "every rank a different theme: saves in slot order");
  ok(I.cancelSlots(full).slots === null && I.intakeView(I.cancelSlots(full), CTX).showTyping, "cancel brings the typing box back");
  ok(I.slotsFrom([{ rank: 3, theme: "Woo", domain: "Influencing" }, { rank: 40, theme: "Focus", domain: "Executing" }], 5).join() === ",,Woo,,", "slotsFrom places by rank, drops ranks past the length");
}

/* ---------- Consent and name ---------- */
{
  const d = draft({ name: "Avery Brooks", text: TOP5.join(", ") });
  ok(!I.intakeView(d, CTX).canSave && !I.crawlerSave(d, CTX, TODAY), "consent required");
  ok(I.intakeView(d, CTX).consentLabel === "Avery agreed to share these results with the party", "consent names the first name");
  ok(I.intakeView(draft({}), CTX).consentLabel === "This person agreed to share these results with the party", "consent without a name");
  ok(!I.intakeView({ ...d, consent: true, name: " A " }, CTX).canSave, "a one-letter name can't save");
  ok(!I.intakeView({ ...d, consent: true }, { ...CTX, busy: true }).canSave, "can't save while saving or reading");

  const upd = { ...d, consent: true, name: "  avery BROOKS " };
  const uv = I.intakeView(upd, { people: party("Avery Brooks", "Priya Shah"), busy: false, guild: TAG });
  ok(uv.existing === "Avery Brooks" && uv.saveLabel === "Update crawler", "same name in any case updates the roster entry");
  const us = I.crawlerSave(upd, { people: party("Avery Brooks"), busy: false, guild: TAG, }, TODAY)!;
  ok(us.profile.name === "Avery Brooks" && us.joinGuild === null && us.saved.title === "Crawler updated", "update keeps the roster spelling and joins no guild");
  ok(us.href === "/people/Avery%20Brooks", `goes to the crawler page (${us.href})`);

  ok(I.intakeView({ ...d, consent: true }, CTX).saveLabel === "Add to party", "new crawler: Add to party");
  const g = I.crawlerSave({ ...d, consent: true }, { ...CTX, guild: TAG }, TODAY)!;
  ok(I.intakeView(d, { ...CTX, guild: TAG }).saveLabel === "Add to guild", "tag guild in view: Add to guild");
  ok(JSON.stringify(g.joinGuild) === JSON.stringify({ id: "g1", name: "Avery Brooks", member: true }), `joins the tag guild in view (${JSON.stringify(g.joinGuild)})`);
  ok(g.saved.title === "New crawler joined the guild" && g.saved.description === "Avery Brooks · also added to Platform guild", "guild toast");
  ok(g.joinGuildError === "Couldn't add Avery Brooks to Platform guild. Add them on the Guilds page.", "guild failure message");
  const o = I.crawlerSave({ ...d, consent: true }, { ...CTX, guild: ORG }, TODAY)!;
  ok(o.joinGuild === null && I.intakeView(d, { ...CTX, guild: ORG }).saveLabel === "Add to party", "an org guild is never joined by hand");
  ok(o.saved.title === "New crawler joined the party" && o.saved.description === "Avery Brooks", "party toast");
  ok(o.insights === null, "typed list: no report insights");
}

/* ---------- Imports through the ingest pipeline ---------- */
{
  // Complete Top 5: the name comes from the report when the field was blank.
  const park = await pdf("Park-Jordan-SF_TOP_5.pdf");
  const blank = I.afterImport(I.startImport(draft({ text: "Woo" })), park, "");
  ok(blank.name === "Jordan Park", `blank name filled from the report (${blank.name})`);
  ok(blank.text === "" && blank.slots === null && blank.issue === null, "a read report replaces the typed text");
  const bv = I.intakeView({ ...blank, consent: true }, CTX);
  ok(names(bv) === TOP5.join(",") && bv.canSave && !bv.showTyping, "Top 5 read in order, can save");
  ok(/^5 themes · \d+ pages?/.test(bv.reportSummary), `report summary (${bv.reportSummary})`);
  ok(bv.typed.unknown.length === 0 && bv.typed.duplicates.length === 0, "no typed checks while a report is attached");
  ok(I.intakeView(I.removeReport(blank), CTX).showTyping, "removing the report brings typing back");

  // A typed name is never overwritten, nor looked up.
  const typed = I.afterImport(draft({ name: "Samuel Okafor" }), await pdf("Okafor-Sam-ALL_34.pdf"), "Samuel Okafor");
  ok(typed.name === "Samuel Okafor", "typed name kept");
  ok(names(I.intakeView(typed, CTX)) === ALL34.join(","), "All 34 in report order");
  ok(I.directoryLookupFor(typed.report!, "Samuel Okafor") === "", "no directory lookup when a name was typed");
  const ok34 = I.crawlerSave({ ...typed, consent: true }, CTX, TODAY)!;
  ok(ok34.insights !== null && (ok34.insights.name === "Samuel Okafor" && ok34.insights.source === "Okafor-Sam-ALL_34.pdf" && ok34.insights.importedOn === TODAY), "insights carry the saved name and file");

  // Partial All 34: found ranks pre-placed, the rest by hand, name still from the report.
  const reyes = await pdf("Reyes-Ana-ALL_34.pdf");
  ok(reyes.status === "partial", `Reyes fixture is partial (${reyes.status})`);
  const part = I.afterImport(draft({}), reyes, "");
  ok(part.name === "Ana Reyes", `partial: name from the report (${part.name})`);
  ok(part.slots?.length === 34 && part.slots.filter(Boolean).length === 32 && part.slots[11] === "" && part.slots[19] === "", "partial: 32 of 34 placed, ranks 12 and 20 open");
  const pv = I.intakeView({ ...part, consent: true }, CTX);
  ok(!pv.canSave && pv.issue?.tone === "partial" && !pv.issue.alternatives && !pv.issue.askGestalt, "partial: can't save, warns without the failure options");
  ok(pv.reportSummary.startsWith("32 of 34 ranks read · "), `partial summary (${pv.reportSummary})`);
  const filled = { ...part, consent: true, slots: part.slots!.map((s, i) => s || ALL34[i]!) };
  ok(names(I.intakeView(filled, CTX)) === ALL34.join(","), "partial fixed: all 34 in order");

  // Failures: an image points to Gestalt; a sensitivity label offers paste and by hand.
  const png = await ingest({ kind: "pdf", fileName: "report-picture.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) });
  const img = I.afterImport(draft({ name: "Kim Lee", text: "Achiever", report: park }), png, "Kim Lee");
  const iv = I.intakeView(img, CTX).issue!;
  ok(img.report === null && img.slots === null && img.text === "Achiever" && img.name === "Kim Lee", "failed import drops the report, keeps what was typed");
  ok(iv.tone === "failed" && iv.askGestalt && iv.alternatives, "image: Ask Gestalt plus paste or by hand");
  ok(iv.messages.length > 0 && iv.messages.every((m) => !/team/i.test(m.text)), "image: message never says team");
  ok(/"errorClass": "image"/.test(I.importDetails(png)) && !/PNG|Kim/.test(I.importDetails(png)), "image: details name the class, nothing else");
  ok(I.imageAsk() === "Add this crawler's strengths from the image I'm attaching", "image: what Gestalt is asked");

  const prot = await pdf("protected-label.pdf");
  const pr = I.intakeView(I.afterImport(draft({}), prot, ""), CTX).issue!;
  ok(prot.diagnostics.errorClass === "protected", `protected fixture (${prot.diagnostics.errorClass})`);
  ok(pr.tone === "failed" && !pr.askGestalt && pr.alternatives, "protected: paste or by hand, not Gestalt");
  ok(pr.messages.some((m) => /sensitivity label/.test(m.text)) && !pr.messages.some((m) => /remov|downgrad|your label/i.test(m.text)), "protected: names the label, never suggests changing it");
  ok(!/Reyes|Achiever|This PDF file/.test(I.importDetails(prot)), "protected: details hold nothing from the report");
  ok(I.pasteInstead(I.afterImport(draft({}), prot, "")).issue === null, "paste instead clears the message");

  const budget = I.intakeView(I.afterImport(draft({}), await pdf("budget.pdf"), ""), CTX).issue!;
  ok(budget.tone === "failed" && budget.messages.some((m) => /No CliftonStrengths themes found in this PDF/.test(m.text)), "non-report PDF: clear message");
}

/* ---------- Footer names and the directory ---------- */
{
  const base = ingestText(TOP5.join("\n"));
  const footerOnly: IngestResult = { ...base, name: "", footerName: "JORDAN PARK" };
  ok(I.directoryLookupFor(footerOnly, "") === "JORDAN PARK", "footer-only name: look it up");
  ok(I.directoryLookupFor({ ...footerOnly, name: "Jordan Park" }, "") === "JORDAN PARK", "same name in the footer: look it up for spelling");
  ok(I.directoryLookupFor({ ...footerOnly, name: "Jordan Parker" }, "") === "", "report name differs from the footer: keep the report's");
  ok(I.directoryLookupFor({ ...footerOnly, footerName: "" }, "") === "", "no footer: nothing to look up");
  ok(I.footerSearchTerm("JORDAN PARK") === "JORDAN" && I.footerSearchTerm("J PARK") === "", "search with the first word, never one letter");
  ok(I.footerMatch("JOR DAN PARK", [{ displayName: "Jordana Park" }, { displayName: "Jordan Park" }]) === "Jordan Park", "a split footer still matches the directory spelling");
  ok(I.footerMatch("JORDAN PARK", [{ displayName: "Jordan Parks" }]) === "", "no exact match: no name");
  const withName = { ...footerOnly, name: "JORDAN PARK" };
  ok(I.nameFromDirectory("", withName, "Jordan Park") === "Jordan Park", "directory spelling fills a blank name");
  ok(I.nameFromDirectory("JORDAN PARK", withName, "Jordan Park") === "Jordan Park", "directory spelling replaces the report's");
  ok(I.nameFromDirectory("Jo", withName, "Jordan Park") === "Jo", "a name typed meanwhile is kept");
  ok(I.nameFromDirectory("", withName, "") === "", "nothing found: unchanged");
}

/* ---------- The save writes the roster (memory Drive) ---------- */
{
  const drive = createMemoryDrive({ [ROSTER_PATH]: { people: [{ name: "Avery Brooks", themes: [] }], pairingHistory: [{ names: ["Avery Brooks", "X"] }] } });
  setDriveAdapter(drive);
  const save = I.crawlerSave(draft({ name: "avery brooks", text: TOP5.join(", "), consent: true }), { people: party("Avery Brooks"), busy: false }, TODAY)!;
  await upsertProfile(save.profile.name, save.profile.themes, save.profile.dominant, save.profile.consentDate);
  const r = JSON.parse(drive.files.get(ROSTER_PATH)!);
  ok(r.people.length === 1 && r.people[0].name === "Avery Brooks", "update replaces the one entry");
  ok(r.people[0].themes.map((t: { theme: string }) => t.theme).join(",") === TOP5.join(",") && r.people[0].sharedWithConsent === TODAY, "themes and consent date written");
  ok(r.people[0].dominantDomain === "Executing", `dominant domain written (${r.people[0].dominantDomain})`);
  ok(r.pairingHistory.length === 1, "pairing history untouched");
}

/* ---------- Save errors ---------- */
ok(I.saveError(new Error("boom")) === "Couldn't save to OneDrive for Business. Try again.", "generic save error");
ok(/blocked by your organization's data policy/.test(I.saveError({ status: 442 })), "policy block named");

// On Plain, what the intake says uses Plain's words.
runOnSkin(PLAIN);
{
  const d = draft({ name: "Avery Brooks", text: TOP5.join(", ") });
  ok(I.intakeView(d, CTX).consentLabel === "Avery agreed to share these results with the org", "Plain: consent");
  ok(I.intakeView({ ...d, consent: true }, CTX).saveLabel === "Add to org", "Plain: Add to org");
  ok(I.intakeView({ ...d, consent: true }, { ...CTX, guild: TAG }).saveLabel === "Add to group", "Plain: Add to group");
  ok(I.imageAsk() === "Add this person's strengths from the image I'm attaching", "Plain: what Gestalt is asked");
  ok(ISSUE_MESSAGES.image.includes("ask it to add this person's strengths"), "Plain: the image message");
}
runOnSkin(skinById("dungeon"));
ok(ISSUE_MESSAGES.image.includes("ask it to add this crawler's strengths"), "back on Dungeon: the image message");

done("crawler-intake");
