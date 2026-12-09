// Remove (ADR 0013), on the in-memory drive: what it counts before anything goes, that it deletes every kind of record that names the
// leaver and nothing else, that a file that fails is named and holds the Profile back, and that running it again finishes the job.
import { createMemoryDrive, setDriveAdapter, type MemoryDrive } from "@/lib/drive";
import { partyWrites } from "@/lib/party-data";
import { leftoversFailure, planLeftovers, planRemoval, removalFailure, runLeftovers, removalLines, runRemoval, type FileId } from "@/lib/close-out";
import { ROSTER_PATH, fetchRoster } from "@/lib/roster";
import { NOTES_PATH, fetchNotes } from "@/lib/manager-notes";
import { fetchInsights, saveInsights } from "@/lib/insights-store";
import { GUILDS_PATH, createGuild, fetchGuilds } from "@/lib/guilds";
import { emptyPlan, fetchPlans, savePlan } from "@/lib/development";
import { SESSIONS_PATH, fetchSessions } from "@/lib/boss-store";
import { reveal, roomLoadouts, totalsRow } from "@/lib/boss-engine";
import { recount } from "@/lib/boss-vote-reader";
import type { CountedLoadout, RawResponse, Session } from "@/lib/boss-types";
import { LOOT_PATH } from "@/lib/loot";
import { useFun } from "@/lib/fun";
import { activeSkin, runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { leakedWord } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const themes = [{ rank: 1, theme: "Empathy", domain: "Relationship Building" as const }];
const room = { key: "r", title: "Room", category: "customer-escalation" };

/** A Party of three with Ola about to leave, and something naming Ola in every file. Names are written with other case and spacing in places. */
async function seed(): Promise<MemoryDrive> {
  const d = createMemoryDrive();
  setDriveAdapter(d);
  useFun.setState({ enabled: false, seen: [], banners: [] });
  for (const name of ["José García", "Ola Nord", "Ama Mensah"]) await partyWrites.upsertProfile({ name, themes, dominant: [], consentDate: "2026-10-01" });
  await partyWrites.pair({ a: "Ola Nord", b: "José García", date: "2026-10-02" });
  await partyWrites.pair({ a: "Ama Mensah", b: "ola  nord", date: "2026-10-03" });
  await partyWrites.alliance({ ref: { names: ["Ama Mensah", "ola  nord"], date: "2026-10-03" }, patch: { status: "ended", endedOn: "2026-10-09" } });
  await partyWrites.pair({ a: "José García", b: "Ama Mensah", date: "2026-10-04" });
  const note = (id: string) => ({ id, date: "2026-10-14", talked: "Kickoff", quest: "", followUps: [] });
  await partyWrites.addNote({ name: "Ola Nord", note: note("n1") });
  await partyWrites.addNote({ name: "Ola Nord", note: note("n2") });
  await partyWrites.recognize({ name: "Ola Nord", recognition: { id: "r1", date: "2026-10-14", how: "Ran the demo" } });
  await partyWrites.addNote({ name: "José García", note: note("n3") });
  await saveInsights({ name: "Ola Nord", source: "report.pdf", importedOn: "2026-10-01", themes: {} });
  await saveInsights({ name: "José García", source: "report.pdf", importedOn: "2026-10-01", themes: {} });
  await createGuild("Night Shift", ["Ola Nord", "José García", "Ama Mensah"], "2026-10-01");
  await createGuild("Day Shift", ["José García"], "2026-10-01");
  await savePlan({ ...emptyPlan("Ola Nord"), goal: "Lead the kickoff", partner: "José García" });
  await savePlan({ ...emptyPlan("José García"), goal: "Coach more", partner: "OLA NORD" });
  await savePlan({ ...emptyPlan("Ama Mensah"), goal: "Plan the quarter", partner: "José García" });
  d.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [
    { id: "s1", room, decisions: [{ name: "Ola Nord", role: "lead", date: "2026-10-28" }, { name: "José García", role: "support", date: "2026-10-28" }],
      outcomes: [{ id: "o1", name: "ola nord", role: "lead", result: "well", date: "2026-11-01" }, { id: "o2", name: "José García", role: "support", result: "mixed", date: "2026-11-01" }] },
    { id: "s2", room, decisions: [{ name: "Ama Mensah", role: "stretch", date: "2026-10-29" }], outcomes: [] },
  ] }));
  d.files.set(LOOT_PATH, JSON.stringify({ schemaVersion: 1, boxes: [
    { id: "b1", about: ["Ola Nord"], kind: "insight", text: "About Ola" },
    { id: "b2", about: ["José García", "ola nord"], kind: "alliance", text: "About them both" },
    { id: "b3", about: ["José García"], kind: "insight", text: "About José" },
    { id: "b4", about: [], kind: "insight", text: "About everyone" },
  ] }));
  return d;
}
const OLA = { names: ["Ola Nord"] };
const snapshot = (d: MemoryDrive) => JSON.stringify([...d.files.entries()]);

