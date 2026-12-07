import { THEME_COACHING } from "@/lib/coaching";
import { circleShortNames, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { formatDate } from "@/lib/development";
import { lastDate, newId, notesFor, openFollowUps, type FollowUp, type OneOnOneNote, type PersonNotes, type Recognition } from "@/lib/manager-notes";
import { circleGap, circleName, circleOf, circleTally, type CircleId } from "@/lib/paths";
import { recognitionStyle, type RecognitionStyle } from "@/lib/playbook";
import { isNatural } from "@/lib/ranks";
import { firstName, type Person } from "@/lib/roster";
import { countWord } from "@/lib/text";
import { fill } from "@/lib/skin";

// What the private Recognition and Duel log (1:1 notes) sections show, and the
// records their forms save. Private to the manager: the records go only to the
// notes file (manager-notes), never the roster, emails, PDFs or the handoff guide.

export const SAVE_ERROR = "Couldn't save to OneDrive. Try again.";

const IDEAS = 3;
const RECENT = 3;
const HISTORY = 3;

/* ---------- Recognition ---------- */

export interface RecognitionView {
  first: string;
  style: RecognitionStyle;
  /** Ideas from their natural themes (up to three). */
  ideas: { theme: string; text: string }[];
  /** Collapsed line: last date, style and the circles once any are tagged. */
  summary: string;
  /** "Last recognized Oct 1, 2026", or "No recognition logged yet." */
  last: string;
  /** The latest few, newest first. */
  recent: { id: string; text: string }[];
  /** "Solo 1 · Assist 0 · Combo 2" once any are tagged, else "". */
  circles: string;
  /** The circle still missing once two are tagged, else "". */
  gap: string;
  /** Until one is tagged, how tagging helps; "" when the company has no circles of impact. */
  tagHint: string;
  tally: Record<CircleId, number>;
}

const circlesLine = (tally: Record<CircleId, number>) => circlesOfImpact().map((c) => `${c.name} ${tally[c.id]}`).join(" · ");

/** "Tag recognition Solo, Assist or Combo to track all three circles of impact for Connect." */
function tagHint(): string {
  const n = circlesOfImpact().length;
  if (!n) return "";
  const perf = performanceConversation();
  const games = circleShortNames();
  if (!games.length) return `Tag recognition by circle of impact to track all ${countWord(n)}${perf ? ` for ${perf.name}` : ""}.`;
  const list = games.length < 2 ? games[0] : `${games.slice(0, -1).join(", ")} or ${games[games.length - 1]}`;
  return `Tag recognition ${list} to track all ${countWord(games.length)} circles of impact${perf ? ` for ${perf.name}` : ""}.`;
}

export function recognitionView(person: Person, all: Record<string, PersonNotes> | undefined): RecognitionView {
  const perf = performanceConversation();
  const style = recognitionStyle(person);
  const log = notesFor(all, person.name).recognitions;
  const last = lastDate(log);
  const tally = circleTally(log);
  const gap = circleGap(tally);
  const tagged = circlesOfImpact().some((c) => (tally[c.id] ?? 0) > 0);
  return {
    first: firstName(person.name),
    style,
    ideas: person.themes
      .filter((t) => isNatural(t.rank) && THEME_COACHING[t.theme])
      .slice(0, IDEAS)
      .map((t) => ({ theme: t.theme, text: THEME_COACHING[t.theme]!.recognize })),
    summary: `${last ? `Last recognized ${formatDate(last, "MMM d")}` : "Not recognized yet"} · ${style.label}${tagged ? ` · ${circlesLine(tally)}` : ""}`,
    last: last ? `Last recognized ${formatDate(last, "MMM d, yyyy")}` : "No recognition logged yet.",
    recent: log.slice(0, RECENT).map((r) => ({
      id: r.id,
      text: `${formatDate(r.date, "MMM d")} · ${circleOf(r.circle) ? `${circleOf(r.circle)!.name} · ` : ""}${r.how}`,
    })),
    circles: tagged ? circlesLine(tally) : "",
    gap: gap ? `No ${circleName(gap)} logged yet. Look for one${perf ? ` before their ${perf.name}` : ""}.` : "",
    tagHint: tagHint(),
    tally,
  };
}

/** The recognition to save, or null when nothing was written. */
export function recognitionDraft(how: string, circle: CircleId | "", today: string): Recognition | null {
  if (!how.trim()) return null;
  return { id: newId(), date: today, how: how.trim(), ...(circle ? { circle } : {}) };
}

/** After a save: whether all three circles are now recognized (Full Combo), and the toast. */
export function recognitionSaved(
  tally: Record<CircleId, number>,
  circle: CircleId | "",
  name: string,
): { fullCombo: boolean; title: string; description: string } {
  const after: Record<CircleId, number> = { ...tally, ...(circle ? { [circle]: (tally[circle] ?? 0) + 1 } : {}) };
  return {
    fullCombo: circlesOfImpact().length > 0 && circlesOfImpact().every((c) => !!after[c.id]),
    title: "Recognition logged",
    description: circleOf(circle) ? `${name} · ${circleName(circle)}` : name,
  };
}

/* ---------- Duel log (1:1 notes) ---------- */

export interface NoteForm {
  date: string;
  talked: string;
  quest: string;
  /** One per line; leading "-", "*" or "•" is dropped. */
  followUps: string;
}

export const canSaveNote = (f: NoteForm): boolean => Boolean(f.date && (f.talked.trim() || f.quest.trim() || f.followUps.trim()));

/** The note to save, or null when it has no date or nothing written. */
export function noteDraft(f: NoteForm): OneOnOneNote | null {
  if (!canSaveNote(f)) return null;
  return {
    id: newId(),
    date: f.date,
    talked: f.talked.trim(),
    quest: f.quest.trim(),
    followUps: f.followUps
      .split("\n")
      .map((l) => l.replace(/^[-*•]\s*/, "").trim())
      .filter(Boolean)
      .map((text) => ({ id: newId(), text, done: false })),
  };
}

export interface DuelLogView {
  first: string;
  /** Collapsed line, including while the notes load. */
  summary: string;
  /** Open follow-ups, oldest note first, with "· from Oct 1". */
  open: { noteId: string; item: FollowUp; from: string }[];
  /** Notes shown in History, newest first. */
  shown: OneOnOneNote[];
  total: number;
  /** "Show all 5" / "Show fewer", or "" when everything fits. */
  toggle: string;
}

export function duelLogView(name: string, all: Record<string, PersonNotes> | undefined, loading: boolean, showAll: boolean): DuelLogView {
  const first = firstName(name);
  const mine = notesFor(all, name);
  const open = openFollowUps(mine);
  const n = mine.notes.length;
  return {
    first,
    summary: loading
      ? "Loading your notes…"
      : n === 0
        ? fill`No {duel:many} logged with ${first} yet.`
        : `${fill(n === 1 ? "1 {duel}" : `${n} {duel:many}`)} logged · last ${formatDate(lastDate(mine.notes), "MMM d")} · ${open.length === 1 ? "1 open follow-up" : `${open.length} open follow-ups`}`,
    open: open.map((o) => ({ noteId: o.noteId, item: o.item, from: `· from ${formatDate(o.date, "MMM d")}` })),
    shown: showAll ? mine.notes : mine.notes.slice(0, HISTORY),
    total: n,
    toggle: n > HISTORY ? (showAll ? "Show fewer" : `Show all ${n}`) : "",
  };
}

export const noteDateLabel = (date: string): string => formatDate(date, "EEE, MMM d, yyyy");
export const deleteNoteLabel = (date: string): string => `Delete the note from ${formatDate(date, "MMM d, yyyy")}`;

export function deleteNotePrompt(date: string) {
  return {
    title: fill("Delete this {duel:plain} note?"),
    description: `The note from ${formatDate(date, "MMM d, yyyy")} and its follow-ups will be removed.`,
    confirmLabel: "Delete",
    destructive: true,
  };
}
