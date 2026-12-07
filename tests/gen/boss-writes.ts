// Boss Rooms writes without the hook, on the in-memory drive and fake SharePoint calls: deleting Sessions
// everywhere (OneDrive, the shared Bestiary list, the vote list), Forms numbers left for the manager, posting
// totals to the shared Bestiary once, and the optimistic Session list.
// Runs under every Skin.
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { deleteRoomEverywhere, deleteSessionsEverywhere, formsResponsesToDelete, saveTotals, withSession, type SharedLists } from "@/lib/boss-writes";
import { EMPTY_BOSS, fetchRoomsFile, fetchSessions, fetchTotals, saveSession, writeTotals, ROOMS_PATH, type BossSettings } from "@/lib/boss-store";
import type { Session, TotalsRow } from "@/lib/boss-types";
import type { VoteConnectors } from "@/lib/vote-source";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const ref = (r: string) => ({ ref: r }) as never;
const session = (id: string, o: Partial<Session> = {}): Session =>
  ({ id, room: { key: "r1" }, totalsKey: `t-${id}`, source: "forms", loadouts: [], held: [], decisions: [], outcomes: [], moves: [], windows: [], cursor: 0, ...o }) as unknown as Session;
const row = (key: string) => ({ key, roomKey: "r1" }) as unknown as TotalsRow;
const fakeLists = (o: { addIds?: number[]; failAdd?: boolean } = {}) => {
  const calls: string[] = [];
  const lists: SharedLists = {
    deleteItems: async (site, list, refs) => { calls.push(`delete ${site}/${list} ${refs.join(",")}`); },
    addRows: async (site, list, rows, party) => { if (o.failAdd) throw new Error("SharePoint said no"); calls.push(`add ${site}/${list} ${rows.length} for ${party}`); return o.addIds ?? []; },
  };
  // The vote source's connector calls: only the vote list's delete is used here.
  const never = async (): Promise<never> => { throw new Error("not read while deleting"); };
  const votes: VoteConnectors = { formsResponse: never, excelRows: never, listItems: never, deleteListItems: async (site, list, refs) => { calls.push(`delete ${site}/${list} ${refs.join(",")}`); return refs.length; } };
  return { calls, lists, votes };
};
const SHARED = { site: "https://contoso.sharepoint.com/sites/b", list: "Bestiary", party: "Night Shift" };
const VOTE_LIST = { kind: "list" as const, site: "https://contoso.sharepoint.com/sites/v", list: "Loadouts", confirmed: [] };

/* ---------- Forms responses the manager deletes in Forms ---------- */
{
  const a = session("a", { loadouts: [ref("12"), ref("3")], held: [ref("12"), ref("x")] });
  const b = session("b", { loadouts: [ref("7"), ref("0"), ref("-2"), ref("1.5")] });
  const l = session("l", { source: "list", loadouts: [ref("99")] });
  ok(formsResponsesToDelete([a, b, l]).join() === "3,7,12", "Forms numbers: whole, positive, no repeats, in order, never a list Session's");
  ok(formsResponsesToDelete([]).length === 0, "no Sessions: nothing to delete");
}

/* ---------- Deleting Sessions everywhere ---------- */
const seed = async () => {
  const d = createMemoryDrive();
  setDriveAdapter(d);
  await saveSession(session("keep"));
  await saveSession(session("a", { sharedRow: "4,5", loadouts: [ref("21")] }));
  await saveSession(session("b", { source: "list", loadouts: [ref("31"), ref("32")], held: [ref("32"), ref("33")] }));
  await writeTotals("t-a", [row("t-a"), row("t-a:1")]);
  await writeTotals("t-keep", [row("t-keep")]);
  return d;
};
{
  await seed();
  const { calls, lists, votes } = fakeLists();
  const boss: BossSettings = { ...EMPTY_BOSS, shared: SHARED, source: VOTE_LIST };
  const gone = (await fetchSessions()).filter((s) => s.id !== "keep");
  await deleteSessionsEverywhere(gone, boss, lists, votes);
  ok(calls[0] === `delete ${SHARED.site}/Bestiary 4,5`, `shared Bestiary rows deleted first: ${calls}`);
  ok(calls[1] === `delete ${VOTE_LIST.site}/Loadouts 31,32,33`, `the list Session's votes deleted from the vote list, once each: ${calls}`);
  ok((await fetchSessions()).map((s) => s.id).join() === "keep", "Sessions gone from OneDrive");
  ok((await fetchTotals()).map((r) => r.key).join() === "t-keep", "their totals gone, every move's row");
}
{
  await seed();
  const { calls, lists, votes } = fakeLists();
  await deleteSessionsEverywhere((await fetchSessions()).filter((s) => s.id === "b"), { ...EMPTY_BOSS, source: { kind: "forms" } as never }, lists, votes);
  ok(calls.length === 0, "not shared and the source isn't a list: no SharePoint calls");
  ok((await fetchSessions()).length === 2, "the Session still goes from OneDrive");
}
{
  await seed();
  const { calls, lists, votes } = fakeLists();
  await deleteSessionsEverywhere((await fetchSessions()).filter((s) => s.id === "keep"), { ...EMPTY_BOSS, shared: SHARED, source: VOTE_LIST }, lists, votes);
  ok(calls.length === 0, "a Session never shared, from Forms: nothing on SharePoint");
}
{
  await seed();
  const lists: SharedLists = { deleteItems: async () => { throw new Error("list gone"); }, addRows: async () => [] };
  let threw = false;
  try { await deleteSessionsEverywhere((await fetchSessions()).filter((s) => s.id === "a"), { ...EMPTY_BOSS, shared: SHARED }, lists); } catch { threw = true; }
  ok(threw && (await fetchSessions()).length === 3, "a SharePoint failure stops before anything leaves OneDrive");
}

