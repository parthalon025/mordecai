import { useQueries, useQuery } from "@tanstack/react-query";
import type { Person, Roster } from "@/lib/roster";
import { useTeamSettings } from "@/hooks/use-team-data";
import { fetchDirectReports, fetchOrgTree, fetchManager, fetchMe, fetchPerson, fetchPhoto, resolvePerson, type DirectoryPerson, type Resolution } from "@/lib/directory";
import { crawlerLookup, crawlerResolution, directoryTeam, myProfile, signOff, teamLookups } from "@/lib/directory-team";

export type { DirectoryTeam } from "@/lib/directory-team";

// Directory data changes rarely; keep it for the session.
export const DIRECTORY = { staleTime: 30 * 60 * 1000, gcTime: 60 * 60 * 1000 } as const;

export function useMe() {
  return useQuery({ queryKey: ["dir", "me"], queryFn: fetchMe, ...DIRECTORY });
}

/** The cached name lookup, shared by every screen (and by Remove, which asks for it directly). */
// name-ok: a cache key for a directory search, not a match against the roster
export const nameLookupKey = (name: string) => ["dir", "person", name.toLowerCase()] as const;
const byIdKey = (id: string) => ["dir", "id", id] as const;

/** One query per Crawler: by stored Entra ID when linked, by name when not, none when linked elsewhere (crawlerLookup). */
function crawlerQuery(p: Person) {
  const lookup = crawlerLookup(p);
  if (lookup?.kind === "id") return { queryKey: byIdKey(lookup.id) as readonly unknown[], queryFn: (): Promise<unknown> => fetchPerson(lookup.id), ...DIRECTORY };
  if (lookup?.kind === "name") return { queryKey: nameLookupKey(lookup.name) as readonly unknown[], queryFn: (): Promise<unknown> => resolvePerson(lookup.name), ...DIRECTORY };
  return { queryKey: ["dir", "none", p.name] as readonly unknown[], queryFn: (): Promise<unknown> => Promise.resolve(null), enabled: false };
}

/** What a Crawler's query answered, as crawlerResolution reads it. */
function answerOf(p: Person, data: unknown): Resolution | undefined {
  const lookup = crawlerLookup(p);
  return lookup?.kind === "id" ? crawlerResolution(p, data as DirectoryPerson | null | undefined, undefined) : crawlerResolution(p, undefined, data as Resolution | undefined);
}

export interface CrawlerLookups {
  /** Each Crawler's answer by roster name (undefined: not answered). A linked Crawler always has one: their stored ID and address. */
  resolved: Map<string, Resolution | undefined>;
  /** No lookup is still running. */
  settled: boolean;
  /** Roster names whose lookup failed. */
  failed: Set<string>;
}

/**
 * Who each Crawler is in Entra ID: a linked Crawler by their stored Entra ID (never a name search), the rest by name. Every screen that
 * shows a Crawler's directory details, email or Boss Room address reads this, so they all find the same person. (Avatars: #89.)
 */
export function useCrawlerLookups(people: Person[]): CrawlerLookups {
  const results = useQueries({ queries: people.map(crawlerQuery) });
  const resolved = new Map<string, Resolution | undefined>();
  const failed = new Set<string>();
  people.forEach((p, i) => {
    const q = results[i];
    resolved.set(p.name, answerOf(p, q?.data));
    if (q?.isError) failed.add(p.name);
  });
  return { resolved, settled: results.every((q) => !q.isFetching), failed };
}

/** Directory answer for each Crawler, by roster name. */
export function useCrawlerResolutions(people: Person[]): Map<string, Resolution | undefined> {
  return useCrawlerLookups(people).resolved;
}

/** One Crawler's directory answer; `unreachable` when their lookup failed. */
export function useCrawlerResolution(person: Person | undefined): { data: Resolution | undefined; isPending: boolean; unreachable: boolean } {
  const query = person ? crawlerQuery(person) : { queryKey: ["dir", "none", ""] as readonly unknown[], queryFn: () => Promise.resolve(null), enabled: false };
  const q = useQuery(query);
  const data = person ? answerOf(person, q.data) : undefined;
  return { data, isPending: data === undefined && q.isPending && !q.isError, unreachable: q.isError };
}

/** A Crawler's directory person, when found. */
export function useCrawlerPerson(person: Person | undefined): DirectoryPerson | undefined {
  const r = useCrawlerResolution(person).data;
  return r?.status === "found" ? r.person : undefined;
}

/** A name's directory person, for an avatar's photo only (it moves to the stored Entra ID in #89). */
export function useDirectoryPerson(name: string | undefined): DirectoryPerson | undefined {
  const q = useQuery({
    queryKey: nameLookupKey(name ?? ""),
    queryFn: () => resolvePerson(name!),
    enabled: !!name,
    ...DIRECTORY,
  });
  return q.data?.status === "found" ? q.data.person : undefined;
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

/** The signed-in manager's own roster entry, matched through Entra ID (their stored Entra ID first). */
export function useMyProfile(roster: Roster): Person | undefined {
  const me = useMe();
  const resolved = useCrawlerResolutions(roster.people);
  return myProfile(roster.people, me.data, resolved);
}
