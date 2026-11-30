import { mutateJson } from "@/lib/drive";
import { ROOMS_PATH, fetchRoomsFile, readRoomsFile } from "@/lib/boss-store";
import { commitEdit, commitImport, commitLock, type RaidTree } from "@/lib/raid-tree";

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
