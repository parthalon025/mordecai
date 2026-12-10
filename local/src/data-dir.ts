// The program's own data folder (docs/specs/local-route.md, section 8): where it is, how it is protected and how that
// is checked on every start. Pure rules here (the Windows saved-permission-text parser, the macOS mode rules) and the
// start-up steps over injected ports; the real Adapter that runs Windows' tools and reads the disk is
// data-dir-node.ts. There is no way to point the program at another folder: nothing here reads a setting or the
// environment for the folder's place beyond the operating system's own per-user folder.

import path from "node:path";

/**
 * The one sentence a failed check, a failed tool or unreadable output ends the program with (exit code 4). It says what
 * is true in every one of those cases: the program could not confirm the folder is the person's alone.
 */
export const FOLDER_OPEN_SENTENCE = "Mordecai couldn't confirm that only you can open its settings folder on this computer. Ask IT to reinstall Mordecai for your account.";
export const FOLDER_PLACE_SENTENCE = "Mordecai couldn't find a place for its settings on this computer. Ask IT to reinstall Mordecai for your account.";
export const FOLDER_UNSUPPORTED_SENTENCE = "Mordecai on this computer works on Windows and macOS only.";
export const DATA_DIR_EXIT = 4;

/** A person's own SID: a domain or local account (S-1-5-21-…) or an Entra-only account (S-1-12-1-…). */
const PERSON_SID = /^S-1-(?:5-21|12-1)-\d+(?:-\d+)+$/;
/** The folder's mode: the person reads, writes and opens it, nobody else anything. On Windows Node ignores it, and the saved permissions do that work. */
const FOLDER_MODE = 0o700;
const SYSTEM_SID = "S-1-5-18";
const ADMINISTRATORS_SID = "S-1-5-32-544";
/** The short names SDDL gives the two accounts besides the person that may open the folder. */
const SDDL_ALIASES: Record<string, string> = { SY: SYSTEM_SID, BA: ADMINISTRATORS_SID };
/** "Full access" as SDDL writes it: its short code or its mask. */
const FULL_CONTROL = new Set(["FA", "0X1F01FF"]);

/**
 * The person's SID from `whoami /user /fo csv /nh` ("DOMAIN\name","S-1-5-21-…"), or null when the output is anything else.
 */
