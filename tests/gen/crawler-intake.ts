// Add/Edit crawler rules at the crawler-intake interface: the pick from Entra ID (only a pick names the Crawler), which Crawler
// a pick updates, what the Name box says, imports (complete, partial, image, sensitivity label) and their match in Entra ID, typed and
// pasted lists, hand-placed ranks, consent, the setup screen's sentence, and what a save writes to the roster (memory Drive).
import fs from "node:fs";
import path from "node:path";
import * as I from "@/lib/crawler-intake";
import { ingest, ingestText, type IngestResult } from "@/lib/ingest";
import type { DirectoryPerson } from "@/lib/directory";
import { SEARCH_MIN_LETTERS } from "@/lib/directory";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { ROSTER_PATH, THEME_DOMAIN } from "@/lib/roster";
import { upsertProfile } from "@/lib/roster-write";
import { LENGTHS, THEMES, done, ok, scan, shuffle } from "./lib/shapes";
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
const draft = (p: Partial<I.IntakeDraft>): I.IntakeDraft => ({ ...I.emptyDraft(), ...p });
/** A person in Entra ID, as a search returns them. */
const who = (displayName: string, id = `u-${displayName.toLowerCase().replace(/\W+/g, "")}`, o: Partial<DirectoryPerson> = {}): DirectoryPerson => ({
  id,
  displayName,
  givenName: displayName.split(" ")[0]!,
  mail: `${displayName.toLowerCase().replace(/\W+/g, ".")}@contoso.com`,
  jobTitle: "Analyst",
  department: "",
  office: "",
  ...o,
});
const linked = (name: string, id: string) => ({ name, identity: { kind: "entra" as const, id, mail: `${id}@contoso.com` } });
const names = (v: { themes: { theme: string }[] }) => v.themes.map((t) => t.theme).join(",");

/* ---------- Typed and pasted lists ---------- */
{
  const typo = draft({ pick: who("Robin Typo"), text: "Achiever, Strategy, Focuss, Woo, banana, woo", consent: true });
  const v = I.intakeView(typo, CTX);
  ok(names(v) === "Achiever,Woo", `typed: only real themes count (${names(v)})`);
  ok(v.typed.unknown.map((u) => `${u.token}>${u.suggestion ?? ""}`).join("|") === "Strategy>Strategic|Focuss>Focus|banana>", `typed: unknown words with suggestions (${JSON.stringify(v.typed.unknown)})`);
  ok(v.typed.duplicates.map((d) => d.toLowerCase()).includes("woo"), "typed: duplicate flagged");
  ok(v.canSave && v.showTyping, "typed list with consent can save");
  const fixed = I.intakeView({ ...typo, text: "Achiever, Strategic, Focus, Woo, banana, woo" }, CTX);
  ok(names(fixed) === "Achiever,Strategic,Focus,Woo", `fixed words count, in typed order (${names(fixed)})`);
  ok(fixed.themes.map((t) => t.rank).join() === "1,2,3,4", "ranks follow the typed order");

  const gap = draft({ pick: who("Robin Typo"), text: "1. Achiever\n3. Woo\n4. Focus\n5. Learner", consent: true });
  const g = I.intakeView(gap, CTX);
  ok(!g.canSave, "pasted list with a missing rank can't save");
  ok(!I.crawlerSave(gap, CTX, TODAY), "no save plan for a partial pasted list");
  ok(/^\d+ of \d+ ranks read\.$/.test(g.pastedPartial), `partial paste says how many ranks were read (${g.pastedPartial})`);
  const placed = I.placeTheRest(gap);
  ok(placed.slots !== null && placed.slots[0] === "Achiever" && placed.slots[1] === "", `place the rest keeps found ranks, leaves the gap (${placed.slots?.slice(0, 5)})`);
  const pv = I.intakeView(placed, CTX);
  ok(!pv.canSave && !pv.showTyping && pv.empty === "Place a different theme at every rank to save.", "slots open: typing hidden, can't save until placed");
  ok(I.intakeView(draft({ ...gap, text: "1. Achiever\n2. Woo\n3. Focus" }), CTX).canSave, "same list without the gap can save");
  ok(I.intakeView(draft({ pick: who("Robin Typo") }), CTX).empty === "No CliftonStrengths themes found yet.", "empty preview line");

  // Any length the manager can type, any order.
  for (const len of LENGTHS)
    for (let k = 0; k < 5; k++) {
      const order = shuffle(THEMES).slice(0, len);
      const v2 = I.intakeView(draft({ pick: who("Ng Ola"), text: order.join(", "), consent: true }), CTX);
      ok(names(v2) === order.join(",") && v2.canSave, `typed ${len}: saved as typed`);
      ok(v2.themes.every((t) => t.domain === THEME_DOMAIN[t.theme]), `typed ${len}: domains`);
    }
}

