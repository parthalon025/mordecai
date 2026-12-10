// Remove (ADR 0013), on the in-memory drive: what it counts before anything goes, that it deletes every kind of record that names the
// leaver and nothing else, that a file that fails is named and holds the Profile back, and that running it again finishes the job.
import { createMemoryDrive, setDriveAdapter, type MemoryDrive } from "@/lib/drive";
import { partyWrites } from "@/lib/party-data";
import { leaversOf, leftoversFailure, leftoversWords, planLeftovers, planRemoval, removalFailure, removalWords, runLeftovers, removalLines, runRemoval, type FileId } from "@/lib/close-out";
import type { Resolution } from "@/lib/directory";
import { ROSTER_PATH, fetchRoster } from "@/lib/roster";
import { NOTES_PATH, fetchNotes } from "@/lib/manager-notes";
import { fetchInsights, saveInsights } from "@/lib/insights-store";
import { GUILDS_PATH, createGuild, fetchGuilds } from "@/lib/guilds";
import { emptyPlan, fetchPlans, savePlan } from "@/lib/development";
import { SESSIONS_PATH, fetchSessions, saveSession } from "@/lib/boss-store";
import { reveal, roomLoadouts, totalsRow } from "@/lib/boss-engine";
import { readVotes, recount } from "@/lib/boss-vote-reader";
import { voteSource, type VoteConnectors } from "@/lib/vote-source";
import type { CountedLoadout, RawResponse, Session } from "@/lib/boss-types";
import { LOOT_PATH } from "@/lib/loot";
import { partyRead, scrubNames } from "@/lib/party-read";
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

