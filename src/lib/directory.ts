import { createDirectory } from "@/lib/directory-cmr";
import { namesMatch } from "@/lib/names";
import type { Directory, DirectoryPerson } from "@/lib/wire-shapes";

// The directory Module: every Microsoft Entra ID lookup goes through here, with the signed-in Manager's own permissions. Results stay
// in session memory only. It holds a Directory Adapter (spec #94: the Directory Interface, src/lib/wire-shapes.ts) and keeps, above it,
// the org walk (breadth first, 5 levels, 500 people, the truncation note) and name matching. Its exported functions take and answer
// what they did before the move, so no caller changes. The Adapter is the Microsoft 365 route's (src/lib/directory-cmr.ts) over the
// Office 365 Users connector; the logic suites swap in others with setDirectoryAdapter.

export type { Directory, DirectoryCalls, DirectoryCapabilities, DirectoryPerson } from "@/lib/wire-shapes";

let adapter: Directory = createDirectory();

/** Swaps the Directory Adapter (the Directory contract, tests/gen/lib/directory-contract.ts). Returns the previous one. */
export function setDirectoryAdapter(next: Directory): Directory {
  const prev = adapter;
  adapter = next;
  return prev;
}

/** Runs one lookup, logging a failure before it is thrown on. */
async function logged<T>(what: string, log: (...data: unknown[]) => void, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    log(what, error);
    throw error;
  }
}

export type Resolution =
  | { status: "found"; person: DirectoryPerson }
  | { status: "ambiguous"; candidates: number }
  | { status: "not-found" };

/**
 * Finds a roster name in the directory. A lookup, not a list: it reads the
 * first page of matches and accepts only one exact display-name match (or a
 * single result), so it never guesses between two people.
 */
export async function resolvePerson(name: string): Promise<Resolution> {
  const people = await logged("directory search failed", console.warn, () => adapter.search(name, 10));
  const exact = people.filter((p) => namesMatch(p.displayName, name));
  if (exact.length === 1) return { status: "found", person: exact[0]! };
  if (exact.length > 1) return { status: "ambiguous", candidates: exact.length };
  if (people.length === 1) return { status: "found", person: people[0]! };
  return people.length > 1 ? { status: "ambiguous", candidates: people.length } : { status: "not-found" };
}

/** The signed-in Manager's own profile. */
export function fetchMe(): Promise<DirectoryPerson> {
  return logged("my profile failed", console.error, () => adapter.me());
}

/** A person by their Entra ID (the ID a linked Crawler stores), or null when the directory doesn't know that ID. Fails like the other lookups otherwise. */
export function fetchPerson(id: string): Promise<DirectoryPerson | null> {
  return logged("profile lookup failed", console.warn, () => adapter.person(id));
}

/** A person's manager, or null when they have none. */
export function fetchManager(id: string): Promise<DirectoryPerson | null> {
  return logged("manager lookup failed", console.error, () => adapter.manager(id));
}

/** One person's direct reports, or an empty list when the directory doesn't know them. Under Microsoft 365 at most 200 (issue #88). */
export async function fetchDirectReports(id: string): Promise<DirectoryPerson[]> {
  const [reports] = await logged("direct reports lookup failed", console.error, () => adapter.reports([id]));
  return reports ?? [];
}

export interface OrgMember extends DirectoryPerson {
  /** The person they report to. */
  managerId: string;
  /** 1 = your direct report, 2 = their report, and so on. */
  depth: number;
  /** Your direct report whose organization they're in (themselves at depth 1). */
  leadId: string;
}

export interface OrgTree {
  members: OrgMember[];
  /** True when the walk stopped at the depth or size limit. */
  truncated: boolean;
}

export const ORG_MAX_DEPTH = 5;
export const ORG_MAX_PEOPLE = 500;

/**
 * Everyone under a manager, following the Entra ID manager field down level
 * by level (breadth first, one Directory call per level). Stops at
 * ORG_MAX_DEPTH levels or ORG_MAX_PEOPLE people and says so.
 */
export async function fetchOrgTree(rootId: string): Promise<OrgTree> {
  const members: OrgMember[] = [];
  const seen = new Set<string>([rootId]);
  let level: { id: string; leadId: string }[] = [{ id: rootId, leadId: "" }];
  let truncated = false;
  for (let depth = 1; depth <= ORG_MAX_DEPTH && level.length > 0; depth++) {
    const next: { id: string; leadId: string }[] = [];
    const ids = level.map((m) => m.id);
    const reports = await logged("direct reports lookup failed", console.error, () => adapter.reports(ids));
    level.forEach((m, j) => {
      for (const r of reports[j] ?? []) {
        if (seen.has(r.id)) continue;
        if (members.length >= ORG_MAX_PEOPLE) {
          truncated = true;
          return;
        }
        seen.add(r.id);
        const leadId = depth === 1 ? r.id : m.leadId;
        members.push({ ...r, managerId: m.id, depth, leadId });
        next.push({ id: r.id, leadId });
      }
    });
    if (depth === ORG_MAX_DEPTH && next.length > 0) truncated = true;
    level = next;
  }
  return { members, truncated };
}

/** Profile photo as a data: URL (the only image source the player allows), or null when they have none. */
export function fetchPhoto(id: string): Promise<string | null> {
  return adapter.photo(id);
}

/** Letters typed before the Entra ID search starts, in the Add dialog and the Crawler page's pick. */
export const SEARCH_MIN_LETTERS = 3;
/** Results a search shows. */
export const SEARCH_RESULTS = 5;
/** How long typing pauses before the search runs, in milliseconds. */
export const SEARCH_DELAY_MS = 300;
/** How long a search's results are reused before Entra ID is asked again, in milliseconds. */
export const SEARCH_FRESH_MS = 10 * 60 * 1000;

/** Up to `top` directory matches for a name (or sign-in address) the user is typing. */
export async function searchPeople(term: string, top = SEARCH_RESULTS): Promise<DirectoryPerson[]> {
  const people = await logged("directory search failed", console.warn, () => adapter.search(term, top));
  return people.slice(0, top);
}
