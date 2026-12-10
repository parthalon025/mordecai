import { mutateJson } from "@/lib/drive";
import { localToday } from "@/lib/day";
import { ROOMS_PATH, fetchRoomsFile, readRoomsFile, type RoomsFile } from "@/lib/boss-store";
import { commitEdit, commitImport, commitLock, importRaid, lockTree, roomFromTree, type RaidTree } from "@/lib/raid-tree";
import type { Room } from "@/lib/boss-types";
import EXAMPLE_RAID from "@/lib/raid-example.json";

// Raid tree versions, kept in the Boss Room library file next to the rooms
// (no names). Every version stays so Sessions played on it stay comparable.

/** Every version of a room's tree, oldest first (a v1.5.0 plan reads as version 1). */
export async function fetchRaidTrees(roomKey: string): Promise<RaidTree[]> {
  return (await fetchRoomsFile()).raidTrees[roomKey] ?? [];
}

function change(roomKey: string, fn: (history: RaidTree[]) => RaidTree[]): Promise<RaidTree[]> {
  let next: RaidTree[] = [];
  return mutateJson<unknown>(ROOMS_PATH, {}, (cur) => {
    const f = readRoomsFile(cur);
    next = fn(f.raidTrees[roomKey] ?? []);
    return { ...f, raidTrees: { ...f.raidTrees, [roomKey]: next } };
  }).then(() => next);
}

/** Saves an edit; an edit to a locked version becomes a new version. Returns the history. */
export const saveRaidTree = (roomKey: string, tree: RaidTree) => change(roomKey, (h) => commitEdit(h, tree));
/** Saves an import as a new unlocked version. */
export const saveImportedRaid = (roomKey: string, tree: RaidTree) => change(roomKey, (h) => commitImport(h, tree));
/** Saves a tree that `lockTree` locked. */
export const saveLockedRaid = (roomKey: string, locked: RaidTree) => change(roomKey, (h) => commitLock(h, locked));

/* ---------- The example Raid (ADR 0019) ---------- */

/**
 * The example Raid's room key. Reserved: generated keys are "room-" and a random id, starter keys "starter:…",
 * so only the example has it, and a duplicate of the example (a new key) is never the example.
 */
export const EXAMPLE_RAID_KEY = "example:outage-at-a-top-account";
/** The example's title, as the Raids tab offers it. */
export const EXAMPLE_RAID_TITLE: string = EXAMPLE_RAID.room.title;

/** What adding the example did. */
export type AddExampleResult = "added" | "added unlocked" | "restored" | "already there";

/** True when the example is a room in the library that isn't archived. */
export const exampleActive = (rooms: Pick<Room, "key" | "archived">[]) => rooms.some((r) => r.key === EXAMPLE_RAID_KEY && !r.archived);

/** The library file with the example added as the Manager's own room, its tree locked against the Party's names when it can be. */
function withExample(f: RoomsFile, names: string[]): { file: RoomsFile; result: AddExampleResult } {
  if (exampleActive(f.rooms)) return { file: f, result: "already there" };
  if (f.rooms.some((r) => r.key === EXAMPLE_RAID_KEY)) {
    return { file: { ...f, rooms: f.rooms.map((r) => (r.key === EXAMPLE_RAID_KEY ? { ...r, archived: false } : r)) }, result: "restored" };
  }
  const draft = importRaid(JSON.stringify(EXAMPLE_RAID)).tree!;
  const history = commitImport(f.raidTrees[EXAMPLE_RAID_KEY] ?? [], draft);
  const latest = history.at(-1)!;
  const locked = lockTree(latest, [], { names }).tree;
  const room: Room = { key: EXAMPLE_RAID_KEY, source: "custom", ...roomFromTree(latest), role: latest.room.role, type: "raid", referenceType: "none", anonymized: !!locked, updated: localToday() };
  return {
    file: { ...f, rooms: [room, ...f.rooms], raidTrees: { ...f.raidTrees, [EXAMPLE_RAID_KEY]: locked ? commitLock(history, locked) : history } },
    result: locked ? "added" : "added unlocked",
  };
}

/**
 * Adds the spec's example Raid as the Manager's own room, ready to run: its tree is locked as a new version, through the
 * same lock and names check as the room editor's, against `names` (every Crawler in the roster). The room and its tree
 * are one write to the library file. While the example is an active room it writes nothing.
 */
export async function addExampleRaid(names: string[]): Promise<AddExampleResult> {
  if (exampleActive((await fetchRoomsFile()).rooms)) return "already there";
  let result: AddExampleResult = "already there";
  await mutateJson<unknown>(ROOMS_PATH, {}, (cur) => {
    const next = withExample(readRoomsFile(cur), names);
    result = next.result;
    return next.file;
  });
  return result;
}
