// Party-file writes behind the data hooks, on the in-memory drive: what each write leaves in the files,
// the achievement it earns, the order a Crawler's removal runs in, and when the rulebook check starts.
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { partyWrites, createRulebookSync } from "@/lib/party-data";
import { useFun } from "@/lib/fun";
import { NOTES_PATH, fetchNotes } from "@/lib/manager-notes";
import { fetchInsights, saveInsights } from "@/lib/insights-store";
import { fetchGuilds, createGuild } from "@/lib/guilds";
import { fetchRoster, ROSTER_PATH } from "@/lib/roster";
import { fetchPlans, emptyPlan } from "@/lib/development";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const quiet = () => { const e = console.error; const logged: unknown[][] = []; console.error = (...a: unknown[]) => { logged.push(a); }; return { logged, restore: () => { console.error = e; } }; };
const earned = () => [...useFun.getState().seen];
const fresh = () => { useFun.setState({ enabled: true, seen: [], banners: [] }); const d = createMemoryDrive(); setDriveAdapter(d); return d; };
const themes = [{ rank: 1, theme: "Empathy", domain: "Relationship Building" as const }];
const note = (id: string) => ({ id, date: "2026-10-14", talked: "Kickoff", quest: "", followUps: [{ id: "f1", text: "Send deck", done: false }] });

/* ---------- Duel notes ---------- */
{
  fresh();
  await partyWrites.addNote({ name: "Zoë Nguyễn", note: note("n1") });
  ok(earned().includes("first-note"), "first Duel note earns its achievement");
  await partyWrites.followUp({ name: "Zoë Nguyễn", noteId: "n1", followUpId: "f1", done: true });
  ok((await fetchNotes())["zoë nguyễn"]?.notes[0]?.followUps[0]?.done === true, "a follow-up is ticked in the notes file");
  await partyWrites.deleteNote({ name: "Zoë Nguyễn", id: "n1" });
  ok((await fetchNotes())["zoë nguyễn"]?.notes.length === 0, "a deleted note leaves the file");

  await partyWrites.readiness({ name: "Ola", level: "capable", date: "2026-10-14" });
  await partyWrites.path({ name: "Ola", id: "guide", date: "2026-10-14" });
  const ola = (await fetchNotes())["ola"]!;
  ok(ola.readiness?.level === "capable" && ola.path?.id === "guide", "readiness and Path are saved");
  ok(ola.log.some((l) => l.kind === "readiness" && l.text === "Capable, but unsure"), `readiness logged by its label: ${JSON.stringify(ola.log)}`);
  ok(ola.log.some((l) => l.kind === "path" && l.text === "Guide (explore people management)"), `Path logged by its name: ${JSON.stringify(ola.log)}`);
  ok(earned().includes("first-path"), "setting a Path earns its achievement");
}
{
  fresh();
  await partyWrites.path({ name: "Ola", id: "", date: "2026-10-14" });
  await partyWrites.readiness({ name: "Ola", level: "", date: "2026-10-14" });
  ok(!earned().includes("first-path"), "clearing a Path earns nothing");
  ok((await fetchNotes())["ola"]?.log.filter((l) => l.text === "Cleared").length === 2, "clearing logs Cleared");
  await partyWrites.logQuest({ name: "Ola", date: "2026-10-14", text: "Quest started" });
  ok((await fetchNotes())["ola"]?.log.some((l) => l.kind === "quest" && l.text === "Quest started") === true, "a Quest change is logged");
  ok(earned().length === 0, "logging a Quest earns nothing");
  await partyWrites.recognize({ name: "Ola", recognition: { id: "r1", date: "2026-10-14", how: "Ran the demo", circle: "assist" } });
  ok((await fetchNotes())["ola"]?.recognitions[0]?.circle === "assist" && earned().includes("first-recognition"), "recognition saved with its circle and earns its achievement");
}
{
  // Dungeon extras off: the writes still land, no achievement is recorded.
  fresh();
  useFun.setState({ enabled: false });
  await partyWrites.addNote({ name: "Ola", note: note("n1") });
  ok(earned().length === 0 && (await fetchNotes())["ola"]?.notes.length === 1, "extras off: note saved, nothing earned");
}

/* ---------- Quests ---------- */
{
  fresh();
  await partyWrites.savePlan({ ...emptyPlan("Ama Mensah"), goal: "   " });
  ok(!earned().includes("first-quest") && (await fetchPlans()).length === 1, "a Quest with no goal is saved but earns nothing");
  await partyWrites.savePlan({ ...emptyPlan("Ama Mensah"), goal: "Lead the kickoff" });
  ok(earned().includes("first-quest"), "a Quest with a goal earns its achievement");
}

