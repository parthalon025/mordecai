import { useContext, useMemo } from "react";
import { GuildsContext, type GuildsValue } from "@/lib/guilds-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDirectoryPeople, useMe } from "@/hooks/use-directory";
import { SETTINGS_KEY, useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import type { TeamStage } from "@/lib/coaching";
import { fetchDirectReports, fetchOrgTree } from "@/lib/directory";
import { foundIds } from "@/lib/directory-team";
import { fetchPhoto } from "@/lib/badge-image";
import { fetchGuilds } from "@/lib/guilds";
import { guildList, guildsStatus, guildWrites, scopeStage, scopeTerms } from "@/lib/guild-data";
import type { Roster } from "@/lib/roster";
import { useAppStore } from "@/lib/store";

export const GUILDS_KEY = ["guilds"] as const;

/** A saved badge photo as a data: URL (loaded once per session). */
export function useBadgePhoto(id: string | undefined) {
  return useQuery({
    queryKey: ["badge-photo", id],
    queryFn: () => fetchPhoto(id!),
    enabled: !!id,
    staleTime: Infinity,
    gcTime: 60 * 60 * 1000,
  });
}
const DIRECTORY = { staleTime: 30 * 60 * 1000, gcTime: 60 * 60 * 1000 } as const;

export function useGuildsFile() {
  return useQuery({ queryKey: GUILDS_KEY, queryFn: fetchGuilds });
}

/** Whether the manager counts everyone under them, from party settings. */
export function useReach() {
  const settings = useTeamSettings();
  return settings.data?.reach ?? "reports";
}

/** Everyone under the signed-in manager (only fetched when "Whole organization" is on). */
export function useOrgTree(enabled: boolean) {
  const me = useMe();
  return useQuery({
    queryKey: ["dir", "org", me.data?.id],
    queryFn: () => fetchOrgTree(me.data!.id),
    enabled: enabled && !!me.data,
    ...DIRECTORY,
  });
}

function useMyReports() {
  const me = useMe();
  return useQuery({
    queryKey: ["dir", "reports", me.data?.id],
    queryFn: () => fetchDirectReports(me.data!.id),
    enabled: !!me.data,
    ...DIRECTORY,
  });
}

/** Every guild over the given roster: org guilds (when reach is "org") then tag guilds. */
export function useGuilds(roster: Roster | undefined): GuildsValue {
  const file = useGuildsFile();
  const reach = useReach();
  const org = useOrgTree(reach === "org");
  const reports = useMyReports();
  const people = useMemo(() => roster?.people ?? [], [roster]);
  const resolved = useDirectoryPeople(people.map((p) => p.name));
  // The resolution map is a new object each render; key the memo on its contents.
  const idKey = JSON.stringify(foundIds(people.map((p) => p.name), resolved));
  const guilds = useMemo(
    () => guildList({ people, reach, file: file.data, org: org.data, reports: reports.data, ids: new Map(JSON.parse(idKey) as [string, string][]) }),
    [people, reach, org.data, reports.data, file.data, idKey],
  );
  return { guilds, ...guildsStatus({ reach, file, org, reports }) };
}

/** The app-wide guild list, computed once by GuildsProvider. */
export function useSharedGuilds(): GuildsValue {
  const v = useContext(GuildsContext);
  if (!v) throw new Error("useSharedGuilds must be used inside GuildsProvider.");
  return v;
}

/** The guild currently in view, or undefined for the whole party. */
export function useScope() {
  const { guilds, isPending } = useSharedGuilds();
  const scopeKey = useAppStore((s) => s.scopeKey);
  const setScopeKey = useAppStore((s) => s.setScopeKey);
  const guild = scopeKey ? guilds.find((g) => g.key === scopeKey) : undefined;
  return { guild, guilds, scopeKey, setScopeKey, isPending };
}

/** "party" or "guild" wording, depending on whether a guild is open. */
export function useTerms() {
  return scopeTerms(useScope().guild);
}

export function useGuildChanges() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: GUILDS_KEY });
  return {
    create: useMutation({ mutationFn: guildWrites.create, onSuccess: done }),
    update: useMutation({ mutationFn: guildWrites.update, onSuccess: done }),
    member: useMutation({ mutationFn: guildWrites.member, onSuccess: done }),
    remove: useMutation({ mutationFn: guildWrites.remove, onSuccess: done }),
    /** Badge for any guild: tag guilds store it on the guild, org guilds by lead. */
    badge: useMutation({ mutationFn: guildWrites.badge, onSuccess: done }),
  };
}

/**
 * The team stage for whatever is in view: the whole party's stage, or the
 * guild's own stage, so each guild gets the same stage-based guidance.
 */
export function useScopeStage() {
  const { guild } = useScope();
  const settings = useTeamSettings();
  const saveSettings = useSaveTeamSettings();
  const qc = useQueryClient();
  const saveGuild = useMutation({
    mutationFn: (stage: TeamStage | "") => (guild ? guildWrites.stage(guild, stage) : Promise.resolve()),
    onSuccess: () => qc.invalidateQueries({ queryKey: GUILDS_KEY }),
  });
  const save = (next: TeamStage | "", onError: () => void) =>
    guild ? saveGuild.mutate(next, { onError }) : saveSettings.mutate({ stage: next }, { onError });
  return {
    ...scopeStage(guild, settings),
    save,
    saving: guild ? saveGuild.isPending : saveSettings.isPending,
  };
}

export function useSaveReach() {
  const save = useSaveTeamSettings();
  const qc = useQueryClient();
  return (reach: "reports" | "org", onError: () => void) =>
    save.mutate({ reach }, { onError, onSuccess: () => void qc.invalidateQueries({ queryKey: SETTINGS_KEY }) });
}
