import { Office365UsersService } from "../../generated";
import { namesMatch } from "@/lib/names";

// Microsoft Entra ID directory lookups through the signed-in user's own
// Office 365 Users connection. Results stay in session memory only.

export interface DirectoryPerson {
  id: string;
  displayName: string;
  givenName: string;
  mail: string;
  jobTitle: string;
  department: string;
  office: string;
}

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function fromV1(u: Record<string, unknown>): DirectoryPerson | null {
  const id = s(u.Id);
  if (!id) return null;
  return {
    id,
    displayName: s(u.DisplayName),
    givenName: s(u.GivenName),
    mail: s(u.Mail) || s(u.UserPrincipalName),
    jobTitle: s(u.JobTitle),
    department: s(u.Department),
    office: s(u.OfficeLocation),
  };
}

function fromGraph(u: Record<string, unknown>): DirectoryPerson | null {
  const id = s(u.id);
  if (!id) return null;
  return {
    id,
    displayName: s(u.displayName),
    givenName: s(u.givenName),
    mail: s(u.mail) || s(u.userPrincipalName),
    jobTitle: s(u.jobTitle),
    department: s(u.department),
    office: s(u.officeLocation),
  };
}

function listOf(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === "object" && Array.isArray((data as { value?: unknown }).value)) {
    return (data as { value: Record<string, unknown>[] }).value;
  }
  throw new Error("The directory returned an unexpected response.");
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
  const result = await Office365UsersService.SearchUserV2(name, 10, true);
  if (!result.success) {
    console.warn("directory search failed", result.error);
    throw result.error;
  }
  const people = listOf(result.data)
    .map(fromV1)
    .filter((p): p is DirectoryPerson => p !== null);
  const exact = people.filter((p) => namesMatch(p.displayName, name));
  if (exact.length === 1) return { status: "found", person: exact[0]! };
  if (exact.length > 1) return { status: "ambiguous", candidates: exact.length };
  if (people.length === 1) return { status: "found", person: people[0]! };
  return people.length > 1 ? { status: "ambiguous", candidates: people.length } : { status: "not-found" };
}

const PROFILE_FIELDS = "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation";

export async function fetchMe(): Promise<DirectoryPerson> {
  const result = await Office365UsersService.MyProfile_V2(PROFILE_FIELDS);
  if (!result.success) {
    console.error("my profile failed", result.error);
    throw result.error;
  }
  const me = fromGraph((result.data ?? {}) as Record<string, unknown>);
  if (!me) throw new Error("The directory returned an unexpected profile.");
  return me;
}

function isNotFound(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { status?: unknown }).status === 404;
}

/** A person by their Entra ID (the ID a linked Crawler stores), or null when the directory doesn't know that ID. Fails like the other lookups otherwise. */
export async function fetchPerson(id: string): Promise<DirectoryPerson | null> {
  const result = await Office365UsersService.UserProfile_V2(id, PROFILE_FIELDS);
  if (!result.success) {
    if (isNotFound(result.error)) return null;
    console.warn("profile lookup failed", result.error);
    throw result.error;
  }
  return fromGraph((result.data ?? {}) as Record<string, unknown>);
}

export async function fetchManager(id: string): Promise<DirectoryPerson | null> {
  const result = await Office365UsersService.Manager_V2(id, PROFILE_FIELDS);
  if (!result.success) {
    if (isNotFound(result.error)) return null;
    console.error("manager lookup failed", result.error);
    throw result.error;
  }
  return fromGraph((result.data ?? {}) as Record<string, unknown>);
}

// Direct reports: the operation exposes no continuation parameter, so one
// page (up to 200 people) is the whole contract.
export async function fetchDirectReports(id: string): Promise<DirectoryPerson[]> {
  const result = await Office365UsersService.DirectReports_V2(id, PROFILE_FIELDS, 200);
  if (!result.success) {
    if (isNotFound(result.error)) return [];
    console.error("direct reports lookup failed", result.error);
    throw result.error;
  }
  return listOf(result.data)
    .map(fromGraph)
    .filter((p): p is DirectoryPerson => p !== null);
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
 * by level (breadth first, a few lookups at a time). Stops at ORG_MAX_DEPTH
 * levels or ORG_MAX_PEOPLE people and says so.
 */
export async function fetchOrgTree(rootId: string): Promise<OrgTree> {
  const members: OrgMember[] = [];
  const seen = new Set<string>([rootId]);
  let level: { id: string; leadId: string }[] = [{ id: rootId, leadId: "" }];
  let truncated = false;
  for (let depth = 1; depth <= ORG_MAX_DEPTH && level.length > 0; depth++) {
    const next: { id: string; leadId: string }[] = [];
    for (let i = 0; i < level.length; i += 5) {
      const batch = level.slice(i, i + 5);
      const reports = await Promise.all(batch.map((m) => fetchDirectReports(m.id)));
      batch.forEach((m, j) => {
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
    }
    if (depth === ORG_MAX_DEPTH && next.length > 0) truncated = true;
    level = next;
  }
  return { members, truncated };
}

/** Profile photo as a data: URL (the only image source the player allows), or null. */
export async function fetchPhoto(id: string): Promise<string | null> {
  const result = await Office365UsersService.UserPhoto_V2(id);
  if (!result.success) return null; // no photo set is normal
  return photoDataUrl(result.data);
}

// Base64 text of an image (PNG, JPEG or GIF), bare or as a data: URL.
const IMAGE_BASE64 = /^\s*(data:image\/[\w.+-]+;base64,)?(iVBOR|\/9j\/|R0lG)[A-Za-z0-9+/\s]*=*\s*$/;

/**
 * A photo the connector returned, as a data: URL, or null when it isn't one. The data SDK hands back
 * an image as bytes (a Uint8Array, since @microsoft/cmr-apps 1.1.0) or as base64 text, bare or as a
 * data: URL (earlier SDKs). When the host sends the image as base64 text without saying so, cmr-apps
 * hands back that text's bytes: those are read as the text they are (an image's own bytes never are).
 */
export function photoDataUrl(data: unknown): string | null {
  let b64 = "";
  if (typeof data === "string") b64 = data.startsWith("data:") ? data.slice(data.indexOf(",") + 1) : data;
  else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    if (IMAGE_BASE64.test(bin)) return photoDataUrl(bin.trim());
    b64 = btoa(bin);
  }
  b64 = b64.replace(/\s+/g, "");
  if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return null;
  const mime = b64.startsWith("iVBOR") ? "image/png" : b64.startsWith("R0lG") ? "image/gif" : "image/jpeg";
  return `data:${mime};base64,${b64}`;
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
  const result = await Office365UsersService.SearchUserV2(term, top, true);
  if (!result.success) {
    console.warn("directory search failed", result.error);
    throw result.error;
  }
  return listOf(result.data)
    .map(fromV1)
    .filter((p): p is DirectoryPerson => p !== null)
    .slice(0, top);
}
