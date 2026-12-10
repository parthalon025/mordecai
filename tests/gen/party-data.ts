// Party-file writes behind the data hooks, on the in-memory drive: what each write leaves in the files,
// the achievement it earns, and when the rulebook check starts. A Crawler's removal is close-out's (tests/gen/close-out.ts).
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { partyWrites, createRulebookSync, createMatchOnRead } from "@/lib/party-data";
import type { DirectoryPerson, Resolution } from "@/lib/directory";
import { useFun } from "@/lib/fun";
import { fetchNotes } from "@/lib/manager-notes";
import { fetchRoster, ROSTER_PATH } from "@/lib/roster";
import { linkIdentity } from "@/lib/roster-write";
import { fetchPlans, emptyPlan } from "@/lib/development";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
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

/* ---------- Who each Crawler is in Entra ID: the stored identity ---------- */
{
  const d = fresh();
  const entra = { source: "entra-id", id: "u-ama", mail: "ama.mensah@contoso.com" };
  d.files.set(
    ROSTER_PATH,
    JSON.stringify({
      people: [
        { name: "Ama Mensah", themes, identity: entra, gestaltNote: "kept" },
        { name: "Bo Li", themes },
        { name: "Cy Ng", themes, identity: { source: "entra-id", id: "u-cy" } },
        { name: "Dee Roe", themes, identity: { source: "hr-system", employee: "E-7" } },
        { name: "Eve Poe", themes, identity: "u-eve" },
      ],
      pairingHistory: [],
    }),
  );
  const people = (await fetchRoster()).people;
  const by = (n: string) => people.find((p) => p.name === n)!;
  ok(JSON.stringify(by("Ama Mensah").identity) === JSON.stringify({ kind: "entra", id: "u-ama", mail: "ama.mensah@contoso.com" }), `an entra-id identity is read as linked: ${JSON.stringify(by("Ama Mensah").identity)}`);
  ok(by("Bo Li").identity === undefined, "no identity: not linked");
  ok(by("Cy Ng").identity === undefined, "an entra-id identity without its address: not linked");
  ok(by("Eve Poe").identity === undefined, "an identity that isn't an object: not linked");
  ok(JSON.stringify(by("Dee Roe").identity) === JSON.stringify({ kind: "elsewhere", source: "hr-system" }), `an unknown source is read as linked elsewhere: ${JSON.stringify(by("Dee Roe").identity)}`);

  const raw = () => JSON.parse(d.files.get(ROSTER_PATH)!).people as Record<string, unknown>[];
  const entry = (n: string) => raw().find((p) => p.name === n)!;
  const bo = { source: "entra-id" as const, id: "u-bo", mail: "bo.li@contoso.com" };
  ok((await linkIdentity("  bo LI ", bo)) === "linked", "the link write stores an identity on the one entry with that name");
  ok(JSON.stringify(entry("Bo Li").identity) === JSON.stringify(bo) && Array.isArray(entry("Bo Li").themes) && entry("Bo Li").name === "Bo Li", "it keeps every other field and the roster spelling");
  ok(entry("Ama Mensah").gestaltNote === "kept" && raw().length === 5, "other entries are untouched");
  const before = d.files.get(ROSTER_PATH);
  ok((await linkIdentity("Ama Mensah", { ...bo, id: "u-other" })) === "already-linked" && d.files.get(ROSTER_PATH) === before, "an identity is never overwritten, and nothing is written");
  ok((await linkIdentity("Cy Ng", { source: "entra-id", id: "u-ama", mail: "x@contoso.com" })) === "taken" && d.files.get(ROSTER_PATH) === before, "an Entra ID another entry holds is refused, and nothing is written");
  ok((await linkIdentity("Dee Roe", { source: "entra-id", id: "u-dee", mail: "dee@contoso.com" })) === "already-linked", "an entry with an unknown source is left alone");
  ok(JSON.stringify(entry("Dee Roe").identity) === JSON.stringify({ source: "hr-system", employee: "E-7" }), "an unknown source is kept exactly as written");
  ok((await linkIdentity("Nobody Here", { source: "entra-id", id: "u-x", mail: "x@contoso.com" })) === "not-found" && d.files.get(ROSTER_PATH) === before, "no entry with that name: nothing written");
  ok((await linkIdentity("Cy Ng", { source: "entra-id", id: "u-cy", mail: "cy.ng@contoso.com" })) === "linked", "an incomplete entra-id identity reads as not linked, so a link completes it");

  await partyWrites.upsertProfile({ name: "Ama Mensah", themes, dominant: [], consentDate: "2026-10-03" });
  ok(JSON.stringify(entry("Ama Mensah").identity) === JSON.stringify(entra) && entry("Ama Mensah").sharedWithConsent === "2026-10-03", "saving a Profile over a linked entry keeps the identity");
  await partyWrites.upsertProfile({ name: "Ama Mensah", themes, dominant: [], consentDate: "", identity: { source: "entra-id", id: "u-new", mail: "new@contoso.com" } });
  ok(JSON.stringify(entry("Ama Mensah").identity) === JSON.stringify(entra), "a save never replaces a stored identity");
  await partyWrites.upsertProfile({ name: "Fay Wu", themes, dominant: [], consentDate: "", identity: { source: "entra-id", id: "u-fay", mail: "fay.wu@contoso.com" } });
  ok(JSON.stringify(entry("Fay Wu").identity) === JSON.stringify({ source: "entra-id", id: "u-fay", mail: "fay.wu@contoso.com" }), "a new Profile is saved with its identity");
  await partyWrites.upsertProfile({ name: "Gil Tan", themes, dominant: [], consentDate: "" });
  ok(!("identity" in entry("Gil Tan")), "a save without an identity writes no identity field");
}

