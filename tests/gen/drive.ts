// The Drive Module's Files contract (the base caller, spec #94) and the features that keep Party files through it.
import { createMemoryDrive, createMemorySharePoint, setDriveAdapter, setSharePointAdapter, writeText, readSharePointFile, writeSharePointFile } from "@/lib/drive";
import { createFiles } from "@/lib/files-cmr";
import { isDeepStrictEqual } from "node:util";
import { filesContract, versionedMemoryFiles, type FilesHarness } from "./lib/files-contract";
import { fetchPlans, savePlan, emptyPlan } from "@/lib/development";
import { fetchGuilds, createGuild, setGuildMember, deleteGuild, GUILDS_PATH } from "@/lib/guilds";
import { fetchSessions, saveSession, patchSession, deleteSessions, writeTotals, fetchTotals, SESSIONS_PATH } from "@/lib/boss-store";
import { fetchRoster, ROSTER_PATH } from "@/lib/roster";
import { upsertProfile, recordPairing, removeFromRoster, updateAlliance } from "@/lib/roster-write";
import { syncRulebook } from "@/lib/rulebook-sync";
import { RULEBOOK_PATH } from "@/lib/rulebook";
import { runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { skinById } from "./lib/skin";
import type { Session } from "@/lib/boss-types";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const throwsWith = async (p: Promise<unknown>, test: (e: unknown) => boolean, what: string) => {
  try { await p; ok(false, `${what} (no error)`); } catch (e) { ok(test(e), `${what} (${JSON.stringify(e instanceof Error ? e.message : e)})`); }
};
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

/* ---------- The Files contract ---------- */
// The base caller: the Microsoft 365 route's CMR Files Adapter over the memory drive and the memory SharePoint library, the
// record of connector calls the logic suites run on. The versioned Adapter runs the cases only a version check reaches.
function memoryFiles(): FilesHarness {
  const d = createMemoryDrive();
  const sp = createMemorySharePoint();
  return {
    files: createFiles(d, sp),
    save: (path, text) => void d.files.set(path, text),
    drop: (path) => void d.files.delete(path),
    stored: (path) => d.files.get(path),
    beforeNextWrite: (run) => { d.beforeWrite = run; },
    saveSharePoint: (site, path, text) => void sp.files.set(`${site}|${path}`, text),
    storedSharePoint: (site, path) => sp.files.get(`${site}|${path}`),
  };
}
await filesContract("CMR over the memory drive", memoryFiles, { versionedWrites: false }, ok);
await filesContract("a versioned Adapter", versionedMemoryFiles, { versionedWrites: true }, ok);

/* ---------- The memory doubles log their connector calls ---------- */
{
  const d = createMemoryDrive({ "/F/notes.md": "# hi" });
  const sp = createMemorySharePoint();
  setDriveAdapter(d);
  setSharePointAdapter(sp);
  await writeText("/F/notes.md", "# hello");
  await writeText("/F/new.md", "# new");
  ok(isDeepStrictEqual(d.calls, [["lookup", ["/F/notes.md"]], ["update", ["id:/F/notes.md", "# hello"]], ["lookup", ["/F/new.md"]], ["create", ["/F", "new.md", "# new"]]]), `the memory drive logs each call in order: ${JSON.stringify(d.calls)}`);
  await writeSharePointFile("https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", "{}");
  await readSharePointFile("https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json");
  ok(isDeepStrictEqual(sp.calls, [["writeByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", "{}"]], ["readByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]]]), `the memory SharePoint library logs each call in order: ${JSON.stringify(sp.calls)}`);
  setSharePointAdapter(createMemorySharePoint());
}

/* ---------- Quests ---------- */
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  ok((await fetchPlans()).length === 0, "no Quests file reads as none");
  const p = { ...emptyPlan("Zoë Nguyễn"), goal: "Lead the kickoff" };
  await savePlan(p);
  await savePlan({ ...emptyPlan("Ama Mensah"), goal: "Pair up" });
  await savePlan({ ...p, goal: "Lead two kickoffs" });
  const plans = await fetchPlans();
  ok(plans.length === 2 && plans[0].person === "Ama Mensah", "plans sorted by person, one per person");
  ok(plans.find((x) => x.person === "Zoë Nguyễn")?.goal === "Lead two kickoffs", "saving a plan replaces that person's");
  const restore = quiet();
  d.files.set("/Team Strengths Tracker/development-plans.json", JSON.stringify({ nope: 1 }));
  await throwsWith(fetchPlans(), (e) => e instanceof Error && e.message === "The Quests file is not in the expected format.", "Quests format error");
  restore();
}

/* ---------- Roster ---------- */
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  ok((await fetchRoster()).people.length === 0, "no roster reads as an empty Party");
  const themes = [{ rank: 1, theme: "Empathy", domain: "Relationship Building" as const }];
  await upsertProfile("José García", themes, ["Relationship Building"], "2026-10-01");
  await upsertProfile("Ola", themes, ["Relationship Building"], "2026-10-01");
  await recordPairing("José García", "Ola", "2026-10-02");
  await removeFromRoster(["ola"]);
  const raw = JSON.parse(d.files.get(ROSTER_PATH)!);
  ok(raw.schemaVersion === 1 && /Z$/.test(raw.lastUpdatedUtc), "roster keeps Gestalt's header fields");
  ok(raw.people.length === 1 && raw.pairingHistory.length === 0, "removing a Crawler takes their Profile and the Alliances that name them (ADR 0013)");
  ok((await fetchRoster()).people[0]?.name === "José García", "roster round-trips");
  // Gestalt shares the roster (ADR 0001): an edit merges, and alliances never touch people.
  {
    const r = JSON.parse(d.files.get(ROSTER_PATH)!);
    r.people[0].gestaltNote = { keep: "me" };
    d.files.set(ROSTER_PATH, JSON.stringify(r));
    await upsertProfile("josé garcía", themes, ["Influencing"], "2026-11-01");
    const after = JSON.parse(d.files.get(ROSTER_PATH)!);
    ok(after.people.length === 1 && after.people[0].gestaltNote?.keep === "me", "editing a profile keeps fields the app didn't set");
    ok(after.people[0].sharedWithConsent === "2026-11-01" && after.people[0].dominantDomain === "Influencing", "editing a profile updates the fields it sets");
    const peopleBefore = JSON.stringify(after.people);
    await recordPairing("José García", "Ola", "2026-11-02");
    await updateAlliance({ names: ["José García", "Ola"], date: "2026-11-02" }, { status: "ended", endedOn: "2026-11-03" });
    ok(JSON.stringify(JSON.parse(d.files.get(ROSTER_PATH)!).people) === peopleBefore, "recording or updating an Alliance leaves every person entry unchanged");
  }
  // Only a 404 status means "no roster yet" for the roster files.
  d.failures.set(ROSTER_PATH, { status: 400, message: "not found-ish" });
  const restore = quiet();
  d.calls.length = 0;
  await throwsWith(upsertProfile("X", themes, [], ""), (e) => (e as { status: number }).status === 400, "roster write: message-only not-found still throws");
  ok(!d.calls.some(([operation]) => operation === "create" || operation === "update"), `roster write: a message-only not-found is thrown before any write (${JSON.stringify(d.calls)})`);
  await throwsWith(fetchRoster(), (e) => (e as { status: number }).status === 400, "roster read: message-only not-found still throws");
  restore();
}

/* ---------- Guilds ---------- */
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  ok((await fetchGuilds()).guilds.length === 0, "no guilds file reads as none");
  const id = await createGuild("Night Shift", ["Ng"], "2026-10-28");
  await setGuildMember(id, "D'Angelo", true);
  await throwsWith(createGuild("night shift ", [], "2026-10-28"), (e) => e instanceof Error && /already exists/.test(e.message), "duplicate guild name");
  const g = (await fetchGuilds()).guilds;
  ok(g.length === 1 && g[0].members.join() === "Ng,D'Angelo", "guild members saved");
  await deleteGuild(id);
  ok((await fetchGuilds()).guilds.length === 0 && d.files.has(GUILDS_PATH), "guild deleted");
}

/* ---------- Boss Rooms store ---------- */
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  const s = (id: string) => ({ id, room: { key: "r" }, held: [], loadouts: [], decisions: [], outcomes: [], moves: [], windows: [], cursor: 0 }) as unknown as Session;
  await saveSession(s("a"));
  await saveSession(s("b"));
  await patchSession("a", { cursor: 7 });
  let list = await fetchSessions();
  ok(list.length === 2 && list[0].id === "b" && list.find((x) => x.id === "a")?.cursor === 7, "sessions: newest first, patch merges");
  await deleteSessions(["a"]);
  list = await fetchSessions();
  ok(list.length === 1 && list[0].id === "b", "session deleted");
  ok(d.files.has(SESSIONS_PATH), "sessions file written");
  await writeTotals("k", [{ key: "k" } as never, { key: "k:1" } as never]);
  await writeTotals("k", [{ key: "k" } as never]);
  ok((await fetchTotals()).length === 1, "totals replace a session's rows");
}

