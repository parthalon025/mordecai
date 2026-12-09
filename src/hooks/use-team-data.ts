import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchGuilds } from "@/lib/guilds";
import { fetchRoster } from "@/lib/roster";
import { fetchPlans, type DevelopmentPlan } from "@/lib/development";
import { fetchNotes } from "@/lib/manager-notes";
import { partyWrites } from "@/lib/party-data";
import { planLeftovers, planRemoval, runLeftovers, runRemoval, type Leavers, type MailOf } from "@/lib/close-out";
import { resolvePerson } from "@/lib/directory";
import { namesMatch } from "@/lib/names";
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

/** What Remove would take for this Crawler, counted from a fresh read of the files each time the dialog opens. */
export function useRemovalPlan(who: Leavers, enabled: boolean) {
  return useQuery({ queryKey: ["removal-plan", who.names, who.mails], queryFn: () => planRemoval(who), enabled, gcTime: 0, staleTime: 0 });
}

/** Every file a removal may change is read again after it. */
const REMOVAL_KEYS = [PLANS_KEY, INSIGHTS_KEY, NOTES_KEY, ["guilds"], ["gestalt-loot"], ["boss-sessions"], ["removal-plan"], ["leftovers"]];

/** A leftover person's sign-in address from the directory, when it finds exactly them; their Boss Room votes carry it. */
const mailOf: MailOf = async (name) => {
  const r = await resolvePerson(name);
  // Only the same name counts: a lookup's one fuzzy hit must never hand over someone else's address.
  return r.status === "found" && namesMatch(r.person.displayName, name) ? r.person.mail : undefined;
};

/** What clearing leftovers from earlier removals would take (ADR 0013), counted from a fresh read each time the dialog opens. */
export function useLeftovers(enabled: boolean) {
  return useQuery({ queryKey: ["leftovers"], queryFn: () => planLeftovers(mailOf), enabled, gcTime: 0, staleTime: 0 });
}

/** Clears them; resolves with every file's result, also when one failed. */
export function useClearLeftovers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => runLeftovers(mailOf),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ROSTER_KEY });
      for (const queryKey of REMOVAL_KEYS) void qc.invalidateQueries({ queryKey });
    },
  });
}

export function useRosterChanges() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ROSTER_KEY });
  return {
    upsert: useMutation({ mutationFn: partyWrites.upsertProfile, onSuccess: done }),
    /** Remove (ADR 0013): resolves with every file's result, also when one failed; every file it may have changed is read again. */
    remove: useMutation({
      mutationFn: (who: Leavers) => runRemoval(who),
      onSettled: () => {
        void done();
        for (const queryKey of REMOVAL_KEYS) void qc.invalidateQueries({ queryKey });
      },
    }),
    pair: useMutation({ mutationFn: partyWrites.pair, onSuccess: done }),
    alliance: useMutation({ mutationFn: partyWrites.alliance, onSuccess: done }),
  };
}
