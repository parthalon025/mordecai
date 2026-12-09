// Drive module (memory adapter) and the features that keep Party files through it.
import { createMemoryDrive, setDriveAdapter, readJson, mutateJson, writeText, mutateFile, readFile, deleteFile, lookupFile } from "@/lib/drive";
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

/* ---------- Drive interface ---------- */
{
  const d = createMemoryDrive({ "/F/a.json": { n: 1 } });
  setDriveAdapter(d);
  ok((await readJson("/F/missing.json", { fb: true })).fb === true, "missing file reads as the fallback");
  ok((await readJson<{ n: number }>("/F/a.json", { n: 0 })).n === 1, "read existing JSON");
  d.files.set("/F/b64.json", btoa(JSON.stringify({ n: 2 })));
  ok((await readJson<{ n: number }>("/F/b64.json", { n: 0 })).n === 2, "read base64 payload");
  d.files.set("/F/bad.json", "{oops");
  const restore = quiet();
  await throwsWith(readJson("/F/bad.json", {}), (e) => e instanceof Error && e.message === "A saved file could not be read.", "unreadable file message");
  d.failures.set("/F/a.json", { status: 500, message: "boom" });
  await throwsWith(readJson("/F/a.json", {}), (e) => (e as { status: number }).status === 500, "non-404 read error is thrown as-is");
  await throwsWith(mutateJson("/F/a.json", {}, (x) => x), (e) => (e as { status: number }).status === 500, "lookup error stops a write");
  restore();
  d.failures.clear();

  await mutateJson<{ list: number[] }>("/F/new.json", { list: [] }, (c) => ({ list: [...c.list, 1] }));
  ok(JSON.parse(d.files.get("/F/new.json")!).list.join() === "1", "mutate creates a missing file from the fallback");
  ok(d.files.get("/F/new.json")!.includes("\n  "), "mutate writes pretty JSON");
  await mutateJson<{ list: number[] }>("/F/new.json", { list: [] }, (c) => ({ list: [...c.list, 2] }));
  ok(JSON.parse(d.files.get("/F/new.json")!).list.join() === "1,2", "mutate re-reads the latest copy");

  // Someone else saves between our reads: the next change starts from their copy, nothing lost.
  await mutateJson<{ list: number[] }>("/F/new.json", { list: [] }, (c) => { d.files.set("/F/new.json", JSON.stringify({ list: [...c.list, 99] })); return { list: [...c.list, 3] }; });
  await mutateJson<{ list: number[] }>("/F/new.json", { list: [] }, (c) => ({ list: [...c.list, 4] }));
  ok(JSON.parse(d.files.get("/F/new.json")!).list.join() === "1,2,3,4", `last writer wins, then later edits build on it: ${d.files.get("/F/new.json")}`);

  // Create conflict: the file appears between lookup and create; one retry builds on their copy as an update.
  d.beforeWrite = () => d.files.set("/F/race.json", JSON.stringify({ theirs: 1 }));
  await mutateJson<Record<string, number>>("/F/race.json", {}, (c) => ({ ...c, mine: 1 }));
  ok(d.files.get("/F/race.json") === JSON.stringify({ theirs: 1, mine: 1 }, null, 2), `create conflict retries as update on their copy: ${d.files.get("/F/race.json")}`);

  d.beforeWrite = () => d.files.set("/F/race.md", "theirs");
  await writeText("/F/race.md", "mine");
  ok(d.files.get("/F/race.md") === "mine", "writeText create conflict retries as update");

  // A conflict that persists (the file vanishes again) surfaces after the one retry.
  d.failures.set("/F/stuck.json", { status: 409, message: "nameAlreadyExists" });
  const r2 = quiet();
  await throwsWith(mutateJson("/F/stuck.json", {}, () => ({ mine: 1 })), (e) => (e as { status: number }).status === 409, "a lasting conflict surfaces");
  r2();
  d.failures.delete("/F/stuck.json");

  let threw = false;
  try { await mutateJson("/F/new.json", { list: [] }, () => { throw new Error("nope"); }); } catch { threw = true; }
  ok(threw && JSON.parse(d.files.get("/F/new.json")!).list.length === 4, "a throwing change writes nothing");

  await writeText("/F/notes.md", "# hi");
  await writeText("/F/notes.md", "# hello");
  ok(d.files.get("/F/notes.md") === "# hello", "writeText creates then replaces");
  ok((await readFile("/F/notes.md")).data === "# hello", "readFile returns the raw payload");
  ok((await lookupFile("/F/notes.md")).data?.Id !== undefined, "lookupFile finds the id");
  await deleteFile("/F/notes.md");
  await deleteFile("/F/notes.md");
  ok(!d.files.has("/F/notes.md"), "deleteFile removes, and a second delete is a no-op");

  let seen: unknown = "unset";
  await mutateFile("/F/raw.txt", (raw) => { seen = raw; return "x"; });
  ok(seen === undefined && d.files.get("/F/raw.txt") === "x", "mutateFile passes undefined for a new file");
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
  await throwsWith(upsertProfile("X", themes, [], ""), (e) => (e as { status: number }).status === 400, "roster write: message-only not-found still throws");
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
