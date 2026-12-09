import { namesMatch } from "@/lib/names";
import type { DirectoryPerson, OrgMember, OrgTree, Resolution } from "@/lib/directory";
import type { Person } from "@/lib/roster";
import { fill } from "@/lib/skin";

// What the directory (Office 365 Users) lookups mean for the Party: whose
// Party the directory shows, which lookups run, the sign-off, the manager's
// own Profile and the vote group's sign-in addresses. The hooks own the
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

/** The manager's own Profile: by directory id when resolved, otherwise by display name. */
export function myProfile(people: Person[], me: DirectoryPerson | undefined, resolved: Map<string, Resolution | undefined>): Person | undefined {
  if (!me) return undefined;
  return people.find((p) => {
    const r = resolved.get(p.name);
    if (r?.status === "found") return r.person.id === me.id;
    return namesMatch(p.name, me.displayName);
  });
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
    const r = s.resolved.get(p.name);
    const mail = r?.status === "found" ? r.person.mail.toLowerCase() : "";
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
    // Ready once every Crawler's sign-in address has been looked up (found or not).
    ready: s.rosterLoaded && !!s.me && s.all.every((p) => s.resolved.get(p.name) !== undefined),
  };
}
