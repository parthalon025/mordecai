import { namesMatch } from "@/lib/names";
import type { DirectoryPerson, OrgMember, OrgTree, Resolution } from "@/lib/directory";
import { entraOf, storedIdentity, type Person, type StoredIdentity } from "@/lib/roster";
import { fill } from "@/lib/skin";

// What the directory (Office 365 Users) lookups mean for the Party: whose
// Party the directory shows, which lookups run, the sign-off, the manager's
// own Profile, the vote group's sign-in addresses and whose photo an avatar shows. The hooks own the
// lookups and hand the results in; nothing here calls the directory.

/** One lookup's state, as the hooks hold it. */
export interface Lookup<T> {
  data: T | undefined;
  isPending: boolean;
  isSuccess: boolean;
  error: Error | null;
}

export interface DirectoryTeam {
  source: "reports" | "manager" | "org";
  /** Whose party this is, for the label. */
  ownerName: string;
  members: DirectoryPerson[];
  /** Whole-organization view: everyone with their lead and level. */
  org?: OrgMember[];
  /** Your direct reports (org view), to name each group. */
  leads?: DirectoryPerson[];
  /** The organization walk hit its size or depth limit. */
  truncated?: boolean;
}

const hasReports = (reports: Lookup<DirectoryPerson[]>) => !!reports.data && reports.data.length > 0;
const noReports = (reports: Lookup<DirectoryPerson[]>) => reports.isSuccess && reports.data!.length === 0;

/**
 * Which lookups follow the signed-in person's reports: the org tree
 * only when "Whole organization" is on and they manage people; their manager
 * only when they have no reports. (The manager's reports follow once the
 * manager is known.)
 */
export function teamLookups(s: { me: Lookup<DirectoryPerson>; reports: Lookup<DirectoryPerson[]>; wantOrg: boolean }) {
  const signedIn = !!s.me.data;
  return {
    org: signedIn && s.wantOrg && s.reports.isSuccess && hasReports(s.reports),
    manager: signedIn && noReports(s.reports),
  };
}

export interface TeamLookups {
  me: Lookup<DirectoryPerson>;
  reports: Lookup<DirectoryPerson[]>;
  org: Lookup<OrgTree>;
  manager: Lookup<DirectoryPerson | null>;
  /** The manager's reports. */
  peers: Lookup<DirectoryPerson[]>;
  wantOrg: boolean;
}

/**
 * The signed-in person's Party from the directory: their direct reports when
 * they manage people (everyone under them when "Whole organization" is on),
 * otherwise their manager's Party (their peers and themselves).
 */
export function directoryTeam(s: TeamLookups) {
  const { me, reports, org, manager, peers } = s;
  const useOrg = s.wantOrg && hasReports(reports);
  const needManager = noReports(reports);
  const team: DirectoryTeam | null = !me.data
    ? null
    : useOrg
      ? org.data
        ? { source: "org", ownerName: me.data.displayName, members: org.data.members, org: org.data.members, leads: reports.data!, truncated: org.data.truncated }
        : null
      : hasReports(reports)
        ? { source: "reports", ownerName: me.data.displayName, members: reports.data! }
        : manager.data && peers.data
          ? { source: "manager", ownerName: manager.data.displayName, members: peers.data }
          : null;
  const pending =
    me.isPending || reports.isPending || (useOrg && org.isPending) || (needManager && (manager.isPending || (!!manager.data && peers.isPending)));
  const error = me.error ?? reports.error ?? (useOrg ? org.error : null) ?? manager.error ?? peers.error ?? null;
  const noTeam = needManager && manager.isSuccess && !manager.data;
  return { team, isPending: pending && !error && !noTeam, error, noTeam, me: me.data };
}

/** Sign-off for default messages, from the sender's directory profile. */
export function signOff(me: DirectoryPerson | undefined): string {
  const name = me?.givenName || me?.displayName.split(" ")[0] || "";
  return name ? `Thanks,\n${name}` : "Thanks,";
}

/**
 * The manager's own Profile: the Crawler holding their stored Entra ID first; otherwise, among Crawlers not linked to someone else, by
 * directory id when resolved, else by display name.
 */
export function myProfile(people: Person[], me: DirectoryPerson | undefined, resolved: Map<string, Resolution | undefined>): Person | undefined {
  if (!me) return undefined;
  return (
    people.find((p) => entraOf(p)?.id === me.id) ??
    people.find((p) => {
      if (p.identity) return false;
      const r = resolved.get(p.name);
      if (r?.status === "found") return r.person.id === me.id;
      return namesMatch(p.name, me.displayName);
    })
  );
}

/* ---------- Crawlers in Entra ID ---------- */

/** Which lookup finds a Crawler: a linked one by their stored Entra ID (never by name), an unlinked one by name, one linked elsewhere none. */
export function crawlerLookup(p: Person): { kind: "id"; id: string } | { kind: "name"; name: string } | null {
  const entra = entraOf(p);
  if (entra) return { kind: "id", id: entra.id };
  return p.identity ? null : { kind: "name", name: p.name };
}

/**
 * Who a Crawler is in Entra ID, from the lookup `crawlerLookup` names. A linked Crawler is the person the by-ID lookup returns; when it
 * returns none (unknown ID, a failure, or no answer yet) their stored ID and address stand in, with their roster name and empty title
 * fields. A name answer never counts for them. An unlinked Crawler is the name lookup's answer; one linked elsewhere is no one here.
 */