/* ---------- Counted first: what goes, worked out from the files, before anything is deleted ---------- */
{
  const d = await seed();
  const before = snapshot(d);
  const plan = await planRemoval(OLA);
  ok(snapshot(d) === before, "counting deletes nothing");
  const c = plan.counts;
  ok(c.profiles === 1, `their Profile: ${c.profiles}`);
  ok(c.reports === 1, `their report text: ${c.reports}`);
  ok(c.notes === 3, `two Duel notes and a recognition: ${c.notes}`);
  ok(c.guilds === 1, `their place in one Guild: ${c.guilds}`);
  ok(c.quests === 1, `their Quest: ${c.quests}`);
  ok(c.partnerLinks === 1, `named as partner on José's Quest: ${c.partnerLinks}`);
  ok(c.alliances === 2, `both Alliances that name them, the active and the ended one: ${c.alliances}`);
  ok(c.lootBoxes === 2, `the two Loot boxes that name them: ${c.lootBoxes}`);
  ok(c.matchups === 1 && c.results === 1, `a Matchup decision and a result: ${c.matchups}/${c.results}`);
  ok(plan.files.join() === "notes,insights,guilds,quests,sessions,loot,roster", `the files with something to change, the roster last: ${plan.files}`);
}
{
  await seed();
  const nobody = await planRemoval({ names: ["Nobody Here"] });
  ok(nobody.files.length === 0 && Object.values(nobody.counts).every((n) => n === 0), `someone named nowhere: nothing to change: ${JSON.stringify(nobody)}`);
}