/* ---------- Deleting a room ---------- */
{
  const d = await seed();
  d.files.set(ROOMS_PATH, JSON.stringify({ version: 1, rooms: [{ key: "r1", title: "Escalation" }, { key: "r2", title: "Other" }], starter: {}, raidTrees: {} }));
  const { lists } = fakeLists();
  await deleteRoomEverywhere({ key: "r1", sessions: (await fetchSessions()).filter((s) => s.id === "a") }, EMPTY_BOSS, lists);
  ok((await fetchRoomsFile()).rooms.map((r) => r.key).join() === "r2" && (await fetchSessions()).length === 2, "the room and its Sessions go");
  await deleteRoomEverywhere({ key: "r2", sessions: [] }, EMPTY_BOSS, lists);
  ok((await fetchRoomsFile()).rooms.length === 0 && (await fetchSessions()).length === 2, "a room never played: only the room goes");
}

/* ---------- Totals and the shared Bestiary ---------- */
{
  await seed();
  const { calls, lists } = fakeLists({ addIds: [41, 42] });
  const a = (await fetchSessions()).find((s) => s.id === "a")!;
  const rows = [row("t-new"), row("t-new:1")];
  const unshared = { ...a, sharedRow: undefined } as Session;
  ok(!(await saveTotals({ key: "t-new", rows, session: unshared }, EMPTY_BOSS, lists)) && calls.length === 0, "not opted in: totals saved, nothing posted");
  ok((await fetchTotals()).some((r) => r.key === "t-new:1"), "totals written to OneDrive");

  const boss = { ...EMPTY_BOSS, shared: SHARED };
  ok(!(await saveTotals({ key: "t-new", rows }, boss, lists)) && calls.length === 0, "no Session given: nothing posted");
  ok(!(await saveTotals({ key: "t-new", rows: [], session: unshared }, boss, lists)) && calls.length === 0, "no rows: nothing posted");
  ok(!(await saveTotals({ key: "t-new", rows, session: a }, boss, lists)) && calls.length === 0, "already posted: never twice");

  await saveSession(unshared);
  ok(await saveTotals({ key: "t-new", rows, session: unshared }, boss, lists), "opted in: posted");
  ok(calls.join() === `add ${SHARED.site}/Bestiary 2 for Night Shift`, `totals posted under the Party's shared name: ${calls}`);
  ok((await fetchSessions()).find((s) => s.id === "a")?.sharedRow === "41,42", "the posted row ids are kept on the Session");
}
{
  await seed();
  const s = { ...session("z"), sharedRow: undefined } as Session;
  await saveSession(s);
  ok(!(await saveTotals({ key: "t-z", rows: [row("t-z")], session: s }, { ...EMPTY_BOSS, shared: SHARED }, fakeLists({ addIds: [] }).lists)), "the list returned no ids: not marked as posted");
  ok((await fetchSessions()).find((x) => x.id === "z")?.sharedRow === undefined, "no ids: nothing kept");
  let threw = false;
  try { await saveTotals({ key: "t-z", rows: [row("t-z")], session: s }, { ...EMPTY_BOSS, shared: SHARED }, fakeLists({ failAdd: true }).lists); } catch { threw = true; }
  ok(threw && (await fetchTotals()).some((r) => r.key === "t-z"), "posting fails: the error surfaces, the totals are still on OneDrive");
}

/* ---------- The Session list shown before the save lands ---------- */
{
  const a = session("a"), b = session("b");
  ok(withSession(undefined, a).map((s) => s.id).join() === "a", "first Session");
  ok(withSession([b], a).map((s) => s.id).join() === "a,b", "a new Session goes first");
  const changed = { ...a, cursor: 9 } as Session;
  const list = withSession([b, a], changed);
  ok(list.map((s) => s.id).join() === "b,a" && list[1]!.cursor === 9, "a saved Session is replaced in place");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
