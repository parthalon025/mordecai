import { nameKey } from "@/lib/names";
import { mutateJson, readJson } from "@/lib/drive";
import type { CircleId, PathId } from "@/lib/paths";

// The manager's private 1:1 notes and recognition log. Kept in its own file,
// apart from Gestalt's roster, and never included in emails, PDFs or the
// handoff guide.
export const NOTES_PATH = "/Team Strengths Tracker/manager-notes.json";

export interface FollowUp {
  id: string;
  text: string;
  done: boolean;
}

export interface OneOnOneNote {
  id: string;
  date: string; // yyyy-MM-dd
  talked: string;
  quest: string; // how their quest is going, or ""
  followUps: FollowUp[];
}

export interface Recognition {
  id: string;
  date: string; // yyyy-MM-dd
  how: string;
  /** Which circle of impact it recognized (at Microsoft: Solo, Assist or Combo); kept even when the Company model no longer has it. */
  circle?: CircleId;
}

export type ReadinessLevel = "new" | "struggling" | "capable" | "ready";

export interface PersonNotes {
  notes: OneOnOneNote[];
  recognitions: Recognition[];
  /** How ready they are for their current goal (drives the coaching style), and when you set it. */
  readiness: { level: ReadinessLevel; date: string } | null;
  /** What they want next (their leadership path), from your last career conversation. */
  path: { id: PathId; date: string } | null;
  /** A private log of changes you made: path, readiness and quest updates. */
  log: LogEntry[];
}

export interface LogEntry {
  date: string; // yyyy-MM-dd
  kind: "path" | "readiness" | "quest";
  text: string;
}

interface NotesFile {
  version: 1;
  people: Record<string, PersonNotes>;
}

const EMPTY: NotesFile = { version: 1, people: {} };
const EMPTY_PERSON: PersonNotes = { notes: [], recognitions: [], readiness: null, path: null, log: [] };
const LOG_KINDS: LogEntry["kind"][] = ["path", "readiness", "quest"];
const LOG_MAX = 200;
const LEVELS: ReadinessLevel[] = ["new", "struggling", "capable", "ready"];
/** Any saved circle id is kept, even one the current Company model doesn't have, so a model change loses nothing. */
const isCircle = (id: unknown): id is CircleId => typeof id === "string" && !!id.trim() && id.length <= 40;
const PATH_OK: PathId[] = ["specialist", "lead", "guide", "crossroads"];
const key = nameKey;

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function normalizePerson(raw: unknown): PersonNotes {
  const o = (raw ?? {}) as Record<string, unknown>;
  const notes = Array.isArray(o.notes)
    ? o.notes.map((n) => {
        const x = (n ?? {}) as Record<string, unknown>;
        return {
          id: str(x.id) || newId(),
          date: str(x.date),
          talked: str(x.talked),
          quest: str(x.quest),
          followUps: Array.isArray(x.followUps)
            ? x.followUps.map((f) => {
                const y = (f ?? {}) as Record<string, unknown>;
                return { id: str(y.id) || newId(), text: str(y.text), done: y.done === true };
              })
            : [],
        };
      })
    : [];
  const recognitions = Array.isArray(o.recognitions)
    ? o.recognitions.map((r) => {
        const x = (r ?? {}) as Record<string, unknown>;
        const circle = isCircle(x.circle) ? x.circle : undefined;
        return { id: str(x.id) || newId(), date: str(x.date), how: str(x.how), ...(circle ? { circle } : {}) };
      })
    : [];
  const rd = (o.readiness ?? null) as Record<string, unknown> | null;
  const readiness =
    rd && LEVELS.includes(rd.level as ReadinessLevel) ? { level: rd.level as ReadinessLevel, date: str(rd.date) } : null;
  const pt = (o.path ?? null) as Record<string, unknown> | null;
  const path = pt && PATH_OK.includes(pt.id as PathId) ? { id: pt.id as PathId, date: str(pt.date) } : null;
  const log = Array.isArray(o.log)
    ? o.log
        .map((e) => {
          const x = (e ?? {}) as Record<string, unknown>;
          return { date: str(x.date), kind: x.kind as LogEntry["kind"], text: str(x.text) };
        })
        .filter((e) => LOG_KINDS.includes(e.kind) && e.date)
    : [];
  return { notes, recognitions, readiness, path, log };
}

const withLog = (p: PersonNotes, entry: LogEntry): PersonNotes => ({ ...p, log: [entry, ...p.log].slice(0, LOG_MAX) });

/** The newer of two dated single values; the first when the dates tie. */
const newer = <T extends { date: string }>(a: T | null, b: T | null): T | null => (a && b ? (b.date > a.date ? b : a) : a ?? b);