/* ---------- Confirmed: every kind that names them goes, everyone else's stays ---------- */
{
  const d = await seed();
  const josesQuestBefore = (await fetchPlans()).find((p) => p.person === "José García")!;
  const run = await runRemoval(OLA);
  ok(run.done && run.results.map((r) => `${r.file}:${r.ok}`).join() === "notes:true,insights:true,guilds:true,quests:true,sessions:true,loot:true,roster:true", `every file reports it went: ${JSON.stringify(run.results)}`);
  const roster = await fetchRoster();
  ok(roster.people.map((p) => p.name).join() === "José García,Ama Mensah", "the Profile leaves the roster");
  ok(roster.pairingHistory.map((a) => a.names.join("+")).join() === "José García+Ama Mensah", `every Alliance naming them goes, the ended one too; the others stay: ${JSON.stringify(roster.pairingHistory)}`);
  const notes = await fetchNotes();
  ok(!notes["ola nord"] && notes["josé garcía"]?.notes.length === 1, "private notes: theirs go, José's stay");
  const insights = await fetchInsights();
  ok(!insights["ola nord"] && !!insights["josé garcía"], "report text: theirs goes, José's stays");
  ok((await fetchGuilds()).guilds.map((g) => g.members.join("+")).join() === "José García+Ama Mensah,José García", "their Guild place goes, the Guild and its other members stay");
  const plans = await fetchPlans();
  ok(plans.map((p) => p.person).join() === "Ama Mensah,José García", `their Quest goes: ${plans.map((p) => p.person)}`);
  const josesQuest = plans.find((p) => p.person === "José García")!;
  ok(JSON.stringify(josesQuest) === JSON.stringify({ ...josesQuestBefore, partner: "" }), `José's Quest keeps everything but the partner name: ${JSON.stringify(josesQuest)}`);
  ok(plans.find((p) => p.person === "Ama Mensah")!.partner === "José García", "a Quest with another partner is untouched");
  const sessions = await fetchSessions();
  const s1 = sessions.find((s) => s.id === "s1")!;
  ok(s1.decisions.map((x) => x.name).join() === "José García" && s1.outcomes.map((o) => o.id).join() === "o2", `Matchup decisions and results naming them go, José's stay: ${JSON.stringify([s1.decisions, s1.outcomes])}`);
  ok(sessions.find((s) => s.id === "s2")!.decisions.length === 1 && JSON.stringify(s1.room) === JSON.stringify(room), "the rest of every Session is kept");
  const loot = JSON.parse(d.files.get(LOOT_PATH)!);
  ok(loot.boxes.map((b: { id: string }) => b.id).join() === "b3,b4" && loot.schemaVersion === 1, `Loot boxes naming them go (one about two people whole), the others and the file's fields stay: ${JSON.stringify(loot)}`);
  ok(![...d.files.values()].some((text) => /ola\s+nord/i.test(text)), "no file names them any more");
  const quests = run.results.find((r) => r.file === "quests")!;
  ok(JSON.stringify(quests.counts) === JSON.stringify({ quests: 1, partnerLinks: 1 }), `each file's result carries the count it took out: ${JSON.stringify(quests)}`);
  ok(JSON.stringify(run.results.find((r) => r.file === "roster")!.counts) === JSON.stringify({ profiles: 1, alliances: 2 }), "the roster's result: the Profile and both Alliances");
}
{
  // Gestalt may write an Alliance under other field names: it names them all the same, so it is counted and goes.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, pairingHistory: [...roster.pairingHistory, { pair: ["Ama Mensah", "OLA NORD"], suggestedOn: "2026-09-01" }, { person1: "Ola Nord", person2: "José García" }] }));
  ok((await planRemoval(OLA)).counts.alliances === 4, "Alliances in Gestalt's other shapes are counted");
  await runRemoval(OLA);
  ok(JSON.parse(d.files.get(ROSTER_PATH)!).pairingHistory.length === 1, "and they go");
}
{
  // Report text kept under a key that isn't their name still names them in its name field: it is counted, and it goes.
  const d = await seed();
  const path = "/Team Strengths Tracker/report-insights.json";
  const file = JSON.parse(d.files.get(path)!);
  d.files.set(path, JSON.stringify({ ...file, people: { ...file.people, "o. nord": { name: "Ola  Nord", source: "old.pdf", importedOn: "2026-09-01", themes: {} } } }));
  ok((await planRemoval(OLA)).counts.reports === 2, "both report entries that name them are counted");
  ok((await runRemoval(OLA)).done && !/ola\s+nord/i.test(d.files.get(path)!) && (await planRemoval(OLA)).files.length === 0, "both go, and nothing is left to remove");
}