/* ---------- The match on read: Crawlers saved before names came from Entra ID ---------- */
{
  const d = fresh();
  d.files.set(ROSTER_PATH, JSON.stringify({ people: ["Ama Mensah", "Bo Li", "Cy Ng", "Dee Roe"].map((name) => ({ name, themes })), pairingHistory: [] }));
  const dir = (id: string, displayName: string): DirectoryPerson => ({ id, displayName, givenName: "", mail: `${id}@contoso.com`, jobTitle: "", department: "", office: "" });
  const resolved = new Map<string, Resolution | undefined>([
    ["Ama Mensah", { status: "found", person: dir("ama", "Ama Mensah") }],
    ["Bo Li", { status: "ambiguous", candidates: 2 }],
    ["Cy Ng", { status: "not-found" }],
    ["Dee Roe", undefined],
  ]);
  const identities = () => Object.fromEntries((JSON.parse(d.files.get(ROSTER_PATH)!).people as { name: string; identity?: { id: string } }[]).map((p) => [p.name, p.identity?.id ?? ""]));
  let writes = 0;
  const due = createMatchOnRead((name, identity) => (writes++, linkIdentity(name, identity)));
  const read = async () => ({ rosterLoaded: true, settled: true, people: (await fetchRoster()).people, resolved });
  ok((await due({ ...(await read()), rosterLoaded: false })).length === 0 && writes === 0, "roster still loading: wait");
  ok((await due({ ...(await read()), settled: false })).length === 0 && writes === 0, "a name lookup still running: wait, so two Crawlers matching one person are seen together");
  const first = await due(await read());
  ok(first.map((l) => l.name).join() === "Ama Mensah" && writes === 1, `one exact match is written, once: ${JSON.stringify(first)}`);
  ok(JSON.stringify(identities()) === JSON.stringify({ "Ama Mensah": "ama", "Bo Li": "", "Cy Ng": "", "Dee Roe": "" }), "no match or several: nothing written, nobody renamed or deleted");
  ok((await due(await read())).length === 0 && writes === 1, "a later read in the same app load writes nothing more");
  // Dee's lookup answers later in the load: she is tried then, once.
  resolved.set("Dee Roe", { status: "found", person: dir("dee", "Dee Roe") });
  ok((await due(await read())).map((l) => l.name).join() === "Dee Roe" && writes === 2 && identities()["Dee Roe"] === "dee", "a Crawler whose lookup answers later is tried then");
  // Bo is tried once this load even if a later answer would match: the next load tries again.
  resolved.set("Bo Li", { status: "found", person: dir("bo", "Bo Li") });
  ok((await due(await read())).length === 0 && writes === 2, "a Crawler already tried is not tried again until the next load");
  const nextLoad = createMatchOnRead(linkIdentity);
  ok((await nextLoad(await read())).map((l) => l.name).join() === "Bo Li" && identities()["Bo Li"] === "bo", "the next load tries them again");

  // A failed write is swallowed, logged without the name, and tried again on a later load.
  const e = fresh();
  e.files.set(ROSTER_PATH, JSON.stringify({ people: [{ name: "Ama Mensah", themes }], pairingHistory: [] }));
  e.failures.set(ROSTER_PATH, { status: 503 });
  const one = new Map<string, Resolution | undefined>([["Ama Mensah", { status: "found", person: dir("ama", "Ama Mensah") }]]);
  const people = [{ name: "Ama Mensah", themes, dominantDomains: [], consentDate: "" }];
  const logged: string[] = [];
  const warn = console.warn;
  console.warn = (...a: unknown[]) => void logged.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
  const failing = createMatchOnRead(linkIdentity);
  let threw = false;
  const tried = await failing({ rosterLoaded: true, settled: true, people, resolved: one }).catch(() => ((threw = true), []));
  console.warn = warn;
  ok(!threw && tried.length === 0, "a failed write is swallowed");
  ok(logged.length > 0 && logged.every((l) => !/Ama|Mensah/.test(l)), `the failure is logged without the name: ${JSON.stringify(logged)}`);
  e.failures.delete(ROSTER_PATH);
  ok((await createMatchOnRead(linkIdentity)({ rosterLoaded: true, settled: true, people, resolved: one })).length === 1, "and tried again on a later load");

  // The match on read writes in the background; the Manager's own roster write at the same moment must not undo it, nor it theirs.
  const f = fresh();
  f.files.set(ROSTER_PATH, JSON.stringify({ people: [{ name: "Ama Mensah", themes }, { name: "Bo Li", themes }], pairingHistory: [{ names: ["Ama Mensah", "Bo Li"], date: "2026-11-01" }] }));
  await Promise.all([
    createMatchOnRead(linkIdentity)({ rosterLoaded: true, settled: true, people, resolved: one }),
    partyWrites.alliance({ ref: { names: ["Ama Mensah", "Bo Li"], date: "2026-11-01" }, patch: { checkIn: "2026-12-01" } }),
  ]);
  const both = JSON.parse(f.files.get(ROSTER_PATH)!);
  ok(both.people[0].identity?.id === "ama" && both.pairingHistory[0].checkIn === "2026-12-01", `a link and a write at the same moment both land: ${JSON.stringify({ identity: both.people[0].identity, alliance: both.pairingHistory[0] })}`);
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