/* ---------- Rulebook sync ---------- */
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  ok((await syncRulebook()) === "written" && d.files.has(RULEBOOK_PATH), "rulebook written when missing");
  ok((await syncRulebook()) === "current", "rulebook current afterwards");
  d.failures.set(RULEBOOK_PATH, { status: 500 });
  const restore = quiet();
  ok((await syncRulebook()) === "failed", "rulebook sync fails quietly");
  restore();
}
{
  // Written in the Manager's Skin: a switch makes the saved copy out of date, and the next sync rewrites it.
  const d = createMemoryDrive();
  setDriveAdapter(d);
  const saved = () => String(d.files.get(RULEBOOK_PATH) ?? "");
  await syncRulebook();
  ok(saved().includes("keeps a Dungeon Crawler Carl / D&D voice"), "the rulebook is saved in Dungeon's words");
  runOnSkin(PLAIN);
  ok((await syncRulebook()) === "written" && saved().includes("in plain, everyday words") && !saved().includes("dungeon-crawl"), "after a switch to Plain, it is saved again in Plain's words");
  ok((await syncRulebook()) === "current", "and is current in Plain");
  runOnSkin(skinById("dungeon"));
  ok((await syncRulebook()) === "written" && saved().includes("keeps a Dungeon Crawler Carl / D&D voice"), "back on Dungeon, saved in Dungeon's words again");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