/* ---------- A file that fails: named, the Profile held back, and a second Remove finishes the job ---------- */
const PATHS: Record<FileId, string> = {
  notes: NOTES_PATH,
  insights: "/Team Strengths Tracker/report-insights.json",
  guilds: GUILDS_PATH,
  quests: "/Team Strengths Tracker/development-plans.json",
  sessions: SESSIONS_PATH,
  loot: LOOT_PATH,
  roster: ROSTER_PATH,
};
/** The drive with every write to one file refused, its reads still answered. */
async function refuseWrites(d: MemoryDrive, path: string): Promise<void> {
  const meta = await d.lookup(path);
  const id = meta.data?.Id;
  ok(!!id, `${path} exists before its write is refused`);
  setDriveAdapter({ ...d, update: (i, body) => (i === id ? Promise.resolve({ success: false, error: { status: 500, message: "boom" } }) : d.update(i, body)) });
}
const quiet = () => { const e = console.error; const logged: unknown[][] = []; console.error = (...a: unknown[]) => { logged.push(a); }; return { logged, restore: () => { console.error = e; } }; };

for (const file of Object.keys(PATHS) as FileId[]) {
  const d = await seed();
  await refuseWrites(d, PATHS[file]);
  const q = quiet();
  const run = await runRemoval(OLA);
  q.restore();
  const failed = run.results.filter((r) => !r.ok);
  ok(!run.done, `${file} fails: not done`);
  ok(failed.filter((r) => !r.held).map((r) => r.file).join() === file, `${file} fails: it is the file named as failed: ${JSON.stringify(run.results)}`);
  ok(file === "roster" || run.results.find((r) => r.file === "roster")?.held === true, `${file} fails: the roster is held back: ${JSON.stringify(run.results)}`);
  ok(q.logged.some((a) => String(a[0]).includes(file)), `${file} fails: the failure is logged too`);
  ok((await fetchRoster()).people.some((p) => p.name === "Ola Nord"), `${file} fails: the Profile is still on the roster`);
  ok(run.results.filter((r) => r.file !== file && r.file !== "roster").every((r) => r.ok), `${file} fails: every other file still went`);
  setDriveAdapter(d);
  const again = await runRemoval(OLA);
  ok(again.done && again.results.map((r) => r.file).join() === (file === "roster" ? "roster" : `${file},roster`), `${file} fails: a second Remove runs only what is left and completes: ${JSON.stringify(again.results)}`);
  ok(![...d.files.values()].some((text) => /ola\s+nord/i.test(text)), `${file} fails: after the second Remove no file names them`);
  const third = await runRemoval(OLA);
  ok(third.done && third.results.length === 0 && third.plan.files.length === 0, `${file} fails: a third Remove has nothing to do`);
}
{
  // A file that can't be read: nothing is deleted, and the run says so by throwing before any write.
  const d = await seed();
  const before = snapshot(d);
  d.failures.set(LOOT_PATH, { status: 500, message: "boom" });
  const q = quiet();
  let threw = false;
  try { await runRemoval(OLA); } catch { threw = true; }
  q.restore();
  d.failures.clear();
  ok(threw && snapshot(d) === before, "a file that can't be read: nothing is deleted");
}