export function crawlerResolution(p: Person, byId: DirectoryPerson | null | undefined, byName: Resolution | undefined): Resolution | undefined {
  const entra = entraOf(p);
  if (entra) {
    return { status: "found", person: byId ?? { id: entra.id, displayName: p.name, givenName: "", mail: entra.mail, jobTitle: "", department: "", office: "" } };
  }
  return p.identity ? { status: "not-found" } : byName;
}

/** What an avatar does: whether it needs a name lookup, and whose photo (by Entra ID) to request, if anyone's. */
export interface AvatarPhoto {
  needsNameLookup: boolean;
  photoOf: string | undefined;
}

/**
 * Whose photo an avatar shows (#89). In order: an Entra ID the avatar was given is that ID's photo, with no name lookup. With the roster not
 * read, no photo and no lookup (a linked Crawler is never searched by name while the roster is on its way). A Crawler by that name (names
 * module) is read the way `crawlerLookup` reads them: linked, their stored Entra ID's photo; linked elsewhere, none; not linked, the name
 * fallback. The name fallback needs a lookup, and its answer gives a photo only when it found one person whose display name matches the
 * avatar's name by the names module's rule; several people, no one, a failure or one near-miss give none. Pure: `byName` is the lookup's answer.
 */
export function avatarPhoto(s: { entraId?: string; roster: Person[] | undefined; name: string; byName: Resolution | undefined }): AvatarPhoto {
  const none = { needsNameLookup: false, photoOf: undefined };
  if (s.entraId) return { needsNameLookup: false, photoOf: s.entraId };
  if (!s.roster) return none;
  const crawler = s.roster.find((p) => namesMatch(p.name, s.name));
  const lookup = crawler ? crawlerLookup(crawler) : { kind: "name" as const, name: s.name };
  if (lookup?.kind === "id") return { needsNameLookup: false, photoOf: lookup.id };
  if (!lookup) return none;
  const exact = s.byName?.status === "found" && namesMatch(s.byName.person.displayName, s.name) ? s.byName.person.id : undefined;
  return { needsNameLookup: true, photoOf: exact };
}

/** A link the match on read stores: who the Crawler (by roster name) is in Entra ID. */
export interface Link {
  name: string;
  identity: StoredIdentity;
}

/**
 * The links to store for Crawlers saved before names came from Entra ID. A Crawler is linked only when they have no identity, their name
 * lookup found exactly one person whose display name matches theirs (names module: case and spacing ignored, accents kept; never the lookup's
 * single near-miss), and that person's Entra ID is held by no other Crawler and is the match of no other Crawler in this pass.
 */
export function matchesOnRead(people: Person[], resolved: Map<string, Resolution | undefined>): Link[] {
  const held = new Set(people.flatMap((p) => entraOf(p)?.id ?? []));
  const found = people.flatMap((p) => {
    if (p.identity) return [];
    const r = resolved.get(p.name);
    return r?.status === "found" && namesMatch(r.person.displayName, p.name) ? [{ name: p.name, person: r.person }] : [];
  });
  const times = new Map<string, number>();
  for (const f of found) times.set(f.person.id, (times.get(f.person.id) ?? 0) + 1);
  return found.filter((f) => !held.has(f.person.id) && times.get(f.person.id) === 1).map((f) => ({ name: f.name, identity: storedIdentity(f.person) }));
}

/** [name, directory id] for each name found exactly once in the directory. */
export function foundIds(names: string[], resolved: Map<string, Resolution | undefined>): [string, string][] {
  return names.flatMap((n): [string, string][] => {
    const r = resolved.get(n);
    return r?.status === "found" ? [[n, r.person.id]] : [];
  });
}

export interface GroupContext {
  key: string;
  name: string;
  people: Person[];
  members: string[];
  /** Sign-in address (any case) → roster name. */
  nameOf: (voter: string) => string | undefined;
  mailOf: (name: string) => string;
  profileOf: (voter: string) => Person | undefined;
  manager: string;
  ready: boolean;
}

/**
 * The group voting in a Boss Room: a Guild or the whole Party, with each
 * Crawler's sign-in address (lowercased) so votes map back to names.
 */
export function votingGroup(s: {
  all: Person[];
  resolved: Map<string, Resolution | undefined>;
  names: string[];
  guild?: { key: string; name: string };
  me: DirectoryPerson | undefined;
  rosterLoaded: boolean;
}): GroupContext {
  const byMail = new Map<string, string>();
  const mailByName = new Map<string, string>();
  for (const p of s.all) {
    // The stored sign-in address first, then a lookup's.
    const r = s.resolved.get(p.name);
    const mail = (entraOf(p)?.mail ?? (r?.status === "found" ? r.person.mail : "")).toLowerCase();
    if (mail) {
      byMail.set(mail, p.name);
      mailByName.set(p.name, mail);
    }
  }
  const people = s.all.filter((p) => s.names.includes(p.name));
  return {
    key: s.guild?.key ?? "",
    name: s.guild?.name ?? fill("{Party}"),
    people,
    members: people.map((p) => mailByName.get(p.name) ?? "").filter(Boolean),
    nameOf: (v) => byMail.get(v.toLowerCase()),
    mailOf: (n) => mailByName.get(n) ?? "",
    profileOf: (v) => {
      const n = byMail.get(v.toLowerCase());
      return n ? s.all.find((p) => p.name === n) : undefined;
    },
    manager: (s.me?.mail ?? "").toLowerCase(),
    // Ready once every Crawler's sign-in address is stored or has been looked up (found or not).
    ready: s.rosterLoaded && !!s.me && s.all.every((p) => !!entraOf(p) || s.resolved.get(p.name) !== undefined),
  };
}