{
  // A Matchup decision names them in any role: as the one placed, or as the guide (the mentor) of a stretch. It is counted, and it goes.
  const d = await seed();
  const file = JSON.parse(d.files.get(SESSIONS_PATH)!);
  file.sessions[1].decisions = [{ name: "José García", role: "stretch", guide: "ola  NORD", date: "2026-10-29" }, { name: "Ama Mensah", role: "stretch", guide: "José García", date: "2026-10-29" }];
  d.files.set(SESSIONS_PATH, JSON.stringify(file));
  ok((await planRemoval(OLA)).counts.matchups === 2, "the decision where they guide is counted with the one that places them");
  await runRemoval(OLA);
  ok(!/ola\s+nord/i.test(d.files.get(SESSIONS_PATH)!), "no decision names them as guide any more");
  ok((await fetchSessions()).find((s) => s.id === "s2")!.decisions.map((x) => `${x.name}/${x.guide}`).join() === "Ama Mensah/José García", "a decision guided by someone else stays");
  // Leftovers: a guide who left the roster earlier is someone who left.
  const again = await seed();
  const f2 = JSON.parse(again.files.get(SESSIONS_PATH)!);
  f2.sessions[1].decisions = [{ name: "José García", role: "stretch", guide: "Kai Lee", date: "2026-10-29" }];
  again.files.set(SESSIONS_PATH, JSON.stringify(f2));
  const left = await planLeftovers();
  ok(left.who.names.includes("Kai Lee") && left.counts.matchups === 1, `a decision guided by someone off the roster is a leftover: ${JSON.stringify(left.who)} ${JSON.stringify(left.counts)}`);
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
/* ---------- Loot boxes that name the leaver in their words, under any field name (#148, ADR 0013) ---------- */
{
  const d = await seed();
  // Gestalt's words arrive under several field names; a Boss Room box carries its words in a payload. Each box below names Ola in one place only.
  const boxes = [
    { id: "w-detail", kind: "insight", detail: "Ola Nord stepped up on the kickoff" },
    { id: "w-headline", kind: "insight", text: "A good week", headline: "Ola Nord led the demo" },
    { id: "w-first", kind: "tactic", title: "Pair for the demo", text: "Ola asked for a pairing" },
    { id: "w-boss", kind: "room-draft", room: "r1", title: "A room", payload: { happening: "Ola Nord leaves mid-launch", approaches: [{ text: "Ask", domain: "Executing" }] } },
    { id: "w-about", kind: "insight", about: ["OLA  nord"], text: "A good week" },
    { id: "w-deep", kind: "insight", text: "Fine", extra: { notes: ["nothing", { who: "ola nord" }] } },
    { id: "k-party", kind: "insight", text: "Everyone shipped on time", about: [] },
    { id: "k-jose", kind: "insight", text: "José García coached well", about: ["José García"] },
    { id: "k-ama", kind: "insight", detail: "Ama asked twice; Ama Mensah decides", headline: "Ama's call" },
    { id: "k-word", kind: "insight", text: "Nola Nordic and Olaf, a hold-over", title: "Words that only contain a name" },
    { id: "k-boss", kind: "room-draft", room: "r2", title: "Another room", payload: { happening: "A customer escalates", approaches: [{ text: "Ask", domain: "Executing" }] } },
  ];
  const ids = (text: string) => JSON.parse(text).boxes.map((b: { id: string }) => b.id).join();
  const file = { schemaVersion: 1, note: "kept as written", boxes };
  d.files.set(LOOT_PATH, JSON.stringify(file));
  const plan = await planRemoval(OLA);
  ok(plan.counts.lootBoxes === 6, `Remove counts a box that names them only in detail, headline, a Boss Room payload, a first name, about or deep inside: ${plan.counts.lootBoxes}`);
  ok(plan.files.includes("loot"), `the loot file has something to change: ${plan.files}`);
  const run = await runRemoval(OLA);
  ok(run.done && run.results.find((r) => r.file === "loot")?.counts.lootBoxes === 6, `the removal takes the six it counted: ${JSON.stringify(run.results)}`);
  const after = d.files.get(LOOT_PATH)!;
  ok(ids(after) === "k-party,k-jose,k-ama,k-word,k-boss", `a box naming no leaver stays: ${ids(after)}`);
  ok(JSON.stringify(JSON.parse(after)) === JSON.stringify({ ...file, boxes: boxes.filter((b) => b.id.startsWith("k-")) }), "every other field and box of the file is kept as written");
  ok((await planRemoval(OLA)).counts.lootBoxes === 0, "counting again finds nothing");
}
{
  // The same words under another list key, one Gestalt has used: counted and removed, the rest of the file as written.
  const d = await seed();
  d.files.set(LOOT_PATH, JSON.stringify({ suggestions: [{ id: "a", detail: "Ola Nord shone" }, { id: "b", text: "Everyone shone" }], version: 2 }));
  ok((await planRemoval(OLA)).counts.lootBoxes === 1, "a box naming them in its words is counted under another list key");
  await runRemoval(OLA);
  ok(d.files.get(LOOT_PATH) !== undefined && JSON.stringify(JSON.parse(d.files.get(LOOT_PATH)!)) === JSON.stringify({ suggestions: [{ id: "b", text: "Everyone shone" }], version: 2 }), `and removed, the rest as written: ${d.files.get(LOOT_PATH)}`);
}
{
  // A Crawler who stays and shares a first name with the leaver keeps their boxes; the leaver's full name still goes (the Session rule).
  const d = await seed();
  await partyWrites.upsertProfile({ name: "Ola Berg", themes, dominant: [], consentDate: "2026-10-01" });
  d.files.set(LOOT_PATH, JSON.stringify({ boxes: [{ id: "a", text: "Ola asked for help" }, { id: "b", text: "Ola Berg and Ola Nord paired" }, { id: "c", text: "Ola Berg ran the demo" }] }));
  const run = await runRemoval(OLA);
  ok(run.done && JSON.parse(d.files.get(LOOT_PATH)!).boxes.map((b: { id: string }) => b.id).join() === "a,c", `a first name a Crawler who stays also has is not enough; the full name is: ${d.files.get(LOOT_PATH)}`);
}
{
  // A leaver whose first name is a theme name ("Harmony") does not take boxes that only list that theme: themes, ids, kinds and dates hold no names.
  const d = await seed();
  d.files.set(LOOT_PATH, JSON.stringify({ boxes: [
    { id: "Harmony", kind: "synergy", created: "2026-10-01", about: ["Ama Mensah"], themes: ["Harmony", "Includer"], rarity: "Harmony", text: "Pair them on onboarding" },
    { id: "g", kind: "insight", text: "Harmony Ross ran the demo" },
  ] }));
  const who = { names: ["Harmony Ross"] };
  ok((await planRemoval(who)).counts.lootBoxes === 1, `a box that only lists the theme is not counted: ${(await planRemoval(who)).counts.lootBoxes}`);
  await runRemoval(who);
  ok(JSON.parse(d.files.get(LOOT_PATH)!).boxes.map((b: { id: string }) => b.id).join() === "Harmony", "the box that lists the theme stays; the one whose text names them goes");
}
{
  // A failed write to Gestalt's file is named, and a second Remove finishes it.
  const d = await seed();
  d.files.set(LOOT_PATH, JSON.stringify({ boxes: [{ id: "a", headline: "Ola Nord" }, { id: "b", text: "Everyone" }] }));
  await refuseWrites(d, LOOT_PATH);
  const q = quiet();
  const run = await runRemoval(OLA);
  q.restore();
  ok(!run.done && run.results.filter((r) => !r.ok && !r.held).map((r) => r.file).join() === "loot", `the loot file is named: ${JSON.stringify(run.results)}`);
  setDriveAdapter(d);
  ok((await runRemoval(OLA)).done && JSON.parse(d.files.get(LOOT_PATH)!).boxes.map((b: { id: string }) => b.id).join() === "b", "a second run finishes it");
}
{
  // Clear leftovers runs the same remover for each stray name it gathers; free text never adds a stray name.
  const d = await seed();
  d.files.set(LOOT_PATH, JSON.stringify({ boxes: [
    { id: "s1", about: ["Pat Quill"], text: "About a leaver" },
    { id: "s2", detail: "Pat Quill left; Pat Quill's work stays", about: [] },
    { id: "s3", detail: "Nova Reed wrote this", about: [] },
    { id: "s4", text: "Everyone" },
  ] }));
  const plan = await planLeftovers();
  ok(plan.who.names.join() === "Pat Quill", `only the about names are stray: ${plan.who.names}`);
  ok(plan.counts.lootBoxes === 2, `both boxes that name the stray name, in about or in words, are counted: ${plan.counts.lootBoxes}`);
  await runLeftovers();
  ok(JSON.parse(d.files.get(LOOT_PATH)!).boxes.map((b: { id: string }) => b.id).join() === "s3,s4", "and cleared; a name found only in free text is no stray name");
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

  {
    // Mid-Raid: Remove runs while a counteraction is played, and a Raid clears revealedAt for each move, so the Session is not revealed. The
    // leaver's counted votes on the earlier move stay through every recount after it, revealed or not (ADR 0013: counted votes stay in the totals).
    const at = (hm: string) => `2026-10-27T${hm}:00Z`;
    const res = (ref: string, voter: string, hm: string, i: number): RawResponse => ({ source: "forms", ref, voter, submitted: at(hm), picks: picks[i]!, want: null, most: "A", least: null });
    const responses = [res("1", MAIL.ola, "10:01", 0), res("2", MAIL.ola, "10:11", 1), res("3", MAIL.jose, "10:01", 1), res("4", MAIL.jose, "10:11", 1), res("5", MAIL.ama, "10:01", 2), res("6", MAIL.ama, "10:11", 2)];
    const raidMoves = [{ id: "action", turn: 1, type: "action", chosen: "A", tieBreak: false, injects: [] }, { id: "counter-1", turn: 1, type: "counter", chosen: null, tieBreak: false, injects: [] }];
    const playing = {
      ...bossSession(), room: { ...room, title: "Room", type: "raid" }, status: "read", revealedAt: "", currentMove: "counter-1", moves: raidMoves, held: [], debrief: [], whyText: {}, reasons: {},
      windows: [{ id: "w1", kind: "vote1", move: "action", open: at("10:00"), close: at("10:05") }, { id: "w2", kind: "vote2", move: "action", open: at("10:10"), close: at("10:15") }, { id: "w3", kind: "vote1", move: "counter-1", open: at("10:40"), close: "" }],
    } as unknown as Session;
    const counted = recount(playing, responses, [MAIL.ola, MAIL.jose, MAIL.ama], "boss@contoso.com");
    ok(counted.loadouts.length === 6, `the action's votes are counted from the source: ${counted.loadouts.length}`);
    const d3 = createMemoryDrive();
    setDriveAdapter(d3);
    d3.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [counted] }));
    await runRemoval({ names: ["Ola Nord"], mails: [MAIL.ola] });
    const removed = (await fetchSessions())[0]!;
    const next = recount(removed, responses, [MAIL.jose, MAIL.ama], "boss@contoso.com");
    ok(next.loadouts.filter((l) => l.flags.left).length === 2 && !JSON.stringify(next).includes(MAIL.ola), `a recount mid-Raid keeps their anonymous votes: ${JSON.stringify(next.loadouts.map((l) => l.voter))}`);
    ok(totalsOf(next) === totalsOf(counted), "the earlier move's totals are the same after the recount");
    const twice = recount(next, responses, [MAIL.jose, MAIL.ama], "boss@contoso.com");
    ok(twice.loadouts.filter((l) => l.flags.left).length === 2 && totalsOf(twice) === totalsOf(counted), "and after every recount after it");
    const leftOut = recount({ ...next, overrides: { ...next.overrides, ignore: ["1"] } }, responses, [MAIL.jose, MAIL.ama], "boss@contoso.com");
    ok(leftOut.loadouts.filter((l) => l.flags.left).map((l) => l.ref).join() === "2", "only Leave out takes one of them away");
  }

  {
    // The Session's own text, which the Manager wrote: a Raid title, the situation, options, injects, the review, a result's note, a Guild
    // name. Remove takes the leaver out of the Session's group, which is where the Party read finds the names it scrubs, so the name in the
    // text is replaced with "[person]" at Remove, in every Session, also one they never joined. Nothing naming them is kept (ADR 0013).
    const tree = { version: 1, locked: true, room: { title: "Ola's escalation", category: "customer-escalation", role: "general", pressures: ["time"], happening: "Ola Nord called twice.", involved: "Ola and Ama", stakes: "s", success: "s", constraints: "c" },
      approaches: [{ id: "A", domain: "Executing", text: "Ask Ola first", goesTo: "R1" }], reactions: [{ id: "R1", turn: 1, presses: "Influencing", source: "Email", normal: "OLA NORD writes back.", heroic: "" }],
      counteractions: [{ id: "C1", turn: 1, afterReaction: "R1", domain: "Executing", text: "Call Ola", goesTo: "MERGE" }], merge: { source: "Email", text: "Ola signs off." }, injects: [{ id: "I1", purpose: "redirect", source: "Email", text: "Ola is out" }] };
    const written = {
      ...bossSession(), id: "s1", group: { key: "org:x", name: "Ola Nord's Guild", members: ["Ola Nord", "José García", "Ama Mensah"] }, tree,
      room: { ...room, title: "Ola's escalation with Ama", pressures: ["time"], happening: "Ola Nord called twice.", involved: "Ola", stakes: "s", success: "s", constraints: "c", approaches: [{ id: "A", text: "Ask Ola first", domain: "Executing" }] },
      moves: [{ id: "main", turn: 1, type: "action", chosen: null, tieBreak: false, injects: ["Ola calls again", "The client calls"] }],
      review: { planned: "Ola leads the call", happened: "José led", why: "", sustain: "", improve: "Brief Ola earlier" },
      outcomes: [{ id: "o9", name: "José García", role: "lead", result: "well", date: "2026-11-01", note: "Ola helped José" }],
    } as unknown as Session;
    const other = { ...bossSession(), id: "s9", room: { ...room, title: "Retro after Ola's handover", pressures: ["time"] }, group: { key: "", name: "Party", members: ["José García"] }, loadouts: [], held: [], debrief: [], whyText: {}, reasons: {} } as unknown as Session;
    // José's saved why line names nobody who leaves: the Session isn't counted, and it is written exactly as it was, why lines included.
    const quiet3 = { ...bossSession(), id: "s8", room: { ...room, title: "Nobody named", pressures: ["time"] }, group: { key: "", name: "Party", members: ["José García"] }, loadouts: [], held: [], debrief: [],
      whyText: { "7": "Ask  José first; Olafsson has the numbers" }, reasons: { "7": { tags: ["people"], matches: true } } } as unknown as Session;
    const d4 = createMemoryDrive();
    setDriveAdapter(d4);
    d4.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [written, other, quiet3] }));
    const leaver = { names: ["Ola Nord"], mails: [MAIL.ola] };
    const plan = await planRemoval(leaver);
    ok(plan.counts.texts === 2, `both Sessions whose text names them are counted, the one they never joined too: ${JSON.stringify(plan.counts)}`);
    ok(removalLines(plan).includes("Their name in the text of 2 Boss Room sessions (the sessions stay)"), `the dialog says so: ${JSON.stringify(removalLines(plan))}`);
    const quietBefore = JSON.stringify((await fetchSessions()).find((s) => s.id === "s8"));
    ok((await runRemoval(leaver)).done, "the Session file went");
    const file = d4.files.get(SESSIONS_PATH)!;
    ok(!/\bola\b/i.test(file), `nothing in the file names them, first name included: ${file.match(/.{20}\bola\b.{20}/i)?.[0]}`);
    const [s1, s9] = await fetchSessions();
    ok(s1!.room.title === "[person]'s escalation with Ama" && s9!.room.title === "Retro after [person]'s handover", `titles: ${s1!.room.title} / ${s9!.room.title}`);
    ok(s1!.moves[0]!.injects.join("|") === "[person] calls again|The client calls" && s1!.review.planned === "[person] leads the call" && s1!.review.happened === "José led" && s1!.outcomes[0]!.note === "[person] helped José", "injects, the review and a result's note");
    ok(s1!.group.name === "[person]'s Guild" && s1!.tree!.room.title === "[person]'s escalation" && s1!.tree!.reactions[0]!.normal === "[person] writes back." && s1!.tree!.merge.text === "[person] signs off.", "the Guild name and the Raid tree it played");
    ok(s1!.tree!.approaches[0]!.goesTo === "R1" && s1!.tree!.counteractions[0]!.goesTo === "MERGE" && s1!.room.category === "customer-escalation" && s1!.tree!.reactions[0]!.source === "Email", "ids, links and set values are untouched");
    ok(JSON.stringify((await fetchSessions()).find((s) => s.id === "s8")) === quietBefore, "a Session that never names them, why lines included, is written as it was");
    ok((await planRemoval(leaver)).files.length === 0, "nothing left to remove");
    const read = partyRead(s1!, { sessions: [s1!], anchorRoom: "", today: "2026-11-02", ...scrubNames({ roster: ["José García", "Ama Mensah"], members: s1!.group.members, group: s1!.group }) });
    ok(!!read.packet && !/\bola\b/i.test(JSON.stringify(read.packet)), `the Party read after Remove names no one: ${read.problem || read.packet?.raid.title}`);
  }

  {
    // A name that belongs to someone still on the roster is never rewritten. Remove scrubs the leaver's full name always, and their first name
    // alone only when no remaining roster entry (themes or not) has that first name; a remaining Crawler's full name stays whole.
    const d5 = createMemoryDrive();
    setDriveAdapter(d5);
    const entry = (name: string) => ({ name, themes: ["Achiever", "Focus", "Discipline", "Responsibility", "Learner"], dominantDomains: ["Executing"], sharedWithConsent: "2026-09-01" });
    d5.files.set(ROSTER_PATH, JSON.stringify({ people: [entry("Avery Brooks"), { name: "Avery Chen", sharedWithConsent: "2026-11-01", note: "themes pending" }, entry("Mika Jordan"), entry("Jordan Lee")], pairingHistory: [] }));
    const shared = {
      ...bossSession(), id: "s5", room: { ...room, title: "Avery Brooks hands over to Avery Chen", pressures: ["time"] }, group: { key: "", name: "Party", members: ["Avery Chen", "Mika Jordan"] },
      moves: [{ id: "main", turn: 1, type: "action", chosen: null, tieBreak: false, injects: ["Avery asks for the numbers", "Jordan asks Mika Jordan"] }], held: [], debrief: [],
      loadouts: [vote("w1", "mika@contoso.com", 0, "3"), vote("w2", "mika@contoso.com", 0, "4"), vote("w1", "chen@contoso.com", 1, "5")],
      // Why lines Mika and Avery Chen wrote: the same rule as the Manager's text (ADR 0018).
      whyText: { "3": "Avery asked twice about risk", "4": "Ask Avery Chen", "5": "Ask Avery Brooks" }, reasons: { "3": { tags: ["risk"], matches: true }, "4": { tags: ["untagged"], matches: null }, "5": { tags: ["untagged"], matches: null } },
    } as unknown as Session;
    d5.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [shared] }));
    const avery = { names: ["Avery Brooks"], mails: [] };
    ok((await planRemoval(avery)).counts.texts === 1, "the Session whose text names Avery Brooks in full is counted");
    ok((await runRemoval(avery)).done, "Avery Brooks is removed");
    let s5 = (await fetchSessions())[0]!;
    ok(s5.room.title === "[person] hands over to Avery Chen", `removing Avery Brooks leaves Avery Chen's name in Session text: ${s5.room.title}`);
    ok(s5.moves[0]!.injects[0] === "Avery asks for the numbers", `"Avery" alone stays: Avery Chen, still on the roster without themes, has that first name: ${s5.moves[0]!.injects[0]}`);
    ok(JSON.stringify(s5.whyText) === JSON.stringify({ "3": "Avery asked twice about risk", "4": "Ask Avery Chen", "5": "Ask [person]" }), `in saved why lines too, "Avery" alone and Avery Chen stay, Avery Brooks goes: ${JSON.stringify(s5.whyText)}`);
    const jordan = { names: ["Jordan Lee"], mails: [] };
    await runRemoval(jordan);
    s5 = (await fetchSessions())[0]!;
    ok(s5.moves[0]!.injects[1] === "[person] asks Mika Jordan", `removing Jordan Lee scrubs "Jordan" alone and leaves Mika Jordan whole: ${s5.moves[0]!.injects[1]}`);
  }

  {
    // Why lines other Crawlers wrote (ADR 0018): a saved line that names the leaver keeps its words, with their name replaced by "[person]"
    // by the rule Remove uses for the Manager's text. The leaver's own lines go (ADR 0013); every other line, every reason tag and the totals
    // stay as they were. No one who stays is named Avery, so "Avery" alone goes too.
    const AVERY = "avery@contoso.com", SAM = "sam@contoso.com", PRIYA = "priya@contoso.com";
    const d6 = createMemoryDrive();
    setDriveAdapter(d6);
    const entry = (name: string) => ({ name, themes: ["Achiever", "Focus", "Discipline", "Responsibility", "Learner"], dominantDomains: ["Executing"], sharedWithConsent: "2026-09-01" });
    d6.files.set(ROSTER_PATH, JSON.stringify({ people: ["Avery Brooks", "Sam Ito", "Priya Nair"].map(entry), pairingHistory: [] }));
    const UNTOUCHED = "Ça dépend 🙂 — the  customer first, Averyville style";
    const tags = { tags: ["people"], matches: true }, data = { tags: ["evidence"], matches: null }, fast = { tags: ["customer", "speed"], matches: false };
    const votedIn = (id: string, whyText: Record<string, string>): Session => ({
      ...bossSession(), id, group: { key: "", name: "Party", members: ["Avery Brooks", "Sam Ito", "Priya Nair"] }, held: [], debrief: [],
      // Each vote inside its window, so a recount from the Form puts it back where it was.
      loadouts: [vote("w1", AVERY, 0, "1"), vote("w2", AVERY, 1, "2"), vote("w1", SAM, 1, "3"), vote("w2", SAM, 1, "4"), vote("w1", PRIYA, 2, "5"), vote("w2", PRIYA, 2, "6")].map((l) => (l.window === "w2" ? { ...l, submitted: "2026-10-27T10:11:00Z" } : l)),
      whyText, reasons: { "1": tags, "2": data, "3": tags, "4": data, "5": fast, "6": fast },
    } as unknown as Session);
    // s1: Avery voted; Sam's lines name her, Priya's doesn't. s2: she never voted and isn't listed; three lines name her, counted once.
    // s3: only her own line names her: it goes with her votes, and the Session's text doesn't count.
    const s1 = votedIn("s1", { "1": "Ask me, Avery Brooks", "3": "Ask Avery Brooks, she knows", "4": "Avery asked twice about risk", "5": UNTOUCHED });
    const s2 = { ...votedIn("s2", { "3": "Ask Avery Brooks, she knows", "4": "Avery asked twice about risk", "5": "AVERY BROOKS has the data" }), group: { key: "", name: "Party", members: ["Sam Ito", "Priya Nair"] }, loadouts: votedIn("s2", {}).loadouts.filter((l) => l.voter !== AVERY) } as Session;
    const s3 = votedIn("s3", { "1": "Avery Brooks here: data first", "3": UNTOUCHED });
    d6.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [s1, s2, s3] }));
    const avery = { names: ["Avery Brooks"], mails: [AVERY] };
    const plan = await planRemoval(avery);
    ok(plan.counts.texts === 2 && plan.counts.votes === 4 && plan.counts.groupPlaces === 2, `the Sessions whose saved lines from others name her are counted once each: ${JSON.stringify(plan.counts)}`);
    ok(removalLines(plan).includes("Their name in the text of 2 Boss Room sessions (the sessions stay)"), `in the line Remove already has: ${JSON.stringify(removalLines(plan))}`);
    const before = await fetchSessions();
    ok((await runRemoval(avery)).done, "Avery Brooks is removed");
    const after = await fetchSessions();
    const [a1, a2, a3] = after;
    ok(a1!.whyText?.["3"] === "Ask [person], she knows" && a1!.whyText?.["4"] === "[person] asked twice about risk", `a staying Crawler's lines read with "[person]" in her place: ${JSON.stringify(a1!.whyText)}`);
    ok(a1!.whyText?.["5"] === UNTOUCHED && a3!.whyText?.["3"] === UNTOUCHED, "a line that doesn't name her is unchanged, character for character");
    ok(!a1!.whyText?.["1"] && !a3!.whyText?.["1"], "her own lines go");
    ok(a2!.whyText?.["3"] === "Ask [person], she knows" && a2!.whyText?.["4"] === "[person] asked twice about risk" && a2!.whyText?.["5"] === "[person] has the data", `a Session she never joined is rewritten too: ${JSON.stringify(a2!.whyText)}`);
    ok(after.every((s, i) => JSON.stringify(s.reasons) === JSON.stringify(before[i]!.reasons)), "every reason tag and matches value is unchanged");
    ok(after.every((s, i) => totalsOf(s) === totalsOf(before[i]!)), "the totals are unchanged");
    ok(!/avery/i.test(d6.files.get(SESSIONS_PATH)!.replace(/Averyville/g, "")), "nothing in the file names her, nor holds her address");
    ok((await planRemoval(avery)).files.length === 0, "counting again finds nothing to remove");

    // The Form still holds the original answers. A later read of the closed Session recounts its votes and captures why lines again from
    // them; the saved lines stay rewritten, because a line whose reason tags are saved is never saved again.
    // The real Forms reader on a fake of the connector calls: each response number answers with its original record.
    const original = new Map(s1.loadouts.map((l) => [l.ref, { responder: l.voter, submitDate: l.submitted, q1: l.picks[0], q2: l.picks[1], q3: l.picks[2], qw: s1.whyText?.[l.ref] ?? "" }]));
    const port: VoteConnectors = { formsResponse: async (_f, n) => original.get(String(n)) ?? null, excelRows: async () => [], listItems: async () => [], deleteListItems: async () => 0 };
    const form = voteSource({ kind: "forms", formId: "f1", link: "", title: "", map: { first: "q1", second: "q2", third: "q3", why: "qw", want: "", most: "", least: "" }, calibratedRef: 0, sequential: "yes" }, port)!;
    const read = await readVotes({ session: a1!, fresh: (id) => after.find((s) => s.id === id), source: form, group: { ready: true, members: [SAM, PRIYA], manager: "boss@contoso.com" } });
    ok(!!read.changed, "the read recounts the closed Session from the Form");
    if (read.changed) await saveSession(read.changed);
    const back = (await fetchSessions())[0]!;
    ok(JSON.stringify((read.changed ?? a1)!.whyText) === JSON.stringify(a1!.whyText) && JSON.stringify(back.whyText) === JSON.stringify(a1!.whyText), `read again from the original answers, the lines stay rewritten: ${JSON.stringify(read.changed?.whyText)}`);
    ok(totalsOf(back) === totalsOf(before[0]!) && !JSON.stringify(back).includes(AVERY), "the recount keeps the totals, and her votes anonymous");
  }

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
  ok(removalFailure(roster) === "Couldn't update your party roster in OneDrive. Remove again to finish.", `only the roster failed: ${removalFailure(roster)}`);
  runOnSkin(PLAIN);
  ok(removalFailure(roster) === "Couldn't update your org roster in OneDrive. Remove again to finish.", `the roster in Plain's words: ${removalFailure(roster)}`);
  runOnSkin(start);
}
{
  // Without a sign-in address their Boss Room answers can't be found (the directory lookup failed, found no one or found several): the dialog
  // says so before anything goes, Remove still runs, and once it went the toast never claims everything that named them is gone.
  const start = activeSkin();
  const known = removalWords("Ola Nord", { mailKnown: true });
  ok(known.notice === "" && known.done.description === "Everything that named Ola Nord is gone, and they left the party.", `with their address: ${JSON.stringify(known)}`);
  const unknown = removalWords("Ola Nord", { mailKnown: false });
  ok(unknown.notice === "Their Boss Room answers can't be found without their sign-in address, so any they gave stay in your files.", `without it, the dialog says so: ${unknown.notice}`);
  ok(unknown.done.description === "Ola Nord left the party. What named them in your files is gone, except any Boss Room answers, which can't be found without their sign-in address.", `and the toast does not claim everything went: ${unknown.done.description}`);
  ok(unknown.action === "Remove" && unknown.done.title === "Crawler removed", "Remove still runs");
  runOnSkin(PLAIN);
  const plain = removalWords("Ola Nord", { mailKnown: false });
  ok(plain.notice === "Their work scenario answers can't be found without their sign-in address, so any they gave stay in your files." && plain.done.title === "Person removed", `in Plain's words: ${JSON.stringify(plain)}`);
  ok(leftoversWords().done.description === "Nothing in your files names anyone who has left the org.", "the leftovers toast in Plain's words");
  runOnSkin(start);
  const left = leftoversWords();
  ok(left.done.title === "Leftovers cleared" && left.action === "Clear" && left.nothing === "Nothing to clear.", `the leftovers dialog: ${JSON.stringify(left)}`);
}

