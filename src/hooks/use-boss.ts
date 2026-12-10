import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROSTER_KEY, useRoster, useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { fetchRoster } from "@/lib/roster";
import { useCrawlerResolutions, useMe } from "@/hooks/use-directory";
import { useScope } from "@/hooks/use-guilds";
import { deleteWhyText, EMPTY_BOSS, fetchRoomsFile, fetchSessions, fetchTotals, library, saveRoom, saveSession, thresholdsOf, type BossSettings } from "@/lib/boss-store";
import type { Thresholds } from "@/lib/boss-engine";
import { closeTime, pollMode, readVotes, revealVotes, startPolling } from "@/lib/boss-vote-reader";
import type { Room, Session, TotalsRow } from "@/lib/boss-types";
import { readShared, SourceError } from "@/lib/boss-sources";
import { FormsError } from "@/lib/boss-forms";
import { DEFAULT_SESSION_SETTINGS, newSession } from "@/lib/boss-session";
import { addExampleRaid, EXAMPLE_RAID_KEY } from "@/lib/raid-store";
import type { RaidTree } from "@/lib/raid-tree";
import { localToday } from "@/lib/day";
import { formsResponsesToDelete, deleteRoomEverywhere, deleteSessionsEverywhere, saveTotals, withSession } from "@/lib/boss-writes";
import { votingGroup, type GroupContext } from "@/lib/directory-team";
import { voteSource, type VoteSourceReader } from "@/lib/vote-source";

export const ROOMS_KEY = ["boss-rooms"] as const;
export const SESSIONS_KEY = ["boss-sessions"] as const;
export const TOTALS_KEY = ["boss-totals"] as const;
/** A room's Raid tree versions, read on their own: the room editor, the Sessions form and the Raids tab share it. */
export const raidTreesKey = (roomKey: string) => ["raid-trees", roomKey] as const;

export function useBossRooms() {
  const q = useQuery({ queryKey: ROOMS_KEY, queryFn: fetchRoomsFile });
  const rooms = useMemo(() => (q.data ? library(q.data) : []), [q.data]);
  /** Every room's Raid tree versions, by room key. */
  const trees = useMemo(() => q.data?.raidTrees ?? {}, [q.data]);
  return { ...q, rooms, trees };
}

export function useBossSessions() {
  return useQuery({ queryKey: SESSIONS_KEY, queryFn: fetchSessions });
}

export function useBossTotals() {
  return useQuery({ queryKey: TOTALS_KEY, queryFn: fetchTotals });
}

export const SHARED_KEY = ["boss-shared"] as const;

export function useSharedRows() {
  const settings = useTeamSettings();
  const sh = settings.data?.boss.shared ?? null;
  return useQuery({ queryKey: [...SHARED_KEY, sh?.site, sh?.list], queryFn: () => readShared(sh!.site, sh!.list), enabled: !!sh, staleTime: 5 * 60_000 });
}

export function useBossSettings(): { boss: BossSettings; th: Thresholds; ready: boolean; save: (patch: Partial<BossSettings>) => Promise<void>; source: VoteSourceReader | null } {
  const settings = useTeamSettings();
  const save = useSaveTeamSettings();
  const boss = settings.data?.boss ?? EMPTY_BOSS;
  const doSave = useCallback(
    (patch: Partial<BossSettings>) =>
      save.mutateAsync({ boss: { ...boss, ...patch } }),
    [boss, save],
  );
  /** The vote source set up, or null. */
  const source = useMemo(() => voteSource(boss.source), [boss.source]);
  return { boss, th: thresholdsOf(boss), ready: !!settings.data, save: doSave, source };
}

export { formsResponsesToDelete };

