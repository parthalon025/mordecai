import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchGuilds } from "@/lib/guilds";
import { fetchRoster } from "@/lib/roster";
import { fetchPlans, type DevelopmentPlan } from "@/lib/development";
import { fetchNotes } from "@/lib/manager-notes";
import { partyWrites } from "@/lib/party-data";
import { fetchInsights, fetchTeamSettings, saveInsights, saveTeamSettings, type PersonInsights, type TeamSettings } from "@/lib/insights-store";

export const INSIGHTS_KEY = ["report-insights"] as const;
export const SETTINGS_KEY = ["team-settings"] as const;
export const NOTES_KEY = ["manager-notes"] as const;

export function useNotes() {
  return useQuery({ queryKey: NOTES_KEY, queryFn: fetchNotes });
}

export function useNotesChanges() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: NOTES_KEY });
  return {
    add: useMutation({ mutationFn: partyWrites.addNote, onSuccess: done }),
    remove: useMutation({ mutationFn: partyWrites.deleteNote, onSuccess: done }),
    followUp: useMutation({ mutationFn: partyWrites.followUp, onSuccess: done }),
    readiness: useMutation({ mutationFn: partyWrites.readiness, onSuccess: done }),
    path: useMutation({ mutationFn: partyWrites.path, onSuccess: done }),
    logQuest: useMutation({ mutationFn: partyWrites.logQuest, onSuccess: done }),
    recognize: useMutation({ mutationFn: partyWrites.recognize, onSuccess: done }),
  };
}

export function useInsights() {
  return useQuery({ queryKey: INSIGHTS_KEY, queryFn: fetchInsights });
}

export function useSaveInsights() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: PersonInsights) => saveInsights(p),
    onSuccess: () => qc.invalidateQueries({ queryKey: INSIGHTS_KEY }),
  });
}

export function useTeamSettings() {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: fetchTeamSettings });
}

const SAVE_SETTINGS_KEY = ["save-team-settings"] as const;

/**
 * Settings saves show at once (optimistic) and run one at a time, in order.
 * Each save is a shallow merge into the same file, so queuing them means a
 * quick second tick can never land before, and be overwritten by, the first.
 */
export function useSaveTeamSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: SAVE_SETTINGS_KEY,
    scope: { id: "team-settings" },
    mutationFn: (p: Partial<TeamSettings>) => saveTeamSettings(p),
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: SETTINGS_KEY });
      const prev = qc.getQueryData<TeamSettings>(SETTINGS_KEY);
      if (prev) qc.setQueryData<TeamSettings>(SETTINGS_KEY, { ...prev, ...p });
      return { prev };
    },
    onError: (_err, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(SETTINGS_KEY, ctx.prev);
    },
    // Refetch once the last queued save is done, so an earlier save's
    // refetch can't briefly undo a later tick.
    onSettled: () => {
      if (qc.isMutating({ mutationKey: SAVE_SETTINGS_KEY }) <= 1) void qc.invalidateQueries({ queryKey: SETTINGS_KEY });
    },
  });
}

export const ROSTER_KEY = ["roster"] as const;
export const PLANS_KEY = ["development-plans"] as const;

export function useRoster() {
  return useQuery({ queryKey: ROSTER_KEY, queryFn: fetchRoster });
}

export function usePlans() {
  return useQuery({ queryKey: PLANS_KEY, queryFn: fetchPlans });
}

export function useSavePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (plan: DevelopmentPlan) => partyWrites.savePlan(plan),
    onSuccess: () => qc.invalidateQueries({ queryKey: PLANS_KEY }),
  });
}

/**
 * Starts every startup download at once (roster, quests, notes, report
 * insights, settings, guilds) instead of waiting for the roster before asking
 * for the rest. Cached results are reused by the pages.
 */
export function usePrefetchTeamData() {
  const qc = useQueryClient();
  useEffect(() => {
    void qc.prefetchQuery({ queryKey: ROSTER_KEY, queryFn: fetchRoster });
    void qc.prefetchQuery({ queryKey: PLANS_KEY, queryFn: fetchPlans });
    void qc.prefetchQuery({ queryKey: NOTES_KEY, queryFn: fetchNotes });
    void qc.prefetchQuery({ queryKey: INSIGHTS_KEY, queryFn: fetchInsights });
    void qc.prefetchQuery({ queryKey: SETTINGS_KEY, queryFn: fetchTeamSettings });
    void qc.prefetchQuery({ queryKey: ["guilds"], queryFn: fetchGuilds });
  }, [qc]);
}

export function useRefreshTeamData() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ROSTER_KEY }),
      qc.invalidateQueries({ queryKey: PLANS_KEY }),
      qc.invalidateQueries({ queryKey: INSIGHTS_KEY }),
      qc.invalidateQueries({ queryKey: SETTINGS_KEY }),
      qc.invalidateQueries({ queryKey: NOTES_KEY }),
      qc.invalidateQueries({ queryKey: ["gestalt-loot"] }),
      qc.invalidateQueries({ queryKey: ["loot-claims"] }),
    ]);
}

export function useRosterChanges() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ROSTER_KEY });
  return {
    upsert: useMutation({ mutationFn: partyWrites.upsertProfile, onSuccess: done }),
    remove: useMutation({
      mutationFn: partyWrites.removeCrawler,
      onSuccess: () => {
        void done();
        void qc.invalidateQueries({ queryKey: INSIGHTS_KEY });
        void qc.invalidateQueries({ queryKey: NOTES_KEY });
        void qc.invalidateQueries({ queryKey: ["guilds"] });
      },
    }),
    pair: useMutation({ mutationFn: partyWrites.pair, onSuccess: done }),
    alliance: useMutation({ mutationFn: partyWrites.alliance, onSuccess: done }),
  };
}
