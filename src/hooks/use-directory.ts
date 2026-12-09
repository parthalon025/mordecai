import { useQueries, useQuery } from "@tanstack/react-query";
import type { Person, Roster } from "@/lib/roster";
import { useTeamSettings } from "@/hooks/use-team-data";
import { fetchDirectReports, fetchOrgTree, fetchManager, fetchMe, fetchPhoto, resolvePerson, type DirectoryPerson, type Resolution } from "@/lib/directory";
import { directoryTeam, myProfile, signOff, teamLookups } from "@/lib/directory-team";

export type { DirectoryTeam } from "@/lib/directory-team";

// Directory data changes rarely; keep it for the session.
const DIRECTORY = { staleTime: 30 * 60 * 1000, gcTime: 60 * 60 * 1000 } as const;

export function useMe() {
  return useQuery({ queryKey: ["dir", "me"], queryFn: fetchMe, ...DIRECTORY });
}

/** Directory match for each roster name. */
export function useDirectoryPeople(names: string[]) {
  const results = useQueries({
    queries: names.map((name) => ({
    // name-ok: a cache key for a directory search, not a match against the roster
      queryKey: ["dir", "person", name.toLowerCase()],
      queryFn: () => resolvePerson(name),
      ...DIRECTORY,
    })),
  });
  const map = new Map<string, Resolution | undefined>();
  names.forEach((n, i) => map.set(n, results[i]?.data));
  return map;
}

export function useDirectoryPerson(name: string | undefined): DirectoryPerson | undefined {
  const q = useQuery({
    queryKey: ["dir", "person", (name ?? "").toLowerCase()],
    queryFn: () => resolvePerson(name!),
    enabled: !!name,
    ...DIRECTORY,
  });
  return q.data?.status === "found" ? q.data.person : undefined;
}

export function useDirectoryResolution(name: string | undefined) {
  return useQuery({
    queryKey: ["dir", "person", (name ?? "").toLowerCase()],
    queryFn: () => resolvePerson(name!),
    enabled: !!name,
    ...DIRECTORY,
  });
}

export function usePhoto(id: string | undefined) {
  const q = useQuery({
    queryKey: ["dir", "photo", id],
    queryFn: () => fetchPhoto(id!),
    enabled: !!id,
    ...DIRECTORY,
  });
  return q.data ?? null;
}

/**
 * The signed-in user's team from Entra ID: their direct reports when they
 * manage people, otherwise their manager's team (their peers and themselves).
 */
export function useDirectoryTeam() {
  const me = useMe();
  const settings = useTeamSettings();
  const wantOrg = settings.data?.reach === "org";
  const reports = useQuery({
    queryKey: ["dir", "reports", me.data?.id],
    queryFn: () => fetchDirectReports(me.data!.id),
    enabled: !!me.data,
    ...DIRECTORY,
  });
  const run = teamLookups({ me, reports, wantOrg });
  const org = useQuery({
    queryKey: ["dir", "org", me.data?.id],
    queryFn: () => fetchOrgTree(me.data!.id),
    enabled: run.org,
    ...DIRECTORY,
  });
  const manager = useQuery({
    queryKey: ["dir", "manager", me.data?.id],
    queryFn: () => fetchManager(me.data!.id),
    enabled: run.manager,
    ...DIRECTORY,
  });
  const peers = useQuery({
    queryKey: ["dir", "reports", manager.data?.id],
    queryFn: () => fetchDirectReports(manager.data!.id),
    enabled: !!manager.data,
    ...DIRECTORY,
  });
  return directoryTeam({ me, reports, org, manager, peers, wantOrg });
}

/** Sign-off for default messages, from the sender's Entra ID profile. */
export function useSignOff(): string {
  return signOff(useMe().data);
}

/** The signed-in manager's own roster entry, matched through Entra ID. */
export function useMyProfile(roster: Roster): Person | undefined {
  const me = useMe();
  const resolved = useDirectoryPeople(roster.people.map((p) => p.name));
  return myProfile(roster.people, me.data, resolved);
}