export function useBossChanges() {
  const qc = useQueryClient();
  const settings = useTeamSettings();
  const boss = settings.data?.boss ?? EMPTY_BOSS;
  const fail = () => toast.error("Couldn't save to OneDrive. Try again.");
  const room = useMutation({
    scope: { id: "boss-rooms" },
    mutationFn: (r: Room) => saveRoom(r),
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: ROOMS_KEY }),
  });
  const session = useMutation({
    scope: { id: "boss-sessions" },
    mutationFn: (s: Session) => saveSession(s),
    onMutate: async (s) => {
      await qc.cancelQueries({ queryKey: SESSIONS_KEY });
      const prev = qc.getQueryData<Session[]>(SESSIONS_KEY);
      qc.setQueryData<Session[]>(SESSIONS_KEY, withSession(prev, s));
      return { prev };
    },
    onError: (_e, _s, ctx) => {
      if (ctx?.prev) qc.setQueryData(SESSIONS_KEY, ctx.prev);
      fail();
    },
    onSettled: () => {
      if (qc.isMutating({ predicate: (m) => m.options.scope?.id === "boss-sessions" }) <= 1) void qc.invalidateQueries({ queryKey: SESSIONS_KEY });
    },
  });
  const totals = useMutation({
    mutationFn: (v: { key: string; rows: TotalsRow[]; session?: Session }) => saveTotals(v, boss),
    onError: fail,
    onSettled: (posted) => {
      void qc.invalidateQueries({ queryKey: TOTALS_KEY });
      if (posted) {
        void qc.invalidateQueries({ queryKey: SHARED_KEY });
        if (qc.isMutating({ predicate: (m) => m.options.scope?.id === "boss-sessions" }) === 0) void qc.invalidateQueries({ queryKey: SESSIONS_KEY });
      }
    },
  });
  const removeSessions = useMutation({
    mutationFn: (v: { sessions: Session[] }) => deleteSessionsEverywhere(v.sessions, boss),
    onError: fail,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: SESSIONS_KEY });
      void qc.invalidateQueries({ queryKey: TOTALS_KEY });
    },
  });
  const removeRoom = useMutation({
    mutationFn: (v: { key: string; sessions: Session[] }) => deleteRoomEverywhere(v, boss),
    onError: fail,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ROOMS_KEY });
      void qc.invalidateQueries({ queryKey: SESSIONS_KEY });
      void qc.invalidateQueries({ queryKey: TOTALS_KEY });
    },
  });
  /**
   * Adds the example Raid; the room and its tree arrive together (raid-store). Its names check runs against every Crawler
   * in the roster, read here rather than passed in, so a Guild in view or a roster still loading can never narrow it
   * (ADR 0019: the lock can't be skipped).
   */
  const example = useMutation({
    scope: { id: "boss-rooms" },
    mutationFn: async () => addExampleRaid((await qc.ensureQueryData({ queryKey: ROSTER_KEY, queryFn: fetchRoster })).people.map((p) => p.name)),
    onError: fail,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ROOMS_KEY });
      void qc.invalidateQueries({ queryKey: raidTreesKey(EXAMPLE_RAID_KEY) });
    },
  });
  const removeWhy = useMutation({
    scope: { id: "boss-sessions" },
    mutationFn: (ids: string[] | "all") => deleteWhyText(ids),
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
  return { room, session, totals, removeSessions, removeRoom, removeWhy, example };
}

/** What a Session is set up from: the room, who plays, its settings (the defaults unless given) and a Raid's locked tree. */
export interface SetUpInput {
  room: Room;
  group: Session["group"];
  settings?: Session["settings"];
  tree?: RaidTree | null;
}

/**
 * Sets up a Session and opens it: reads the vote source's start cursor, builds the Session, saves it and goes to it,
 * and reports a vote source's errors in its own words. The Sessions form and the Raids tab both call it. `busy` is the
 * key of the room being set up.
 */
export function useSetUpSession() {
  const navigate = useNavigate();
  const sessions = useBossSessions();
  const { source } = useBossSettings();
  const changes = useBossChanges();
  const [busy, setBusy] = useState<string | null>(null);
  const setUp = async (i: SetUpInput) => {
    if (!source) return;
    setBusy(i.room.key);
    try {
      const all = sessions.data ?? [];
      const cursor = await source.startCursor(all);
      const s = newSession({ room: i.room, group: i.group, settings: { ...(i.settings ?? DEFAULT_SESSION_SETTINGS) }, cursor, sessionCount: all.length, source: source.kind, today: localToday(), tree: i.tree ?? null });
      await changes.session.mutateAsync(s);
      navigate(`/boss/${s.id}`);
    } catch (e) {
      toast.error(e instanceof FormsError || e instanceof SourceError ? e.message : "Couldn't start the session. Try again.");
    } finally {
      setBusy(null);
    }
  };
  return { setUp, busy };
}

/* ---------- The group in view and who voted ---------- */

export type { GroupContext };

export function useGroupContext(groupKey?: string, memberNames?: string[]): GroupContext {
  const roster = useRoster();
  const { guild, guilds } = useScope();
  const all = useMemo(() => roster.data?.people ?? [], [roster.data]);
  const g = groupKey !== undefined ? guilds.find((x) => x.key === groupKey) : guild;
  const names = useMemo(() => memberNames ?? (g ? g.members : all.map((p) => p.name)), [memberNames, g, all]);
  const resolved = useCrawlerResolutions(all);
  const me = useMe();
  const rosterLoaded = !!roster.data;
  return useMemo(() => votingGroup({ all, resolved, names, guild: g, me: me.data, rosterLoaded }), [all, resolved, names, g, me.data, rosterLoaded]);
}

/* ---------- Reading votes while a window is open ---------- */

export { closeTime };

/**
 * Polls the vote source every few seconds while a window is open (backing off
 * on errors), and restores this session's responses into memory after a reload.
 */
export function useVoteReader(session: Session | undefined, group: GroupContext, onChange: (s: Session) => void) {
  const { source } = useBossSettings();
  const qc = useQueryClient();
  const fresh = useCallback((sid: string) => qc.getQueryData<Session[]>(SESSIONS_KEY)?.find((x) => x.id === sid), [qc]);
  const latest = useRef(session);
  latest.current = session;
  const change = useRef(onChange);
  change.current = onChange;
  const groupRef = useRef(group);
  groupRef.current = group;
  const mode = pollMode(session);
  const id = session?.id;

  const tick = useCallback(async (): Promise<boolean> => {
    const r = await readVotes({ session: latest.current, fresh, source, group: groupRef.current });
    if (r.changed) change.current(r.changed);
    return r.saved;
  }, [source, fresh]);

  /** Close voting and reveal: the revealed, recounted session to save (null without a session). */
  const reveal = useCallback(() => revealVotes({ session: latest.current, fresh, source, group: groupRef.current }), [source, fresh]);

  // Closed sessions: read responses back once so why lines can show (memory only).
  useEffect(() => {
    if (mode !== "once" || !id) return;
    void tick().catch(() => false);
  }, [mode, id, tick]);

  useEffect(() => {
    if (mode !== "live" || !id) return;
    return startPolling({ id, read: tick });
  }, [mode, id, tick]);

  return { readNow: tick, reveal };
}