export function parseWhoamiSid(output: string): string | null {
  const m = /^"[^"]*","([^",]*)"\s*$/.exec(output.trim());
  return m && PERSON_SID.test(m[1]!) ? m[1]! : null;
}

/**
 * True when the text `icacls <folder> /save <file>` wrote (the folder's name, then its permissions as SDDL) shows a
 * folder only the person, the system and administrators can open: a protected list (no inheritance), only allow
 * entries of those three, none inherited, and full control for the person. Anything else, text that is not that
 * output included, is false.
 */
export function isPersonOnlySddl(text: string, personSid: string): boolean {
  if (!PERSON_SID.test(personSid)) return false;
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
  if (lines.length !== 2) return false;
  const m = /^D:([A-Z]*)((?:\([^()]*\))*)$/.exec(lines[1]!);
  if (!m || !m[1]!.includes("P")) return false;
  const entries = [...m[2]!.matchAll(/\(([^()]*)\)/g)].map((e) => e[1]!.split(";"));
  const me = personSid.toUpperCase();
  const allowed = new Set([me, SYSTEM_SID, ADMINISTRATORS_SID]);
  let personHasFullControl = false;
  for (const fields of entries) {
    if (fields.length !== 6) return false;
    const [type, flags, rights, objectGuid, inheritedGuid, who] = fields as [string, string, string, string, string, string];
    if (type !== "A" || objectGuid !== "" || inheritedGuid !== "") return false;
    const flagPairs: string[] = flags.match(/../g) ?? [];
    if (flagPairs.includes("ID")) return false;
    const sid = (SDDL_ALIASES[who.toUpperCase()] ?? who).toUpperCase();
    if (!allowed.has(sid)) return false;
    if (sid === me && FULL_CONTROL.has(rights.toUpperCase())) personHasFullControl = true;
  }
  return personHasFullControl;
}

/** What lstat says about the folder (not about what a link points at). */
export interface FolderStat {
  isDirectory: boolean;
  isSymbolicLink: boolean;
  uid: number;
  mode: number;
}

/** macOS: a real folder (never a symlink), owned by the person, with no permission bit beyond FOLDER_MODE (0700). */
export function macFolderOk(st: FolderStat, uid: number): boolean {
  return st.isDirectory && !st.isSymbolicLink && st.uid === uid && (st.mode & 0o777 & ~FOLDER_MODE) === 0;
}

export interface ToolResult {
  code: number;
  stdout: Uint8Array;
}

/** What a start needs from the computer; data-dir-node.ts is the real Adapter, a logic suite supplies a fake disk and fake tools. */
export interface DataDirPorts {
  /** process.platform. */
  platform: string;
  env: Record<string, string | undefined>;
  /** The person's home folder (os.homedir()). */
  home: string;
  /** process.getuid() where there is one (macOS), else null. */
  uid: number | null;
  /** Runs one of Windows' own tools with the data folder as its working folder; the Adapter spawns it by its System32 path, never by bare name. */
  runTool(tool: "whoami" | "icacls", args: string[], cwd: string): Promise<ToolResult>;
  fs: {
    /** lstat: what is at the path itself (a link is not followed); null when nothing is there. */
    lstat(p: string): FolderStat | null;
    /** Makes the folder and its parents. */
    mkdir(p: string, mode: number): void;
    chmod(p: string, mode: number): void;
    readFile(p: string): Uint8Array;
    rm(p: string): void;
  };
}

export type DataDirResult = { ok: true; dir: string } | { ok: false; sentence: string };

const FOLDER_NAMES = ["Mordecai", "OnThisComputer"] as const;
const ACL_CHECK_FILE = "acl-check.txt";

/** Where the folder is: under the person's local application data on Windows, under Application Support in their Library on macOS; null when the system gives no such place. */
export function dataDirPath(platform: string, env: Record<string, string | undefined>, home: string): string | null {
  if (platform === "win32") {
    const base = env.LOCALAPPDATA;
    return base && path.win32.isAbsolute(base) ? path.win32.join(base, ...FOLDER_NAMES) : null;
  }
  if (platform === "darwin") return home && path.posix.isAbsolute(home) ? path.posix.join(home, "Library", "Application Support", ...FOLDER_NAMES) : null;
  return null;
}

const fail = (sentence: string): DataDirResult => ({ ok: false, sentence });

/**
 * The start-up step: makes the folder (protected from the first moment) when it is not there, and on every start
 * checks it. A failed check, a failed tool and output that cannot be read all end the same way, with
 * FOLDER_OPEN_SENTENCE: nothing is written to a folder that cannot be trusted, and a loosened folder is never
 * quietly repaired (the person's IT reinstalls it).
 */
export async function prepareDataDir(ports: DataDirPorts): Promise<DataDirResult> {
  if (ports.platform !== "win32" && ports.platform !== "darwin") return fail(FOLDER_UNSUPPORTED_SENTENCE);
  const dir = dataDirPath(ports.platform, ports.env, ports.home);
  if (!dir) return fail(FOLDER_PLACE_SENTENCE);
  try {
    return ports.platform === "win32" ? await prepareWindows(ports, dir) : prepareMac(ports, dir);
  } catch {
    return fail(FOLDER_OPEN_SENTENCE);
  }
}

function prepareMac(ports: DataDirPorts, dir: string): DataDirResult {
  if (ports.uid === null) return fail(FOLDER_OPEN_SENTENCE);
  if (!ports.fs.lstat(dir)) {
    ports.fs.mkdir(dir, FOLDER_MODE);
    ports.fs.chmod(dir, FOLDER_MODE);
  }
  const st = ports.fs.lstat(dir);
  return st && macFolderOk(st, ports.uid) ? { ok: true, dir } : fail(FOLDER_OPEN_SENTENCE);
}

async function prepareWindows(ports: DataDirPorts, dir: string): Promise<DataDirResult> {
  let st = ports.fs.lstat(dir);
  const fresh = st === null;
  if (fresh) {
    ports.fs.mkdir(dir, FOLDER_MODE);
    st = ports.fs.lstat(dir);
  }
  // A link (a junction or symlink) in the folder's place is not the folder.
  if (!st || !st.isDirectory || st.isSymbolicLink) return fail(FOLDER_OPEN_SENTENCE);
  const who = await ports.runTool("whoami", ["/user", "/fo", "csv", "/nh"], dir);
  const sid = who.code === 0 ? parseWhoamiSid(new TextDecoder().decode(who.stdout)) : null;
  if (!sid) return fail(FOLDER_OPEN_SENTENCE);
  if (fresh) {
    const grant = await ports.runTool("icacls", [dir, "/inheritance:r", "/grant:r", `*${sid}:(OI)(CI)F`, `*${SYSTEM_SID}:(OI)(CI)F`, `*${ADMINISTRATORS_SID}:(OI)(CI)F`, "/q"], dir);
    if (grant.code !== 0) return fail(FOLDER_OPEN_SENTENCE);
  }
  const file = path.win32.join(dir, ACL_CHECK_FILE);
  try {
    const saved = await ports.runTool("icacls", [dir, "/save", file, "/q"], dir);
    if (saved.code !== 0) return fail(FOLDER_OPEN_SENTENCE);
    const text = new TextDecoder("utf-16le").decode(ports.fs.readFile(file));
    return isPersonOnlySddl(text, sid) ? { ok: true, dir } : fail(FOLDER_OPEN_SENTENCE);
  } finally {
    try {
      ports.fs.rm(file);
    } catch {
      // Nothing was written, or it is already gone.
    }
  }
}