/* ---------- Ranks placed by hand ---------- */
{
  const hand = I.enterByHand(draft({ pick: who("Lee Manual"), consent: true }));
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

/* ---------- The pick: only a person picked from Entra ID names the Crawler ---------- */
{
  const avery = who("Avery Brooks", "u-avery");
  const typedOnly = draft({ search: "Avery Brooks", text: TOP5.join(", "), consent: true });
  ok(!I.intakeView(typedOnly, CTX).canSave && !I.crawlerSave(typedOnly, CTX, TODAY), "typed text alone never turns Save on, even a name that exactly matches someone");
  const picked = I.pickPerson(typedOnly, avery);
  ok(I.intakeView(picked, CTX).canSave && picked.search === "Avery Brooks", "picking someone turns Save on, and the box shows who was picked");
  ok(I.typeSearch(picked, "Avery Brooks").pick === avery, "the same text again keeps the pick");
  ok(I.typeSearch(picked, "Avery Brook").pick === null && !I.intakeView(I.typeSearch(picked, "Avery Brook"), CTX).canSave, "changing the text after a pick clears the pick and Save");
  const changed = I.changePick(picked);
  ok(changed.pick === null && changed.search === "Avery Brooks", "Change clears the pick and keeps the text to search again");
  ok(I.emptyDraft({ pick: avery }).pick === avery && I.emptyDraft({ pick: avery }).search === "Avery Brooks", "a caller that knows the person opens the dialog with them picked");
  ok(I.emptyDraft({ search: "Kai Nowhere" }).pick === null && I.emptyDraft({ search: "Kai Nowhere" }).search === "Kai Nowhere", "an unlinked Crawler's import opens with their name as the search text");
  ok(I.emptyDraft().pick === null && I.emptyDraft().search === "", "Add someone else starts with an empty search");
}

/* ---------- Consent and the save label ---------- */
{
  const d = draft({ pick: who("Avery Brooks", "u-avery"), text: TOP5.join(", ") });
  ok(!I.intakeView(d, CTX).canSave && !I.crawlerSave(d, CTX, TODAY), "consent required");
  ok(I.intakeView(d, CTX).consentLabel === "Avery agreed to share these results with the party", "consent names the picked person's first name");
  ok(I.intakeView(draft({}), CTX).consentLabel === "This person agreed to share these results with the party", "consent before a pick");
  ok(!I.intakeView({ ...d, consent: true }, { ...CTX, busy: true }).canSave, "can't save while saving or reading");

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

/* ---------- Which Crawler a pick updates ---------- */
{
  const avery = who("Avery Brooks", "u-avery");
  const base = draft({ pick: avery, text: TOP5.join(", "), consent: true });
  // A new Crawler is saved under the picked display name, with who they are in Entra ID.
  const fresh = I.crawlerSave(base, { people: party("Priya Shah"), busy: false }, TODAY)!;
  ok(fresh.profile.name === "Avery Brooks" && JSON.stringify(fresh.profile.identity) === JSON.stringify({ source: "entra-id", id: "u-avery", mail: "avery.brooks@contoso.com" }), `a new Crawler: the display name and the identity (${JSON.stringify(fresh.profile)})`);

  // By stored Entra ID: the roster spelling is kept, whatever the directory now calls them.
  const renamed = { people: [linked("Avery B.", "u-avery"), linked("Avery Brooks", "u-other")], busy: false, guild: TAG };
  const byId = I.intakeView(base, renamed);
  ok(byId.existing === "Avery B." && byId.saveLabel === "Update crawler" && byId.refusal === "", `the Crawler holding the picked Entra ID is updated (${byId.existing})`);
  ok(byId.existingLine === "This replaces Avery B.'s current profile.", `the dialog says whose profile it replaces (${byId.existingLine})`);
  const upd = I.crawlerSave(base, renamed, TODAY)!;
  ok(upd.profile.name === "Avery B." && upd.joinGuild === null && upd.saved.title === "Crawler updated" && upd.href === "/people/Avery%20B.", "update keeps the roster spelling, joins no guild and opens their page");

  // An unlinked Crawler with the picked name (saved before names came from Entra ID): updated, and linked by the save.
  const legacy = I.crawlerSave(base, { people: party("  avery BROOKS "), busy: false }, TODAY)!;
  ok(legacy.profile.name === "  avery BROOKS " && legacy.profile.identity?.id === "u-avery", "an unlinked Crawler with that name is updated and gets the identity");

  // Same name, a different person in Entra ID: refused, with a reason.
  const clash = I.intakeView(base, { people: [linked("Avery Brooks", "u-other")], busy: false });
  ok(!clash.canSave && clash.existing === "" && !I.crawlerSave(base, { people: [linked("Avery Brooks", "u-other")], busy: false }, TODAY), "a same-name Crawler who is a different person refuses the save");
  ok(clash.refusal === "Avery Brooks in your party is a different person in Entra ID. Two crawlers with the same name can't be told apart, so this person can't be added.", `the reason (${clash.refusal})`);
  const elsewhere = I.intakeView(base, { people: [{ name: "Avery Brooks", identity: { kind: "elsewhere" as const, source: "hr-system" } }], busy: false });
  ok(!elsewhere.canSave && elsewhere.refusal !== "", "a same-name Crawler linked elsewhere refuses too");
  ok(I.intakeView(base, { people: [], busy: false }).canSave, "an empty Party: a pick saves");
  ok(I.intakeView(base, { people: [linked("Avery Brooks", "u-avery")], busy: false }).existing === "Avery Brooks", "a Party of one: their own pick updates them");
}

/* ---------- The picker: what the Name box says ---------- */
{
  const results = (data: DirectoryPerson[] | undefined, o: { pending?: boolean; error?: unknown } = {}) => ({ data, isPending: !!o.pending, error: o.error ?? null });
  const view = (search: string, r = results(undefined), pick: DirectoryPerson | null = null) => I.pickerView({ search, pick, results: r });
  const short = "a".repeat(SEARCH_MIN_LETTERS - 1);
  ok(view("").kind === "type-more" && view(short).kind === "type-more", "fewer letters than the minimum: type more");
  ok(view(short).sentence === "Type 3 or more letters of their name or sign-in address to search Entra ID.", `type more (${view(short).sentence})`);
  ok(view("Ave", results(undefined, { pending: true })).kind === "searching" && view("Ave", results(undefined, { pending: true })).sentence === "Searching Entra ID…", "searching");
  const two = view("Ave", results([who("Avery Brooks"), who("Avery Chen", "u-ac", { jobTitle: "" })]));
  ok(two.kind === "results" && two.sentence === "2 people in Entra ID match. Pick the person you mean.", `results (${two.sentence})`);
  ok(
    two.kind === "results" && JSON.stringify(two.people[0]) === JSON.stringify({ id: "u-averybrooks", name: "Avery Brooks", detail: "Analyst · avery.brooks@contoso.com" }) && two.people[1]!.detail === "avery.chen@contoso.com",
    `each result shows name, job title and sign-in address (${JSON.stringify(two)})`,
  );
  ok(view("Ave", results([who("Avery Brooks")])).sentence === "1 person in Entra ID matches. Pick the person you mean.", "one result");
  ok(view("Zzz", results([])).sentence === 'No one in Entra ID matches "Zzz". Search by first name, last name or sign-in address.', `no one found (${view("Zzz", results([])).sentence})`);
  ok(view("Ave", results(undefined, { error: new Error("down") })).kind === "unreachable", "unreachable");
  ok(view("Ave", results(undefined, { error: new Error("down") })).sentence === "Couldn't reach Entra ID, so no one can be added yet. Try again in a moment.", "unreachable sentence");
  ok(
    view("Ave", results(undefined, { error: { status: 442 } })).sentence ===
      "Office 365 Users is blocked by your organization's data policy for this environment. Ask an administrator to allow the Office 365 Users connector, then reload the app. Until then, no one can be added.",
    `a data-policy block names it and who can lift it (${view("Ave", results(undefined, { error: { status: 442 } })).sentence})`,
  );
  const avery = who("Avery Brooks");
  const picked = view("Avery Brooks", results([avery]), avery);
  ok(picked.kind === "picked" && picked.sentence === "" && picked.person.name === "Avery Brooks" && picked.person.detail === "Analyst · avery.brooks@contoso.com", "picked: the person with their address, no sentence");
  ok(!I.intakeView(draft({ search: "Ave", text: TOP5.join(", "), consent: true }), CTX).canSave, "while Entra ID can't be reached nothing is picked, so Save stays off");
}

/* ---------- Imports through the ingest pipeline ---------- */
{
  const park = await pdf("Park-Jordan-SF_TOP_5.pdf");
  const blank = I.afterImport(I.startImport(draft({ text: "Woo" })), park);
  ok(blank.pick === null, "the report's name alone never picks anyone");
  ok(blank.text === "" && blank.slots === null && blank.issue === null, "a read report replaces the typed text");
  const bv = I.intakeView({ ...blank, pick: who("Jordan Park"), consent: true }, CTX);
  ok(names(bv) === TOP5.join(",") && bv.canSave && !bv.showTyping, "Top 5 read in order, can save with a pick");
  ok(/^5 themes · \d+ pages?/.test(bv.reportSummary), `report summary (${bv.reportSummary})`);
  ok(bv.typed.unknown.length === 0 && bv.typed.duplicates.length === 0, "no typed checks while a report is attached");
  ok(I.intakeView(I.removeReport(blank), CTX).showTyping, "removing the report brings typing back");

  const sam = I.afterImport(draft({ pick: who("Sam Okafor") }), await pdf("Okafor-Sam-ALL_34.pdf"));
  ok(names(I.intakeView(sam, CTX)) === ALL34.join(","), "All 34 in report order");
  const ok34 = I.crawlerSave({ ...sam, consent: true }, CTX, TODAY)!;
  ok(ok34.insights !== null && (ok34.insights.name === "Sam Okafor" && ok34.insights.source === "Okafor-Sam-ALL_34.pdf" && ok34.insights.importedOn === TODAY), "insights carry the saved name and file");

  // Partial All 34: found ranks pre-placed, the rest by hand.
  const reyes = await pdf("Reyes-Ana-ALL_34.pdf");
  ok(reyes.status === "partial", `Reyes fixture is partial (${reyes.status})`);
  const part = I.afterImport(draft({ pick: who("Ana Reyes") }), reyes);
  ok(part.slots?.length === 34 && part.slots.filter(Boolean).length === 32 && part.slots[11] === "" && part.slots[19] === "", "partial: 32 of 34 placed, ranks 12 and 20 open");
  const pv = I.intakeView({ ...part, consent: true }, CTX);
  ok(!pv.canSave && pv.issue?.tone === "partial" && !pv.issue.alternatives && !pv.issue.askGestalt, "partial: can't save, warns without the failure options");
  ok(pv.reportSummary.startsWith("32 of 34 ranks read · "), `partial summary (${pv.reportSummary})`);
  const filled = { ...part, consent: true, slots: part.slots!.map((s, i) => s || ALL34[i]!) };
  ok(names(I.intakeView(filled, CTX)) === ALL34.join(","), "partial fixed: all 34 in order");

  // Failures: an image points to Gestalt; a sensitivity label offers paste and by hand.
  const png = await ingest({ kind: "pdf", fileName: "report-picture.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) });
  const kim = who("Kim Lee");
  const img = I.afterImport(draft({ pick: kim, text: "Achiever", report: park }), png);
  const iv = I.intakeView(img, CTX).issue!;
  ok(img.report === null && img.slots === null && img.text === "Achiever" && img.pick === kim, "failed import drops the report, keeps what was typed and picked");
  ok(iv.tone === "failed" && iv.askGestalt && iv.alternatives, "image: Ask Gestalt plus paste or by hand");
  ok(iv.messages.length > 0 && iv.messages.every((m) => !/team/i.test(m.text)), "image: message never says team");
  ok(/"errorClass": "image"/.test(I.importDetails(png)) && !/PNG|Kim/.test(I.importDetails(png)), "image: details name the class, nothing else");
  ok(I.imageAsk() === "Add this crawler's strengths from the image I'm attaching", "image: what Gestalt is asked");
  ok(I.importSearch(png) === null, "a failed import searches nothing");

  const prot = await pdf("protected-label.pdf");
  const pr = I.intakeView(I.afterImport(draft({}), prot), CTX).issue!;
  ok(prot.diagnostics.errorClass === "protected", `protected fixture (${prot.diagnostics.errorClass})`);
  ok(pr.tone === "failed" && !pr.askGestalt && pr.alternatives, "protected: paste or by hand, not Gestalt");
  ok(pr.messages.some((m) => /sensitivity label/.test(m.text)) && !pr.messages.some((m) => /remov|downgrad|your label/i.test(m.text)), "protected: names the label, never suggests changing it");
  ok(!/Reyes|Achiever|This PDF file/.test(I.importDetails(prot)), "protected: details hold nothing from the report");
  ok(I.pasteInstead(I.afterImport(draft({}), prot)).issue === null, "paste instead clears the message");

  const budget = I.intakeView(I.afterImport(draft({}), await pdf("budget.pdf")), CTX).issue!;
  ok(budget.tone === "failed" && budget.messages.some((m) => /No CliftonStrengths themes found in this PDF/.test(m.text)), "non-report PDF: clear message");

  // The import's name is searched in Entra ID by its first word; the read report itself never fails because of the directory.
  ok(JSON.stringify(I.importSearch(park)) === JSON.stringify({ name: "Jordan Park", term: "Jordan" }), `the report's name, searched by its first word (${JSON.stringify(I.importSearch(park))})`);
}

/* ---------- Matching an import to one person in Entra ID ---------- */
{
  const base = ingestText(TOP5.join("\n"));
  const footerOnly: IngestResult = { ...base, name: "", footerName: "JOR DAN PARK" };
  ok(JSON.stringify(I.importSearch(footerOnly)) === JSON.stringify({ name: "JOR DAN PARK", term: "JOR" }), "a footer-only name is searched too");
  ok(I.importSearch({ ...footerOnly, footerName: "" }) === null, "no name in the report: nothing to search");
  ok(I.importSearch({ ...footerOnly, footerName: "J PARK" }) === null, "a first word of one letter is never searched");
  const jordan = who("Jordan Park", "u-jordan");
  const jordana = who("Jordana Park", "u-jordana");

  const one = I.importMatch("JOR DAN PARK", [jordana, jordan]);
  ok(one.kind === "one" && one.person === jordan, "a footer in capitals or split mid-word matches its Entra ID spelling, exactly one person");
  ok(I.importMatch("JORDAN PARK", [who("Jordan Parks")]).kind === "none", "no exact compact match: no one");
  const several = I.importMatch("Jordan Park", [jordan, who("Jordan Park", "u-jordan2")]);
  ok(several.kind === "several" && several.count === 2, "two people with that spelling: several");

  const matched = I.afterImportMatch(draft({}), "JOR DAN PARK", one);
  ok(matched.pick === jordan && matched.search === "Jordan Park" && matched.importNote === "", "one match: that person is picked");
  const kept = I.afterImportMatch(draft({ pick: jordana }), "JOR DAN PARK", one);
  ok(kept.pick === jordana && kept.importNote === "", "an earlier pick is never replaced");
  const none = I.afterImportMatch(draft({}), "Jordan Parker", { kind: "none" });
  ok(none.pick === null && none.search === "Jordan Parker", "no match: nobody picked; the report's name goes in the search box");
  ok(none.importNote === 'No one in Entra ID has the report\'s name, "Jordan Parker". Pick who this report belongs to.', `no match says so (${none.importNote})`);
  ok(!I.intakeView({ ...none, text: "", report: base, consent: true }, CTX).canSave, "and Save stays off until the Manager picks");
  const sev = I.afterImportMatch(draft({}), "Jordan Park", several);
  ok(sev.pick === null && sev.importNote === '2 people in Entra ID have the report\'s name, "Jordan Park". Pick the one this report belongs to.', `several says how many (${sev.importNote})`);
  const down = I.afterImportMatch(draft({}), "Jordan Park", { kind: "unreachable" });
  ok(down.pick === null && down.importNote === 'Couldn\'t reach Entra ID to match the report\'s name, "Jordan Park". Pick them once Entra ID can be reached.', `unreachable says so (${down.importNote})`);
  ok(I.pickPerson(sev, jordan).importNote === "", "picking someone clears the import's note");
  ok(I.afterImportMatch(draft({ pick: jordana }), "Jordan Parker", { kind: "none" }).importNote === "", "with someone already picked, a failed match says nothing");
}

/* ---------- The setup screen's sentence ---------- */
{
  ok(I.setupSentence({ error: new Error("down"), found: 0 }) === "Couldn't reach Entra ID to find your direct reports or crawlers. Try again later.", "Entra ID unreachable");
  ok(/data policy/.test(I.setupSentence({ error: { status: 442 }, found: 0 })), "a data-policy block is named");
  ok(I.setupSentence({ error: null, found: 0 }) === 'Entra ID found no direct reports or crawlers for you. Use "Add someone else" to search Entra ID by name or sign-in address.', "Entra ID found no one: says so and how to search");
  ok(I.setupSentence({ error: null, found: 3 }) === "", "a Party was found: no sentence");
  ok(!/by name below/.test(I.setupSentence({ error: null, found: 0 })), "never tells the Manager to add people by name");
}

/* ---------- The save writes the roster (memory Drive) ---------- */
{
  const drive = createMemoryDrive({ [ROSTER_PATH]: { people: [{ name: "Avery Brooks", themes: [], gestaltField: "kept" }], pairingHistory: [{ names: ["Avery Brooks", "X"] }] } });
  setDriveAdapter(drive);
  const avery = who("Avery Brooks", "u-avery");
  const save = I.crawlerSave(draft({ pick: avery, text: TOP5.join(", "), consent: true }), { people: party("Avery Brooks"), busy: false }, TODAY)!;
  await upsertProfile(save.profile.name, save.profile.themes, save.profile.dominant, save.profile.consentDate, save.profile.identity);
  const r = JSON.parse(drive.files.get(ROSTER_PATH)!);
  ok(r.people.length === 1 && r.people[0].name === "Avery Brooks", "update replaces the one entry");
  ok(r.people[0].themes.map((t: { theme: string }) => t.theme).join(",") === TOP5.join(",") && r.people[0].sharedWithConsent === TODAY, "themes and consent date written");
  ok(r.people[0].dominantDomain === "Executing", `dominant domain written (${r.people[0].dominantDomain})`);
  ok(JSON.stringify(r.people[0].identity) === JSON.stringify({ source: "entra-id", id: "u-avery", mail: "avery.brooks@contoso.com" }) && r.people[0].gestaltField === "kept", "the identity is added on update, Gestalt's fields kept");
  ok(r.pairingHistory.length === 1, "pairing history untouched");

  const priya = who("Priya Shah", "u-priya");
  const add = I.crawlerSave(draft({ pick: priya, text: TOP5.join(", "), consent: true }), { people: party("Avery Brooks"), busy: false }, TODAY)!;
  await upsertProfile(add.profile.name, add.profile.themes, add.profile.dominant, add.profile.consentDate, add.profile.identity);
  const n = JSON.parse(drive.files.get(ROSTER_PATH)!).people[1];
  ok(n.name === "Priya Shah" && JSON.stringify(n.identity) === JSON.stringify({ source: "entra-id", id: "u-priya", mail: "priya.shah@contoso.com" }), "a new Crawler is written with their identity");
}

/* ---------- Save errors ---------- */
ok(I.saveError(new Error("boom")) === "Couldn't save to OneDrive for Business. Try again.", "generic save error");
ok(/blocked by your organization's data policy/.test(I.saveError({ status: 442 })), "policy block named");

/* ---------- Everything the intake says, scanned for leaked words ---------- */
const everything = () => {
  const avery = who("Avery Brooks", "u-avery");
  const base = draft({ pick: avery, text: TOP5.join(", "), consent: true });
  const results = (data: DirectoryPerson[] | undefined, error: unknown = null) => ({ data, isPending: false, error });
  return {
    view: I.intakeView(base, { people: [linked("Avery Brooks", "u-other")], busy: false }),
    update: I.intakeView(base, { people: [linked("Avery B.", "u-avery")], busy: false }),
    pickers: [I.pickerView({ search: "", pick: null, results: results(undefined) }), I.pickerView({ search: "Zzz", pick: null, results: results([]) }), I.pickerView({ search: "Ave", pick: null, results: results([avery]) }), I.pickerView({ search: "Ave", pick: null, results: results(undefined, new Error("x")) })].map((p) => p.sentence),
    imports: [I.afterImportMatch(draft({}), "Jordan Park", { kind: "none" }), I.afterImportMatch(draft({}), "Jordan Park", { kind: "several", count: 2 }), I.afterImportMatch(draft({}), "Jordan Park", { kind: "unreachable" })].map((d) => d.importNote),
    setup: [I.setupSentence({ error: new Error("x"), found: 0 }), I.setupSentence({ error: null, found: 0 })],
    save: I.crawlerSave(base, { people: [], busy: false, guild: { ...TAG, name: "Night shift" } }, TODAY),
  };
};
scan(everything(), "intake (Dungeon)");

// On Plain, what the intake says uses Plain's words.
runOnSkin(PLAIN);
{
  const d = draft({ pick: who("Avery Brooks"), text: TOP5.join(", ") });
  ok(I.intakeView(d, CTX).consentLabel === "Avery agreed to share these results with the org", "Plain: consent");
  ok(I.intakeView({ ...d, consent: true }, CTX).saveLabel === "Add to org", "Plain: Add to org");
  ok(I.intakeView({ ...d, consent: true }, { ...CTX, guild: TAG }).saveLabel === "Add to group", "Plain: Add to group");
  ok(I.imageAsk() === "Add this person's strengths from the image I'm attaching", "Plain: what Gestalt is asked");
  ok(ISSUE_MESSAGES.image.includes("ask it to add this person's strengths"), "Plain: the image message");
  const clash = I.intakeView({ ...d, consent: true }, { people: [linked("Avery Brooks", "u-other")], busy: false });
  ok(clash.refusal === "Avery Brooks in your org is a different person in Entra ID. Two people with the same name can't be told apart, so this person can't be added.", `Plain: the refusal (${clash.refusal})`);
  ok(I.setupSentence({ error: new Error("down"), found: 0 }) === "Couldn't reach Entra ID to find your direct reports or people. Try again later.", "Plain: unreachable setup sentence");
  ok(I.setupSentence({ error: null, found: 0 }) === 'Entra ID found no direct reports or people for you. Use "Add someone else" to search Entra ID by name or sign-in address.', "Plain: empty setup sentence");
  scan(everything(), "intake (Plain)");
}
runOnSkin(skinById("dungeon"));
ok(ISSUE_MESSAGES.image.includes("ask it to add this crawler's strengths"), "back on Dungeon: the image message");

done("crawler-intake");
