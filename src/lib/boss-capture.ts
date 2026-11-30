import { windowAt } from "@/lib/boss-engine";
import { APPROACH_IDS, type CountedLoadout, type DebriefAnswer, type RawResponse, type Session } from "@/lib/boss-types";
import type { Domain } from "@/lib/roster";
import { legacyPlan, pressedBy } from "@/lib/raid-tree";

// Capture (v1.6.0): the debrief vote after the Merge, values derived from
// votes without new questions, and the two-minute vote budget.

/** Splits debrief-window responses from loadout responses; the debrief keeps each Crawler's latest. */
export function splitDebrief(s: Pick<Session, "windows">, responses: RawResponse[], members: string[]): { votes: RawResponse[]; debrief: DebriefAnswer[] } {
  const ids = new Set(s.windows.filter((w) => w.kind === "debrief").map((w) => w.id));
  if (!ids.size) return { votes: responses, debrief: [] };
  const allowed = new Set(members.map((m) => m.toLowerCase()));
  const votes: RawResponse[] = [];
  const latest = new Map<string, DebriefAnswer>();
  for (const r of responses) {
    const w = windowAt(s.windows, r.submitted);
    if (!w || !ids.has(w.id)) {
      votes.push(r);
      continue;
    }
    const voter = r.voter.toLowerCase();
    if (!voter || !allowed.has(voter)) continue;
    const prev = latest.get(voter);
    if (!prev || r.submitted > prev.submitted || (r.submitted === prev.submitted && Number(r.ref) > Number(prev.ref)))
      latest.set(voter, { voter, useful: r.useful ?? "", change: r.change ?? "", ref: r.ref, submitted: r.submitted });
  }
  return { votes, debrief: [...latest.values()].sort((a, b) => a.submitted.localeCompare(b.submitted)) };
}

/** The domain each lettered option uses in a move's vote, and the domain its reaction pressed. */
function moveDomains(s: Session, moveId: string): { options: Partial<Record<string, Domain>>; pressed: Domain | null } {
  const m = s.moves.find((x) => x.id === moveId);
  const options: Partial<Record<string, Domain>> = {};
  if (!m) return { options, pressed: null };
  if (m.type === "action") {
    const list = s.tree?.approaches ?? s.room.approaches;
    for (const a of list) options[a.id] = a.domain;
    return { options, pressed: null };
  }
  if (m.type !== "counter") return { options, pressed: null };
  if (s.tree) s.tree.counteractions.filter((c) => c.afterReaction === m.reaction).slice(0, 4).forEach((c, i) => (options[APPROACH_IDS[i]!] = c.domain));
  else for (const o of legacyPlan(s.room)?.counterOptions ?? []) options[o.id] = o.domain;
  return { options, pressed: pressedBy(s, m) };
}

/** Values derived from votes without new questions: time to vote, approach won or lost, moved toward the pressed domain. C4 kept only at the action's vote 1. */
export function derive(s: Session): Session {
  const windows = new Map(s.windows.map((w) => [w.id, w]));
  const loadouts = s.loadouts.map((l): CountedLoadout => {
    const w = windows.get(l.window);
    if (!w) return l;
    const out: CountedLoadout = { ...l };
    const next = l.next;
    delete out.next;
    delete out.won;
    delete out.toward;
    delete out.seconds;
    if (next !== undefined && w.kind === "vote1" && w.move === "action") out.next = next;
    const secs = Math.round((Date.parse(l.submitted) - Date.parse(w.open)) / 1000);
    if (Number.isFinite(secs) && secs >= 0) out.seconds = secs;
    const m = (s.moves ?? []).find((x) => x.id === w.move);
    if (w.kind === "vote2" && m?.chosen && l.most) {
      out.won = l.most === m.chosen;
      if (m.type === "counter") {
        const d = moveDomains(s, m.id);
        if (d.pressed && d.options[l.most]) out.toward = d.options[l.most] === d.pressed;
      }
    }
    return out;
  });
  return { ...s, loadouts };
}

/* ---------- Two-minute budget ---------- */

/** Seconds a Crawler typically needs per question on a phone (spec story 48). */
export const QUESTION_SECONDS = { pick: 15, why: 30, want: 5, most: 10, least: 10, next: 10, sure: 5, useful: 15, change: 30 } as const;
export const VOTE_BUDGET_SECONDS = 120;
export type Question = keyof typeof QUESTION_SECONDS;
/** Fallback order when a vote runs over: the least needed optional questions go first. */
export const DROP_ORDER: Question[] = ["sure", "least", "next", "want", "most"];

/** The questions a vote asks, in form order. */
export function questionsFor(kind: "vote1" | "vote2" | "debrief", move: string, asked: Partial<Record<Question, boolean>> = {}): Question[] {
  if (kind === "debrief") return (["useful", "change"] as Question[]).filter((q) => asked[q] !== false);
  const base: Question[] = ["pick", "pick", "pick", "why", "want", "most", "least", "sure"];
  if (kind === "vote1" && move === "action") base.splice(7, 0, "next");
  return base.filter((q) => asked[q] !== false);
}

/** A vote's estimated time; over the budget, optional questions drop in DROP_ORDER until it fits (the fallback rule). */
export function voteBudget(questions: Question[], budget = VOTE_BUDGET_SECONDS): { seconds: number; keep: Question[]; dropped: Question[] } {
  const keep = [...questions];
  const dropped: Question[] = [];
  const sum = () => keep.reduce((t, q) => t + QUESTION_SECONDS[q], 0);
  for (const q of DROP_ORDER) {
    if (sum() <= budget) break;
    const i = keep.indexOf(q);
    if (i >= 0) {
      keep.splice(i, 1);
      dropped.push(q);
    }
  }
  return { seconds: sum(), keep, dropped };
}

/** Share of counted votes whose time to vote ran over the budget (a check on the estimate). */
export function overBudget(s: Pick<Session, "loadouts">, budget = VOTE_BUDGET_SECONDS): { votes: number; over: number } {
  const timed = s.loadouts.filter((l) => typeof l.seconds === "number");
  return { votes: timed.length, over: timed.filter((l) => l.seconds! > budget).length };
}
