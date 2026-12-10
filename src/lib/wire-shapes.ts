// The shapes that cross the wire, defined once for both sides (spec #94): the page's area Interfaces and the program's typed
// calls. Types only, with no imports: the program takes them with a type-only import, which Node erases, so staging copies
// only the program's folder. Each area Module re-exports its own (src/lib/drive.ts for Files, src/lib/directory.ts for the
// Directory). The test lint holds this Module to types only (tests/lint/check.mjs, rule 8).

/* ---------- Files ---------- */

/** A file opened for a read-modify-write: its text and an opaque version. Only the Drive Module's loop reads the version. */
export interface OpenedFile {
  text: string;
  /** Opaque: under Microsoft 365 the file's item id (the last writer wins), on this computer its version tag. */
  version: string;
}

/**
 * What a write expects to find. "any": whatever is there, or nothing (the file is created or replaced). "absent": no file
 * (a file that is there answers "exists"). A version: the copy opened with that version (a newer copy answers "changed"
 * where the Adapter checks versions).
 */
export type WriteExpectation = "any" | "absent" | { version: string };

/** done: the text is saved. exists: "absent" was expected and a file is there. changed: the version is not the file's latest. */
export type WriteAnswer = "done" | "exists" | "changed";

/** Where a file is: its drive and its id (the workbook lookup needs both). */
export interface LocatedFile {
  id: string;
  /** The drive that holds it, as the route names it: under Microsoft 365 the connector's file locator, which carries the drive id. */
  drive: string;
}

export interface FileReadOptions {
  /**
   * The roster files' rule for "missing": only an explicit 404 status is a missing file, and every other failure is thrown.
   * An Adapter without that rule (Graph's 404 is its only "missing") reads the same with it or without it.
   */
  roster?: boolean;
}

/** What a Files Adapter declares; contract cases branch on it. */
export interface FilesCapabilities {
  /** True when a write with a version fails as "changed" on a newer copy; false when the last writer wins. */
  versionedWrites: boolean;
}

/**
 * The Files Interface: the Manager's OneDrive files and the SharePoint files the app reads or saves, as text.
 *
 * A missing file is a value (null), never a failure. Every other failure is thrown once, as the route says it, for the
 * connector-error Module to read. The error modes: not found (thrown only where a missing file is not a value: a read by
 * item id after a lookup, a write to a version whose file is gone), conflict or changed, throttled, sign-in, policy block,
 * and the route's own kinds.
 */
export interface Files {
  readonly capabilities: FilesCapabilities;
  /** A file's text, or null when it is missing. */
  read(path: string, options?: FileReadOptions): Promise<string | null>;
  /** A file's text and its version, or null when it is missing. */
  open(path: string, options?: FileReadOptions): Promise<OpenedFile | null>;
  /** Saves the text when the file is as expected. A write expecting "any" always answers "done". */
  write(path: string, text: string, expect: WriteExpectation): Promise<WriteAnswer>;
  /** Deletes a file. A missing file counts as done. */
  remove(path: string): Promise<void>;
  /** Where a file is, or null when it is missing. */
  locate(path: string): Promise<LocatedFile | null>;
  /** A file's text by SharePoint site and path, or null when it is missing. */
  readSharePoint(site: string, path: string): Promise<string | null>;
  /** Replaces a file's text by SharePoint site and path, creating the file when it is missing. */
  writeSharePoint(site: string, path: string, text: string): Promise<void>;
}

/**
 * The Files calls as they cross the wire, keyed "<area>.<method>" like a connector's "<table>.<operation>": the arguments
 * each takes and the result it answers with (the program's handler table is typed over this list). The roster option never
 * leaves the page: it is the Microsoft 365 route's rule, and the program has only Graph's 404.
 */
export interface FilesCalls {
  "files.read": { args: { path: string }; result: string | null };
  "files.open": { args: { path: string }; result: OpenedFile | null };
  "files.write": { args: { path: string; text: string; expect: WriteExpectation }; result: WriteAnswer };
  "files.remove": { args: { path: string }; result: null };
  "files.locate": { args: { path: string }; result: LocatedFile | null };
  "files.readSharePoint": { args: { site: string; path: string }; result: string | null };
  "files.writeSharePoint": { args: { site: string; path: string; text: string }; result: null };
}

/* ---------- Directory ---------- */

/** A person in the Microsoft Entra ID directory, as the app shows them. A field the directory leaves out is "". */
export interface DirectoryPerson {
  /** Their Entra ID. */
  id: string;
  displayName: string;
  givenName: string;
  /** Their mail address, or their sign-in name when they have none. */
  mail: string;
  jobTitle: string;
  department: string;
  office: string;
}

/** What a Directory Adapter declares; contract cases branch on it. */
export interface DirectoryCapabilities {
  /** The most people one person's reports list: under Microsoft 365 the connector's one page of 200 (issue #88); null when everyone is listed. */
  reportsCap: number | null;
}

/**
 * The Directory Interface: Microsoft Entra ID lookups, with the signed-in Manager's own permissions. The directory Module sits above
 * it and keeps the org walk (breadth first, 5 levels, 500 people, the truncation note), name matching and the person shape.
 *
 * Expected absence is a value, never a failure: no manager, no photo and an Entra ID the directory doesn't know come back as null, and
 * an unknown person's reports as an empty list. Every other failure is thrown once, as the route says it, for the connector-error
 * Module to read. The error modes: refused, throttled, sign-in, policy block, an answer the route cannot read, and the route's own
 * kinds. Each Adapter decides what "missing" is, and its own edges: on Microsoft 365 a refused manager lookup is thrown, and a photo
 * is null whenever the connector answers with a failure (a connector call that rejects is thrown).
 */
export interface Directory {
  readonly capabilities: DirectoryCapabilities;
  /** The signed-in Manager's own profile. */
  me(): Promise<DirectoryPerson>;
  /**
   * One person by their Entra ID, or null when the directory doesn't know that ID: the lookup release 1.14.0 added (#81), which finds
   * a linked Crawler by who they are.
   */
  person(id: string): Promise<DirectoryPerson | null>;
  /**
   * The reports of a whole level of people: one list per Entra ID, in the order given, each in the order the directory lists them
   * and at most `capabilities.reportsCap` long. A person the directory doesn't know has an empty list. One failure fails the level.
   */
  reports(ids: readonly string[]): Promise<DirectoryPerson[][]>;
  /** A person's manager, or null when they have none. */
  manager(id: string): Promise<DirectoryPerson | null>;
  /** The people a name or sign-in address the Manager is typing matches, asking the directory for at most `limit`. */
  search(term: string, limit: number): Promise<DirectoryPerson[]>;
  /** A person's profile photo as a data: URL (the only image source the player allows), or null when they have none. */
  photo(id: string): Promise<string | null>;
}

/** The Directory calls as they cross the wire, keyed "directory.<method>" (see FilesCalls). */
export interface DirectoryCalls {
  "directory.me": { args: Record<string, never>; result: DirectoryPerson };
  "directory.person": { args: { id: string }; result: DirectoryPerson | null };
  "directory.reports": { args: { ids: string[] }; result: DirectoryPerson[][] };
  "directory.manager": { args: { id: string }; result: DirectoryPerson | null };
  "directory.search": { args: { term: string; limit: number }; result: DirectoryPerson[] };
  "directory.photo": { args: { id: string }; result: string | null };
}
