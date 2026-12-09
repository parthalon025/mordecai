import { deleteRoomFile, deleteSessions, deleteTotals, patchSession, writeTotals, type BossSettings } from "@/lib/boss-store";
import { addShared, deleteListItems } from "@/lib/boss-sources";
import type { Session, TotalsRow } from "@/lib/boss-types";
import { voteSource, type VoteConnectors } from "@/lib/vote-source";

// Boss Rooms writes that reach past OneDrive: deleting Sessions everywhere
// and posting totals to the shared Bestiary list. The shared list is a port
// (the connector in the app, a fake in tests); the votes themselves go through
// the vote source (vote-source.ts, with its own connector port); OneDrive files
// go through the Drive module.

/** The SharePoint list port: delete items by id, add shared Bestiary rows (returns their ids). */
export interface SharedLists {
  deleteItems(site: string, list: string, refs: string[]): Promise<unknown>;
  addRows(site: string, list: string, rows: TotalsRow[], party: string): Promise<number[]>;
}

export const connectorLists: SharedLists = { deleteItems: deleteListItems, addRows: addShared };

/** Forms response numbers the manager should delete in Forms, for these Sessions. */
export function formsResponsesToDelete(sessions: Session[]): number[] {
  return [...new Set(sessions.filter((s) => s.source !== "list").flatMap((s) => [...s.loadouts.map((l) => Number(l.ref)), ...s.held.map((h) => Number(h.ref)), ...(s.anonymousRefs ?? []).map(Number)]).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
}

/**
 * Delete Sessions completely: the shared Bestiary rows, the votes themselves
 * where the vote source can delete them (a SharePoint list), then counted
 * Loadouts and totals from OneDrive. Forms responses can't be deleted from here
 * (formsResponsesToDelete). `votes` is the vote source's connector port.
 */
export async function deleteSessionsEverywhere(sessions: Session[], boss: BossSettings, lists: SharedLists = connectorLists, votes?: VoteConnectors): Promise<void> {
  const shared = boss.shared;
  if (shared) {
    const ids = sessions.flatMap((s) => (s.sharedRow ?? "").split(",").filter(Boolean));
    if (ids.length) await lists.deleteItems(shared.site, shared.list, ids);
  }
  await voteSource(boss.source, votes)?.deleteVotes(sessions);
  await deleteSessions(sessions.map((s) => s.id));
  await deleteTotals(sessions.map((s) => s.totalsKey));
}

/** Delete a room and every Session played in it. */
export async function deleteRoomEverywhere(v: { key: string; sessions: Session[] }, boss: BossSettings, lists: SharedLists = connectorLists, votes?: VoteConnectors): Promise<void> {
  if (v.sessions.length) await deleteSessionsEverywhere(v.sessions, boss, lists, votes);
  await deleteRoomFile(v.key);
}

/**
 * Write a Session's totals. Opted in: the same totals (no names) go to the
 * shared Bestiary list once per Session, and the row ids are kept on it.
 * Returns whether anything was posted.
 */
export async function saveTotals(v: { key: string; rows: TotalsRow[]; session?: Session }, boss: BossSettings, lists: SharedLists = connectorLists): Promise<boolean> {
  await writeTotals(v.key, v.rows);
  const sh = boss.shared;
  if (sh && v.session && !v.session.sharedRow && v.rows.length) {
    const ids = await lists.addRows(sh.site, sh.list, v.rows, sh.party);
    if (ids.length) {
      await patchSession(v.session.id, { sharedRow: ids.join(",") });
      return true;
    }
  }
  return false;
}

/** The Session list with one Session saved: replaced in place, or first when new. */
export function withSession(list: Session[] | undefined, s: Session): Session[] {
  const all = list ?? [];
  return all.some((x) => x.id === s.id) ? all.map((x) => (x.id === s.id ? s : x)) : [s, ...all];
}