/* ---------- Boss Rooms: their votes stay only as anonymous totals; what names them goes ---------- */
{
  const MAIL = { ola: "ola@contoso.com", jose: "jose@contoso.com", ama: "ama@contoso.com" };
  const flags = { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false };
  const picks: [string, string, string][] = [["Analytical", "Input", "Learner"], ["Empathy", "Harmony", "Includer"], ["Command", "Woo", "Focus"]];
  const vote = (window: string, voter: string, i: number, ref: string): CountedLoadout => ({ window, voter, picks: picks[i % 3]!, want: null, most: null, least: null, ref, submitted: "2026-10-27T10:01:00Z", flags: { ...flags } });
  const bossSession = (): Session => ({
    id: "s1", roomKey: "r", room: { ...room, title: "Room" }, group: { key: "", name: "Party", members: ["Ola Nord", "José García", "Ama Mensah"] }, date: "2026-10-27",
    settings: { wantToLead: false, approachRound: false, managerVotes: false, excludeManager: true },
    windows: [{ id: "w1", kind: "vote1", move: "main", open: "2026-10-27T10:00:00Z", close: "2026-10-27T10:05:00Z" }, { id: "w2", kind: "vote2", move: "main", open: "2026-10-27T10:10:00Z", close: "2026-10-27T10:15:00Z" }],
    status: "closed", approachOrder: ["A", "B", "C", "D"], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: "2026-10-27T10:20:00Z",
    loadouts: [vote("w1", MAIL.ola, 0, "1"), vote("w2", MAIL.ola, 1, "2"), vote("w1", MAIL.jose, 1, "3"), vote("w2", MAIL.jose, 1, "4"), vote("w1", MAIL.ama, 2, "5"), vote("w2", MAIL.ama, 2, "6")],
    held: [{ source: "forms", ref: "7", voter: MAIL.ola, submitted: "2026-10-27T10:07:00Z", picks: picks[0]!, why: "late", want: null, most: null, least: null }],
    debrief: [{ voter: MAIL.ola, useful: "the pause", change: "more time", ref: "8", submitted: "2026-10-27T10:30:00Z" }, { voter: MAIL.jose, useful: "the case", change: "none", ref: "9", submitted: "2026-10-27T10:31:00Z" }],
    decisions: [], outcomes: [], cursor: 9, startRef: 0, overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: "t1",
    whyText: { "1": "Ola's reason", "3": "José's reason" }, reasons: { "1": { tags: ["people"], matches: true }, "3": { tags: ["data"], matches: null } },
  } as unknown as Session);
  const totalsOf = (s: Session) => JSON.stringify(totalsRow(s, "k", reveal(roomLoadouts(s.loadouts, "w1", true), roomLoadouts(s.loadouts, "w2", true))));
  const start = async (names: string[]) => {
    const d = createMemoryDrive();
    setDriveAdapter(d);
    d.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [bossSession()] }));
    return { d, who: { names, mails: names.map((n) => MAIL[n.toLowerCase().split(" ")[0] as keyof typeof MAIL]) } };
  };

  let { d, who } = await start(["Ola Nord"]);
  const before = (await fetchSessions())[0]!;
  const plan = await planRemoval(who);
  ok(plan.counts.votes === 4 && plan.counts.groupPlaces === 1 && plan.files.join() === "sessions", `votes counted first (two counted, a held one, a debrief answer) and their place in the group: ${JSON.stringify(plan.counts)} ${plan.files}`);
  ok(removalLines(plan).join(" | ") === "4 Boss Room votes, kept only as anonymous totals | Their name listed in 1 Boss Room session", `the dialog says so: ${JSON.stringify(removalLines(plan))}`);
  ok((await planRemoval({ names: ["Ola Nord"], mails: [] })).counts.votes === 0, "without an address only names are read");
  const run = await runRemoval(who);
  const after = (await fetchSessions())[0]!;
  ok(run.done, "the Session file went");
  ok(totalsOf(after) === totalsOf(before), "a closed Session's totals are the same before and after");
  ok(!/ola/i.test(d.files.get(SESSIONS_PATH)!), "nothing names them in the file");
  const mine = after.loadouts.filter((l) => l.flags.left);
  ok(mine.length === 2 && new Set(mine.map((l) => l.voter)).size === 1 && mine[0]!.voter !== MAIL.ola, "Vote 1 and Vote 2 keep one label");
  ok(after.held.length === 0 && (after.debrief ?? []).map((x) => x.voter).join() === MAIL.jose, "held response and debrief answer are gone, others stay");
  ok(!after.whyText?.["1"] && after.whyText?.["3"] === "José's reason" && !!after.reasons?.["1"], "why text goes, tags and others' text stay");
  ok(after.group.members.join() === "José García,Ama Mensah", "name leaves the group");
  ok((await planRemoval(who)).files.length === 0, "nothing left to remove");
  const source: RawResponse[] = [1, 2, 7].map((n) => ({ source: "forms", ref: String(n), voter: MAIL.ola, submitted: "2026-10-27T10:01:00Z", picks: picks[0]!, want: null, most: null, least: null }));
  const again = recount(after, source, [MAIL.jose, MAIL.ola, MAIL.ama], "boss@contoso.com");
  ok(!JSON.stringify(again).includes(MAIL.ola) && again.loadouts.filter((l) => l.flags.left).length === 2 && again.held.length === 0, "a recount from the source keeps them anonymous");

  ({ d, who } = await start(["Ola Nord", "Ama Mensah"]));
  const b2 = (await fetchSessions())[0]!;
  await runRemoval(who);
  const a2 = (await fetchSessions())[0]!;
  ok(new Set(a2.loadouts.filter((l) => l.flags.left).map((l) => l.voter)).size === 2 && a2.loadouts.filter((l) => l.flags.left).length === 4, "two leavers count as two");
  ok(totalsOf(a2) === totalsOf(b2), "totals unchanged with two leavers");
  void d;
}

