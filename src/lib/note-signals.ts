import { daysSince } from "@/lib/playbook";
import type { PersonNotes } from "@/lib/manager-notes";
import type { PathId } from "@/lib/paths";

// Reads your own private duel (1:1) notes back to you: what you talked about
// last time, topics that keep coming up, words that may signal strain, and
// hints about what they want next. Everything stays on your screen. These are
// prompts to ask about, never conclusions about the person.

const STOP = new Set(
  (
    "about above after again against also although always among another anything around asked because been before being below between both " +
    "came cannot could didn does doing done down during each either else enough even ever every first from further gets getting give given " +
    "going good great have having here hers herself himself into itself just keep know last later less like made make many maybe more most " +
    "much must need needs next none once only other others ours over own quite rather really said same says seem should since some something " +
    "still such sure take talk talked than that their theirs them themselves then there these they thing things think this those though " +
    "through time today together told took toward under until upon very want wants week weeks well went were what when where whether which " +
    "while will with within without work would year years your yours yourself also okay yeah update updates discussed discuss chat call " +
    // wording-ok: words a note is matched on, never shown
    "meeting meetings duel follow followup check checkin"
  ).split(" "),
);

const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}'-]+/u)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w));

const noteText = (n: PersonNotes["notes"][number]) => `${n.talked} ${n.quest} ${n.followUps.map((f) => f.text).join(" ")}`;

/** The most recent note with something written in it. */
export function lastTalked(pn: PersonNotes): { date: string; text: string } | null {
  const n = pn.notes.find((x) => x.talked.trim() || x.quest.trim());
  if (!n) return null;
  const text = (n.talked.trim() || n.quest.trim()).replace(/\s+/g, " ");
  return { date: n.date, text: text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text };
}

/** Words that come up in two or more of the last six notes, most frequent first. */
export function recurringTopics(pn: PersonNotes, name: string, max = 3): { word: string; notes: number }[] {
  const own = new Set(tokens(name));
  const counts = new Map<string, number>();
  for (const n of pn.notes.slice(0, 6)) for (const w of new Set(tokens(noteText(n)))) if (!own.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([word, notes]) => ({ word, notes }));
}

// A trailing * matches any ending ("overwhelm*" finds "overwhelmed"); otherwise whole words only.
function cueRegex(cue: string): RegExp {
  const stem = cue.endsWith("*");
  const body = (stem ? cue.slice(0, -1) : cue).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}${stem ? "[\\p{L}\\p{N}'-]*" : "(?![\\p{L}\\p{N}])"}`, "iu");
}

const STRAIN = [
  "overwhelm*", "burnout", "burned out", "burnt out", "exhaust*", "stress*", "too much", "workload", "overload*", "swamped",
  "late nights", "working weekends", "tired", "anxious", "anxiety", "frustrat*", "struggl*", "quit", "quitting", "resign*",
  "unwell", "sick", "family emergency", "personal issue*", "can't keep up", "no time",
].map((c) => ({ c, re: cueRegex(c) }));

/** Words in recent notes that may signal strain, as written, with the date they came up. */
export function strainCues(pn: PersonNotes, today: string, withinDays = 45): { date: string; cue: string }[] {
  const out: { date: string; cue: string }[] = [];
  for (const n of pn.notes) {
    if (!n.date || daysSince(n.date, today) > withinDays) continue;
    const t = noteText(n);
    for (const { re } of STRAIN) {
      const m = re.exec(t);
      // name-ok: a cue phrase found in a note, not a person
      const cue = m?.[0].toLowerCase().replace(/\s+/g, " ");
      if (cue && !out.some((o) => o.cue === cue)) out.push({ date: n.date, cue });
    }
  }
  return out.slice(0, 3);
}

const PATH_CUES: Record<Exclude<PathId, "crossroads">, RegExp[]> = {
  guide: ["people manag*", "manager role", "become a manager", "managing people", "mentor*", "coaching", "hiring", "interview*", "direct reports", "lead people"].map(cueRegex),
  lead: ["lead the", "own the", "workstream*", "initiative*", "kickoff", "facilitat*", "organiz*", "project lead", "drive the"].map(cueRegex),
  specialist: ["deep dive", "expert*", "architect*", "certif*", "specialist", "technical depth", "research*", "mastery", "deepen*"].map(cueRegex),
};

/** Hints in your notes about what they might want next, as written. Hints, not conclusions. */
export function pathHints(pn: PersonNotes): { path: Exclude<PathId, "crossroads">; cues: { cue: string; date: string }[] }[] {
  const out: { path: Exclude<PathId, "crossroads">; cues: { cue: string; date: string }[] }[] = [];
  for (const path of Object.keys(PATH_CUES) as Exclude<PathId, "crossroads">[]) {
    const cues: { cue: string; date: string }[] = [];
    for (const n of pn.notes.slice(0, 10)) {
      const t = noteText(n);
      for (const re of PATH_CUES[path]) {
        // name-ok: a cue phrase found in a note, not a person
        const cue = re.exec(t)?.[0].toLowerCase().replace(/\s+/g, " ");
        if (cue && !cues.some((x) => x.cue === cue)) cues.push({ cue, date: n.date });
      }
    }
    if (cues.length) out.push({ path, cues: cues.slice(0, 3) });
  }
  return out.sort((a, b) => b.cues.length - a.cues.length);
}