/** Two saved entries for one person (their keys differed only in spacing or case): every list keeps both, a single value keeps the newer. */
const mergeNotes = (a: PersonNotes, b: PersonNotes): PersonNotes => ({
  notes: [...a.notes, ...b.notes],
  recognitions: [...a.recognitions, ...b.recognitions],
  readiness: newer(a.readiness, b.readiness),
  path: newer(a.path, b.path),
  log: [...a.log, ...b.log].sort((x, y) => y.date.localeCompare(x.date)).slice(0, LOG_MAX),
});

/** Reads a saved file whole: every entry is re-keyed through nameKey, so a file saved under an older key (a double inner space) still finds its person. */
export function normalizeNotes(raw: unknown): NotesFile {
  const o = raw as Partial<NotesFile> | null;
  if (!o || typeof o !== "object" || !o.people || typeof o.people !== "object") return EMPTY;
  const people: Record<string, PersonNotes> = {};
  for (const [k, v] of Object.entries(o.people)) {
    const nk = key(k);
    const p = normalizePerson(v);
    people[nk] = nk in people ? mergeNotes(people[nk]!, p) : p;
  }
  return { version: 1, people };
}
const normalize = normalizeNotes;

export async function fetchNotes(): Promise<Record<string, PersonNotes>> {
  return normalize(await readJson<unknown>(NOTES_PATH, EMPTY)).people;
}

export function notesFor(all: Record<string, PersonNotes> | undefined, name: string): PersonNotes {
  return all?.[key(name)] ?? EMPTY_PERSON;
}

function changePerson(name: string, change: (p: PersonNotes) => PersonNotes): Promise<void> {
  return mutateJson<unknown>(NOTES_PATH, EMPTY, (cur) => {
    const f = normalize(cur);
    return { ...f, people: { ...f.people, [key(name)]: change(f.people[key(name)] ?? EMPTY_PERSON) } };
  });
}

const byDateDesc = <T extends { date: string }>(a: T, b: T) => b.date.localeCompare(a.date);

export function addNote(name: string, note: OneOnOneNote): Promise<void> {
  return changePerson(name, (p) => ({ ...p, notes: [note, ...p.notes].sort(byDateDesc) }));
}

export function deleteNote(name: string, id: string): Promise<void> {
  return changePerson(name, (p) => ({ ...p, notes: p.notes.filter((n) => n.id !== id) }));
}

export function setFollowUp(name: string, noteId: string, followUpId: string, done: boolean): Promise<void> {
  return changePerson(name, (p) => ({
    ...p,
    notes: p.notes.map((n) =>
      n.id === noteId ? { ...n, followUps: n.followUps.map((f) => (f.id === followUpId ? { ...f, done } : f)) } : n,
    ),
  }));
}

export function addRecognition(name: string, r: Recognition): Promise<void> {
  return changePerson(name, (p) => ({ ...p, recognitions: [r, ...p.recognitions].sort(byDateDesc) }));
}

export function setReadiness(name: string, level: ReadinessLevel | "", date: string, label = ""): Promise<void> {
  return changePerson(name, (p) =>
    withLog({ ...p, readiness: level ? { level, date } : null }, { date, kind: "readiness", text: level ? label || level : "Cleared" }),
  );
}

/** Note a quest change in the private log. */
export function logQuest(name: string, date: string, text: string): Promise<void> {
  return changePerson(name, (p) => withLog(p, { date, kind: "quest", text }));
}

export function setPath(name: string, id: PathId | "", date: string, label = ""): Promise<void> {
  return changePerson(name, (p) => withLog({ ...p, path: id ? { id, date } : null }, { date, kind: "path", text: id ? label || id : "Cleared" }));
}

/** Remove (ADR 0013): how many private notes these people have, each Duel note, recognition, and set Readiness and Path; anything on file counts at least once, so a person with only a log entry still shows. What removePersonNotes takes. */
export async function notesNaming(names: readonly string[]): Promise<number> {
  const keys = new Set(names.map(key));
  return Object.entries(await fetchNotes())
    .filter(([k]) => keys.has(key(k)))
    .reduce((n, [, p]) => n + Math.max(1, p.notes.length + p.recognitions.length + (p.readiness ? 1 : 0) + (p.path ? 1 : 0)), 0);
}

export function removePersonNotes(name: string): Promise<void> {
  return mutateJson<unknown>(NOTES_PATH, EMPTY, (cur) => {
    const f = normalize(cur);
    const people = { ...f.people };
    delete people[key(name)];
    return { ...f, people };
  });
}

/** Open follow-ups across all notes, oldest note first. */
export function openFollowUps(p: PersonNotes): { noteId: string; date: string; item: FollowUp }[] {
  return p.notes
    .flatMap((n) => n.followUps.filter((f) => !f.done && f.text.trim()).map((item) => ({ noteId: n.id, date: n.date, item })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function lastDate(items: { date: string }[]): string {
  return items.reduce((m, x) => (x.date > m ? x.date : m), "");
}