/* ---------- What the dialog says, in the Skin's words ---------- */
{
  await seed();
  const plan = await planRemoval(OLA);
  const start = activeSkin();
  const said = () => {
    const lines = removalLines(plan);
    return { lines, leak: lines.map((l) => leakedWord(l)).find(Boolean) ?? "" };
  };
  const dungeon = said();
  ok(dungeon.lines.join(" | ") === [
    "Their profile and report text",
    "3 private notes",
    "Their place in 1 guild",
    "1 quest",
    "Their name as partner on 1 other quest (the quest stays)",
    "2 alliances that name them",
    "2 loot boxes that name them",
    "1 Matchup decision and 1 result in the outcome log",
  ].join(" | "), `one line per kind, each with its count, in Dungeon's words: ${JSON.stringify(dungeon.lines)}`);
  ok(!dungeon.leak, `no other Skin's word: ${dungeon.leak}`);
  runOnSkin(PLAIN);
  const plain = said();
  ok(plain.lines.join(" | ") === [
    "Their profile and report text",
    "3 private notes",
    "Their place in 1 group",
    "1 growth goal",
    "Their name as partner on 1 other growth goal (the growth goal stays)",
    "2 partnerships that name them",
    "2 Gestalt's suggestions that name them",
    "1 role evidence decision and 1 result in the outcome log",
  ].join(" | "), `in Plain's words: ${JSON.stringify(plain.lines)}`);
  ok(!plain.leak, `no game word in Plain: ${plain.leak}`);
  runOnSkin(start);

  const many = { ...plan, counts: { ...plan.counts, profiles: 0, guilds: 2, quests: 0, partnerLinks: 3, alliances: 1, lootBoxes: 1, matchups: 0, results: 2 } };
  ok(removalLines(many).join(" | ") === "Their report text | 3 private notes | Their place in 2 guilds | Their name as partner on 3 other quests (the quests stay) | 1 alliance that names them | 1 loot box that names them | 2 results in the outcome log", `singular and plural, and only the kinds there are: ${JSON.stringify(removalLines(many))}`);
  ok(removalLines({ ...plan, counts: { ...many.counts, reports: 0, notes: 0, guilds: 0, partnerLinks: 0, alliances: 0, lootBoxes: 0, results: 0, matchups: 2 } }).join() === "2 Matchup decisions", "Matchup decisions without results");
}
{
  // The failure names the files that failed, in the Skin's words, and says the Profile stays.
  const d = await seed();
  await refuseWrites(d, PATHS.quests);
  const q = quiet();
  const run = await runRemoval(OLA);
  q.restore();
  setDriveAdapter(d);
  const start = activeSkin();
  ok(removalFailure(run) === "Couldn't update your quests in OneDrive. Their profile stays on the roster until everything else has gone. Remove again to finish.", `the failed file is named: ${removalFailure(run)}`);
  runOnSkin(PLAIN);
  ok(removalFailure(run) === "Couldn't update your growth goals in OneDrive. Their profile stays on the roster until everything else has gone. Remove again to finish.", `in Plain's words: ${removalFailure(run)}`);
  runOnSkin(start);
  const result = (file: FileId, ok: boolean, held?: boolean) => ({ file, ok, counts: {}, ...(held ? { held } : {}) });
  const two = { ...run, results: [result("notes", false), result("sessions", false), result("loot", false), result("roster", false, true)] };
  ok(removalFailure(two) === "Couldn't update your private notes, Boss Room sessions and loot boxes in OneDrive. Their profile stays on the roster until everything else has gone. Remove again to finish.", `several files: ${removalFailure(two)}`);
  const roster = { ...run, results: [result("loot", true), result("roster", false)] };
  ok(removalFailure(roster) === "Couldn't update your roster in OneDrive. Remove again to finish.", `only the roster failed: ${removalFailure(roster)}`);
}

