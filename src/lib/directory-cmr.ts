import { Office365UsersService } from "../../generated";
import type { Directory, DirectoryPerson } from "@/lib/wire-shapes";

// The Microsoft 365 route's Directory Adapter (CMR, spec #94): the Directory Interface (src/lib/wire-shapes.ts) over the Office 365
// Users connector, through the signed-in Manager's own connection. It takes its connector calls as an injected record in the
// connector's result shape (the generated client by default; a scripted record in the logic suites) and keeps the calls main made
// (tests/gen/lib/fixtures/directory-calls.ts recorded them): every lookup asks for the eight profile fields, one person's reports are
// asked for at most 200 at a time (the connector has no next page, so 200 is the cap it declares, issue #88), and a level's reports
// are asked for in waves of 5. It owns what a connector failure means here: only a 404 status is "missing" (no manager, an unknown
// Entra ID, an unknown person's reports); any other failure is thrown as it came, a refused manager lookup included. A photo is
// nothing whenever the connector answers with a failure, while a connector call that rejects is thrown, as main always did. It turns
// the connector's answers into the person shape and a photo into a data: URL. It imports only the generated client and the wire
// Module (tests/lint/check.mjs, rule 8).

/** A connector operation's answer. */
export interface UsersResult<T> {
  success: boolean;
  data?: T;
  error?: unknown;
}

/** The six Office 365 Users operations the directory makes, with the connector's arguments, in its result shape. */
export interface UsersCalls {
  myProfile(fields: string): Promise<UsersResult<unknown>>;
  profile(id: string, fields: string): Promise<UsersResult<unknown>>;
  manager(id: string, fields: string): Promise<UsersResult<unknown>>;
  directReports(id: string, fields: string, top: number): Promise<UsersResult<unknown>>;
  search(term: string, top: number, termRequired: boolean): Promise<UsersResult<unknown>>;
  photo(id: string): Promise<UsersResult<unknown>>;
}

const connectorUsers: UsersCalls = {
  myProfile: (fields) => Office365UsersService.MyProfile_V2(fields),
  profile: (id, fields) => Office365UsersService.UserProfile_V2(id, fields),
  manager: (id, fields) => Office365UsersService.Manager_V2(id, fields),
  directReports: (id, fields, top) => Office365UsersService.DirectReports_V2(id, fields, top),
  search: (term, top, termRequired) => Office365UsersService.SearchUserV2(term, top, termRequired),
  photo: (id) => Office365UsersService.UserPhoto_V2(id),
};

/** The fields every lookup asks for. */
const PROFILE_FIELDS = "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation";
/** The most reports one request asks for: the connector's operation has no continuation, so one page is the whole answer. */
const REPORTS_CAP = 200;
/** How many people's reports are asked for at once. */
const WAVE = 5;

/* ---------- Decoding the connector's shapes ---------- */

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** A person from the search operation's shape (capitalised field names), or null when it names no id. */
function fromSearch(u: Record<string, unknown>): DirectoryPerson | null {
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

/** A person from the profile operations' shape (Graph's field names), or null when it names no id. */
function fromProfile(u: Record<string, unknown>): DirectoryPerson | null {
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

/** The entries of a list answer: a plain list or a { value } list. Anything else is an answer the directory should not give. */
function listOf(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === "object" && Array.isArray((data as { value?: unknown }).value)) {
    return (data as { value: Record<string, unknown>[] }).value;
  }
  throw new Error("The directory returned an unexpected response.");
}

/** The people in a list answer; an entry with no id is left out. */
const peopleIn = (data: unknown, from: (u: Record<string, unknown>) => DirectoryPerson | null): DirectoryPerson[] =>
  listOf(data).map(from).filter((p): p is DirectoryPerson => p !== null);

// Base64 text of an image (PNG, JPEG or GIF), bare or as a data: URL.
const IMAGE_BASE64 = /^\s*(data:image\/[\w.+-]+;base64,)?(iVBOR|\/9j\/|R0lG)[A-Za-z0-9+/\s]*=*\s*$/;

/**
 * A photo the connector returned, as a data: URL, or null when it isn't one. The data SDK hands back an image as bytes (a Uint8Array,
 * since @microsoft/cmr-apps 1.1.0) or as base64 text, bare or as a data: URL (earlier SDKs). When the host sends the image as base64
 * text without saying so, cmr-apps hands back that text's bytes: those are read as the text they are (an image's own bytes never are).
 */
function photoDataUrl(data: unknown): string | null {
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

/* ---------- What a connector failure means ---------- */

/** The directory's rule for "missing": only a 404 status. A message that says "not found" is not enough. */
const isMissing = (error: unknown): boolean => !!error && typeof error === "object" && (error as { status?: unknown }).status === 404;

/** A person from a profile lookup, or null when the directory says they are missing or the answer names no id. */
function personOrNothing(result: UsersResult<unknown>): DirectoryPerson | null {
  if (!result.success) {
    if (isMissing(result.error)) return null;
    throw result.error;
  }
  return fromProfile((result.data ?? {}) as Record<string, unknown>);
}

/**
 * The CMR Directory Adapter over a record of Office 365 Users connector calls. The default is the generated client; the logic suites
 * pass a scripted record.
 */
export function createDirectory(users: UsersCalls = connectorUsers): Directory {
  /** One person's reports, or an empty list when the directory doesn't know them. */
  const reportsOf = async (id: string): Promise<DirectoryPerson[]> => {
    const result = await users.directReports(id, PROFILE_FIELDS, REPORTS_CAP);
    if (!result.success) {
      if (isMissing(result.error)) return [];
      throw result.error;
    }
    return peopleIn(result.data, fromProfile);
  };
  return {
    capabilities: { reportsCap: REPORTS_CAP },
    async me() {
      const result = await users.myProfile(PROFILE_FIELDS);
      if (!result.success) throw result.error;
      const me = fromProfile((result.data ?? {}) as Record<string, unknown>);
      if (!me) throw new Error("The directory returned an unexpected profile.");
      return me;
    },
    async person(id) {
      return personOrNothing(await users.profile(id, PROFILE_FIELDS));
    },
    async reports(ids) {
      const lists: DirectoryPerson[][] = [];
      for (let i = 0; i < ids.length; i += WAVE) lists.push(...(await Promise.all(ids.slice(i, i + WAVE).map(reportsOf))));
      return lists;
    },
    async manager(id) {
      return personOrNothing(await users.manager(id, PROFILE_FIELDS));
    },
    async search(term, limit) {
      const result = await users.search(term, limit, true);
      if (!result.success) throw result.error;
      return peopleIn(result.data, fromSearch);
    },
    async photo(id) {
      const result = await users.photo(id);
      if (!result.success) return null; // no photo set is normal
      return photoDataUrl(result.data);
    },
  };
}