/* ---------- Who leaves: a linked Crawler's stored sign-in address, else only a lookup that finds exactly them ---------- */
{
  const OLA_MAIL = "ola@contoso.com";
  const votes = (voter: string, ref: string) => ({ window: "w1", voter, picks: ["Analytical", "Input", "Learner"], want: null, most: null, least: null, ref, submitted: "2026-10-27T10:01:00Z", flags: { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false } });
  const seedVotes = () => {
    const d = createMemoryDrive();
    setDriveAdapter(d);
    d.files.set(SESSIONS_PATH, JSON.stringify({ version: 1, sessions: [{ id: "s1", roomKey: "r", room, group: { key: "", name: "Party", members: [] }, date: "2026-10-27", status: "closed", windows: [], loadouts: [votes(OLA_MAIL, "1"), votes("ola.norden@contoso.com", "2")], held: [], debrief: [], decisions: [], outcomes: [], overrides: { assign: {}, ignore: [] } }] }));
    return d;
  };
  const dir = (id: string, displayName: string, mail: string) => ({ id, displayName, givenName: "", mail, jobTitle: "", department: "", office: "" });
  let lookups = 0;
  const lookingUp = (answer: () => Promise<Resolution>) => (name: string) => (lookups++, void name, answer());
  const ola = { name: "Ola Nord", identity: { kind: "entra" as const, id: "u-ola", mail: OLA_MAIL } };

  for (const [what, answer] of [
    ["a lookup that would answer someone else", () => Promise.resolve<Resolution>({ status: "found", person: dir("u-x", "Ola Nord", "someone.else@contoso.com") })],
    ["a lookup that fails (Entra ID unreachable)", () => Promise.reject(new Error("down"))],
  ] as const) {
    lookups = 0;
    const who = await leaversOf(ola, lookingUp(answer));
    ok(JSON.stringify(who) === JSON.stringify({ names: ["Ola Nord"], mails: [OLA_MAIL] }) && lookups === 0, `linked, with ${what}: the stored address, no lookup made (${JSON.stringify(who)}, ${lookups} lookups)`);
  }
  seedVotes();
  const linkedWho = await leaversOf(ola, lookingUp(() => Promise.reject(new Error("down"))));
  ok((await planRemoval(linkedWho)).counts.votes === 1, "their Boss Room votes are counted by the stored address");
  await runRemoval(linkedWho);
  ok(!JSON.stringify((await fetchSessions())[0]).includes(OLA_MAIL), "and their answers go");
  ok(removalWords("Ola Nord", { mailKnown: linkedWho.mails.length > 0 }).notice === "", "Remove's words for a linked Crawler say everything goes, with no can't-be-found note");

  // Not linked: a looked-up address only when the person found has exactly their name, the rule Clear leftovers uses.
  const unlinked = { name: "Ola Nord" };
  const exact = await leaversOf(unlinked, lookingUp(() => Promise.resolve<Resolution>({ status: "found", person: dir("u-ola", "ola  NORD", OLA_MAIL) })));
  ok(exact.mails?.join() === OLA_MAIL, "not linked: an exact-name lookup's address is taken");
  const nearMiss = await leaversOf(unlinked, lookingUp(() => Promise.resolve<Resolution>({ status: "found", person: dir("u-on", "Ola Norden", "ola.norden@contoso.com") })));
  ok(nearMiss.mails?.length === 0 && nearMiss.names.join() === "Ola Nord", "not linked: a single near-miss result gives no address");
  seedVotes();
  ok((await planRemoval(nearMiss)).counts.votes === 0, "so the near-miss person's votes stay");
  for (const [what, answer] of [
    ["several people", () => Promise.resolve<Resolution>({ status: "ambiguous", candidates: 2 })],
    ["no one", () => Promise.resolve<Resolution>({ status: "not-found" })],
    ["a failed lookup", () => Promise.reject(new Error("down"))],
  ] as const) {
    ok((await leaversOf(unlinked, lookingUp(answer))).mails?.length === 0, `not linked, ${what}: names only`);
  }
  const elsewhere = await leaversOf({ name: "Ola Nord", identity: { kind: "elsewhere", source: "hr-system" } }, lookingUp(() => Promise.resolve<Resolution>({ status: "found", person: dir("u-ola", "Ola Nord", OLA_MAIL) })));
  ok(elsewhere.mails?.length === 0, "linked elsewhere: never matched to an Entra ID address");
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
  // Why lines other Crawlers wrote (ADR 0018): a former Crawler Clear leftovers already finds (off the roster, still named on a Quest) is
  // replaced with "[person]" in a staying Crawler's saved line, counted in the same line as Remove's. A line naming only people on the roster
  // is untouched, and an empty roster still clears nothing.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  const file = JSON.parse(d.files.get(SESSIONS_PATH)!);
  const reasons = { "1": { tags: ["people"], matches: true }, "2": { tags: ["customer"], matches: null } };
  file.sessions.push({ id: "s3", room, group: { key: "", name: "Party", members: ["José García", "Ama Mensah"] }, decisions: [], outcomes: [], loadouts: [], held: [], whyText: { "1": "Ask ola  NORD first", "2": "José García knows the account" }, reasons });
  d.files.set(SESSIONS_PATH, JSON.stringify(file));
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: [] }));
  const empty = snapshot(d);
  ok((await planLeftovers()).files.length === 0 && (await runLeftovers()).results.length === 0 && snapshot(d) === empty, "an empty roster clears nothing, saved why lines included");
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: roster.people.filter((p: { name: string }) => p.name !== "Ola Nord") }));
  const plan = await planLeftovers();
  ok(plan.counts.texts === 1 && removalLines(plan).includes("Their name in the text of 1 Boss Room session (the session stays)"), `the Session whose saved line names them is counted: ${JSON.stringify(removalLines(plan))}`);
  ok((await runLeftovers()).done, "cleared");
  const s3 = (await fetchSessions()).find((s) => s.id === "s3")!;
  ok(JSON.stringify(s3.whyText) === JSON.stringify({ "1": "Ask [person] first", "2": "José García knows the account" }), `rewritten, and a line naming only the Party is untouched: ${JSON.stringify(s3.whyText)}`);
  ok(JSON.stringify(s3.reasons) === JSON.stringify(reasons) && (await planLeftovers()).files.length === 0, "the reason tags stay, and nothing is left to clear");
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
  // A Loot box about the whole Party names no one: the words Gestalt writes for everyone are never read as someone who left.
  const d = await seed();
  const wide = ["everyone", "Party", "all", "Whole  Party", "THE PARTY"].map((about, i) => ({ id: `pw${i}`, about: i === 1 ? about : [about], kind: "insight", text: "For everyone" }));
  d.files.set(LOOT_PATH, JSON.stringify({ schemaVersion: 1, boxes: wide }));
  const plan = await planLeftovers();
  ok(plan.files.length === 0 && plan.who.names.length === 0, `Party-wide words are not names: nothing to clear: ${JSON.stringify(plan.who)} ${plan.files}`);
  await runLeftovers();
  ok(JSON.parse(d.files.get(LOOT_PATH)!).boxes.map((b: { id: string }) => b.id).join() === "pw0,pw1,pw2,pw3,pw4", "every Party-wide Loot box stays");
}
{
  // A roster entry with no themes yet (Gestalt may write the name first) is still on the roster: the roster file is shared with Gestalt, and
  // Clear leftovers reads every entry in it, not only the ones the app shows. What the dialog counts is what the run takes.
  const d = await seed();
  const roster = JSON.parse(d.files.get(ROSTER_PATH)!);
  d.files.set(ROSTER_PATH, JSON.stringify({ ...roster, people: [...roster.people, { name: "Kai Lee", sharedWithConsent: "2026-11-01", note: "themes pending" }], pairingHistory: [...roster.pairingHistory, { names: ["José García", "kai  lee"], date: "2026-11-02", status: "active" }] }));
  await savePlan({ ...emptyPlan("Kai Lee"), goal: "Get started", partner: "José García" });
  const before = snapshot(d);
  const plan = await planLeftovers();
  ok(plan.files.length === 0 && plan.who.names.length === 0, `an entry without themes is not someone who left: ${JSON.stringify(plan.who)} ${plan.files}`);
  ok((await runLeftovers()).results.length === 0 && snapshot(d) === before, "nothing is written");
  const raw = JSON.parse(d.files.get(ROSTER_PATH)!);
  ok(raw.people.some((p: { name: string }) => p.name === "Kai Lee") && raw.pairingHistory.length === 4, `their entry and Alliance stay in the file: ${raw.people.map((p: { name: string }) => p.name)}`);
  // Ola leaves the roster file: only Ola's records are leftovers; Kai's stay.
  d.files.set(ROSTER_PATH, JSON.stringify({ ...raw, people: raw.people.filter((p: { name: string }) => p.name !== "Ola Nord") }));
  const ola = await planLeftovers();
  ok(ola.who.names.every((n) => /ola\s+nord/i.test(n)) && ola.counts.alliances === 2, `only the one who left: ${JSON.stringify(ola.who)} ${JSON.stringify(ola.counts)}`);
  const run = await runLeftovers();
  ok(run.done && JSON.stringify(run.results.map((r) => r.counts)) === JSON.stringify(ola.files.map((f) => ola.byFile[f])), `the run takes what the dialog counted: ${JSON.stringify(run.results)}`);
  ok(JSON.parse(d.files.get(ROSTER_PATH)!).people.some((p: { name: string }) => p.name === "Kai Lee") && (await fetchPlans()).some((p) => p.person === "Kai Lee"), "Kai's entry and Quest are still there");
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
  ok(!run.done && leftoversFailure(run) === "Couldn't update your quests and party roster in OneDrive. Clear leftovers again to finish.", `a failed file is named: ${leftoversFailure(run)}`);
  setDriveAdapter(d);
  const second = await runLeftovers();
  ok(second.done && (await planLeftovers()).files.length === 0, "clearing again finishes");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