/* ---------- Roster and Alliances ---------- */
{
  const d = fresh();
  await partyWrites.upsertProfile({ name: "José García", themes, dominant: ["Relationship Building"], consentDate: "2026-10-01" });
  ok(earned().includes("first-crawler") && (await fetchRoster()).people.length === 1, "adding a Profile earns its achievement");
  await partyWrites.upsertProfile({ name: "Ola", themes, dominant: [], consentDate: "" });
  await partyWrites.pair({ a: "José García", b: "Ola", date: "2026-10-02" });
  ok(earned().includes("first-alliance"), "forming an Alliance earns its achievement");
  await partyWrites.alliance({ ref: { names: ["Ola", "José García"], date: "2026-10-02" }, patch: { status: "ended", endedOn: "2026-10-10" } });
  const h = JSON.parse(d.files.get(ROSTER_PATH)!).pairingHistory;
  ok(h.length === 1 && h[0].status === "ended" && h[0].endedOn === "2026-10-10", `Alliance ended in the roster: ${JSON.stringify(h)}`);
}

/* ---------- Removing a Crawler ---------- */
const seedParty = async () => {
  await partyWrites.upsertProfile({ name: "José García", themes, dominant: [], consentDate: "2026-10-01" });
  await partyWrites.upsertProfile({ name: "Ola", themes, dominant: [], consentDate: "2026-10-01" });
  await partyWrites.addNote({ name: "Ola", note: note("n1") });
  await partyWrites.addNote({ name: "José García", note: note("n2") });
  await saveInsights({ name: "Ola", source: "report.pdf", importedOn: "2026-10-01", themes: {} });
  await createGuild("Night Shift", ["Ola", "José García"], "2026-10-01");
};
{
  fresh();
  await seedParty();
  await partyWrites.removeCrawler("ola");
  ok((await fetchRoster()).people.map((p) => p.name).join() === "José García", "the Profile leaves the roster");
  ok(!(await fetchNotes())["ola"] && !!(await fetchNotes())["josé garcía"], "their notes go, everyone else's stay");
  ok(!(await fetchInsights())["ola"], "their report text goes");
  ok((await fetchGuilds()).guilds[0]?.members.join() === "José García", "they leave every Guild");
}
{
  // A later file failing doesn't stop the rest: each clean-up is logged and the next one still runs.
  const d = fresh();
  await seedParty();
  d.failures.set(NOTES_PATH, { status: 500, message: "boom" });
  const q = quiet();
  await partyWrites.removeCrawler("Ola");
  q.restore();
  d.failures.clear();
  ok((await fetchRoster()).people.length === 1 && (await fetchGuilds()).guilds[0]?.members.length === 1, "notes failing: roster and Guilds still cleaned");
  ok(!(await fetchInsights())["ola"], "notes failing: report text still removed");
  ok(q.logged.some((a) => a[0] === "remove notes failed"), `notes failure logged: ${JSON.stringify(q.logged.map((a) => a[0]))}`);
}
{
  // The roster write failing stops everything: no file is cleaned for a Crawler still on the roster.
  const d = fresh();
  await seedParty();
  d.failures.set(ROSTER_PATH, { status: 500, message: "boom" });
  let threw = false;
  try { await partyWrites.removeCrawler("Ola"); } catch { threw = true; }
  d.failures.clear();
  ok(threw, "roster failure surfaces");
  ok(!!(await fetchNotes())["ola"] && !!(await fetchInsights())["ola"] && (await fetchGuilds()).guilds[0]?.members.length === 2, "roster failure: nothing else touched");
}

/* ---------- Rulebook check: once per app load, only after setup ---------- */
{
  let runs = 0;
  const due = createRulebookSync(async () => { runs++; return "written"; });
  ok(!due({ settingsLoaded: false, introCompleted: false, rosterLoaded: false }), "nothing loaded: wait");
  ok(!due({ settingsLoaded: true, introCompleted: false, rosterLoaded: true }), "setup not finished: a first visit creates no files");
  ok(!due({ settingsLoaded: true, introCompleted: true, rosterLoaded: false }), "roster still loading: wait");
  ok(due({ settingsLoaded: true, introCompleted: true, rosterLoaded: true }) && runs === 1, "ready: one check");
  ok(!due({ settingsLoaded: true, introCompleted: true, rosterLoaded: true }) && runs === 1, "ready again: no second check");
}

/* ---------- Rulebook check: again when the Manager switches Skin, so Gestalt reads it in their words ---------- */
{
  let runs = 0;
  const due = createRulebookSync(async () => { runs++; return "written"; });
  const ready = { settingsLoaded: true, introCompleted: true, rosterLoaded: true };
  ok(!due({ ...ready, introCompleted: false, skin: "plain" }) && runs === 0, "a switch before setup is finished creates no files");
  ok(due({ ...ready, skin: "dungeon" }) && runs === 1, "ready: one check, in the Skin in use");
  ok(!due({ ...ready, skin: "dungeon" }) && runs === 1, "the same Skin: no second check");
  ok(due({ ...ready, skin: "plain" }) && runs === 2, "a switch to Plain: the rulebook is checked again");
  ok(!due({ ...ready, skin: "plain" }) && runs === 2, "still Plain: no third check");
  ok(due({ ...ready, skin: "dungeon" }) && runs === 3, "back to Dungeon: checked again");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