/* ---------- Leftovers: records naming people who are no longer on the roster, left by removals made before ADR 0013 ---------- */
{
  // Ola left the roster earlier and only the Profile went; Ama and José are still in the Party.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: roster.people.filter((p: { name: string }) => p.name !== "Ola Nord") }));
  const stays = JSON.stringify([await fetchNotes(), await fetchInsights(), await fetchGuilds()]);
  const plan = await planLeftovers();
  const c = plan.counts;
  ok(c.quests === 1 && c.partnerLinks === 1 && c.alliances === 2 && c.lootBoxes === 2 && c.matchups === 1 && c.results === 1, `counts per kind: ${JSON.stringify(c)}`);
  ok(c.profiles === 0 && c.reports === 0 && c.notes === 0 && c.guilds === 0, `only the four kinds are counted: ${JSON.stringify(c)}`);
  ok(plan.files.join() === "quests,sessions,loot,roster", `the files with leftovers: ${plan.files}`);
  const before = snapshot(d);
  await planLeftovers();
  ok(snapshot(d) === before, "counting deletes nothing");
  const run = await runLeftovers();
  ok(run.done, `cleared: ${JSON.stringify(run.results)}`);
  ok(JSON.stringify([await fetchNotes(), await fetchInsights(), await fetchGuilds()]) === stays, "files holding no Quest, Alliance, Loot box or decision are not written");
  ok((await fetchRoster()).pairingHistory.map((a) => a.names.join("+")).join() === "José García+Ama Mensah", "Alliances with someone off the roster go; the ones among the Party stay");
  ok((await fetchPlans()).map((p) => `${p.person}:${p.partner}`).sort().join() === "Ama Mensah:José García,José García:", "their Quest goes; the Party's Quests stay, with the gone partner's name blanked");
  const loot = JSON.parse(d.files.get(LOOT_PATH)!);
  ok(loot.boxes.map((b: { id: string }) => b.id).join() === "b3,b4", "Loot boxes naming them go, the Party's stay");
  const s1 = (await fetchSessions()).find((s) => s.id === "s1")!;
  ok(s1.decisions.map((x) => x.name).join() === "José García" && (await fetchSessions()).find((s) => s.id === "s2")!.decisions.length === 1, "Matchup decisions naming them go, the Party's stay");
  ok(((await fetchRoster()).people.map((p) => p.name).join()) === "José García,Ama Mensah", "the roster's Profiles are untouched");
  // A record is cleared because of the person who left, never because of a rostered one (ADR 0013): a record naming both goes whole (the
  // other loses the partnership), and a rostered person's own records that name only the Party are never read as leftovers.
  ok(!loot.boxes.some((b: { id: string }) => b.id === "b2"), "mixed: the Loot box about a leaver and a rostered person goes whole");
  ok((await fetchRoster()).pairingHistory.every((a) => !a.names.some((n) => /ola\s+nord/i.test(n))), "mixed: every Alliance between a leaver and a rostered person goes");
  ok((await fetchPlans()).some((p) => p.person === "José García" && p.goal === "Coach more"), "mixed: a rostered person's Quest stays, only the leaver's name as partner is blanked");
  const after = await planLeftovers();
  ok(after.files.length === 0 && Object.values(after.counts).every((n) => n === 0), "nothing left to clear afterwards");
  const again = await runLeftovers();
  ok(again.done && again.results.length === 0, "running it again does nothing");
}
{
  // Boss Room votes carry a sign-in address: a leftover person's votes are cleared when the lookup knows it, never anyone else's.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: roster.people.filter((p: { name: string }) => p.name !== "Ola Nord") }));
  const file = JSON.parse(d.files.get(SESSIONS_PATH)!);
  const flags = { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false };
  const loadout = (voter: string, ref: string) => ({ window: "w1", voter, picks: ["A", "B", "C"], want: null, most: null, least: null, ref, submitted: "2026-10-27T10:01:00Z", flags: { ...flags } });
  file.sessions[0] = { ...file.sessions[0], loadouts: [loadout("ola@contoso.com", "1"), loadout("jose@contoso.com", "2")], held: [], debrief: [] };
  d.files.set(SESSIONS_PATH, JSON.stringify(file));
  const mailOf = async (name: string) => (/^ola nord$/i.test(name) ? "OLA@contoso.com" : undefined);
  ok((await planLeftovers()).counts.votes === 0, "without a known address only names are read");
  ok((await planLeftovers(async () => { throw new Error("directory down"); })).counts.votes === 0, "a lookup that fails falls back to names only");
  const plan = await planLeftovers(mailOf);
  ok(plan.counts.votes === 1, `their vote is found by the address, in any case: ${JSON.stringify(plan.counts)}`);
  ok((await runLeftovers(mailOf)).done, "cleared");
  const left = JSON.parse(d.files.get(SESSIONS_PATH)!).sessions[0].loadouts;
  ok(!JSON.stringify(left).includes("ola@") && left.some((l: { voter: string }) => l.voter === "jose@contoso.com"), "their vote is anonymous now; a rostered person's vote is untouched");
}
{
  // Nothing to clear: a whole Party, and an empty roster (never read as everyone having left).
  const d = await seed();
  const none = await planLeftovers();
  ok(none.files.length === 0 && Object.values(none.counts).every((n) => n === 0), `everyone named is on the roster: ${JSON.stringify(none)}`);
  const before = snapshot(d);
  ok((await runLeftovers()).results.length === 0 && snapshot(d) === before, "nothing is written when there is nothing to clear");
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: [] }));
  const empty = snapshot(d);
  ok((await planLeftovers()).files.length === 0 && (await runLeftovers()).results.length === 0 && snapshot(d) === empty, "an empty roster clears nothing");
}
{
  // A name with other case or spacing is still on the roster; a failed file is named, and clearing again finishes.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: roster.people.filter((p: { name: string }) => p.name !== "Ola Nord") }));
  d.files.set(LOOT_PATH, JSON.stringify({ schemaVersion: 1, boxes: [{ id: "x", about: ["josé  GARCÍA"], kind: "insight", text: "Spelled differently" }, { id: "y", about: ["Ola Nord"], kind: "insight", text: "Gone" }] }));
  const plan = await planLeftovers();
  ok(plan.counts.lootBoxes === 1, `case and spacing match the roster: ${JSON.stringify(plan.counts)}`);
  await refuseWrites(d, PATHS.quests);
  const q = quiet();
  const run = await runLeftovers();
  q.restore();
  ok(!run.done && leftoversFailure(run) === "Couldn't update your quests and roster in OneDrive. Clear leftovers again to finish.", `a failed file is named: ${leftoversFailure(run)}`);
  setDriveAdapter(d);
  const second = await runLeftovers();
  ok(second.done && (await planLeftovers()).files.length === 0, "clearing again finishes");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
