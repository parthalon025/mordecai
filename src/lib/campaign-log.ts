import { circleShortNames, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { format } from "date-fns/format";
import { parseISO } from "date-fns/parseISO";
import { subMonths } from "date-fns/subMonths";
import { addDays } from "@/lib/this-week";
import { daysSince } from "@/lib/playbook";
import { circleOf, type CircleId } from "@/lib/paths";
import type { DevelopmentPlan } from "@/lib/development";
import type { PersonNotes } from "@/lib/manager-notes";
import { firstName, type Pairing, type Person } from "@/lib/roster";
import { fill } from "@/lib/skin";

// The campaign log: everything that happened with one crawler, newest first,
// from your private notes and the shared alliance history. It's the evidence
// trail for Connect, and it stays on your screen.

export type LogKind = "duel" | "recognition" | "path" | "readiness" | "quest" | "alliance" | "boss";

export interface LogItem {
  date: string;
  kind: LogKind;
  title: string;
  detail: string;
  circle?: CircleId;
}

const clip = (t: string, n = 140) => {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};

export function campaignLog(person: Person, pn: PersonNotes, pairings: Pairing[], boss: { date: string; title: string; detail: string }[] = []): LogItem[] {
  const items: LogItem[] = boss.filter((b) => b.date).map((b) => ({ date: b.date, kind: "boss" as const, title: b.title, detail: clip(b.detail) }));
  for (const n of pn.notes) {
    if (!n.date) continue;
    const fu = n.followUps.length ? ` · ${n.followUps.length} follow-up${n.followUps.length === 1 ? "" : "s"}` : "";
    items.push({ date: n.date, kind: "duel", title: fill("{Duel:plain}"), detail: `${clip(n.talked || n.quest || "No notes written")}${fu}` });
  }
  for (const r of pn.recognitions) {
    if (!r.date) continue;
    const c = circleOf(r.circle);
    items.push({ date: r.date, kind: "recognition", title: c ? `Recognized · ${c.name}` : "Recognized", detail: clip(r.how), ...(c ? { circle: c.id } : {}) });
  }
  for (const e of pn.log) {
    const title = e.kind === "path" ? fill("{Path}") : e.kind === "readiness" ? "Readiness" : fill("{Quest}");
    items.push({ date: e.date, kind: e.kind, title, detail: clip(e.text) });
  }
  for (const h of pairings) {
    if (!h.names.includes(person.name)) continue;
    const others = h.names.filter((x) => x !== person.name).map(firstName).join(" and ");
    if (h.date) items.push({ date: h.date, kind: "alliance", title: fill("{Alliance} formed"), detail: `With ${others}` });
    if (h.status === "ended" && h.endedOn) items.push({ date: h.endedOn, kind: "alliance", title: fill("{Alliance} ended"), detail: `With ${others}` });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind));
}

export function inPeriod(items: LogItem[], from: string, to = "9999-12-31"): LogItem[] {
  return items.filter((i) => i.date >= from && i.date <= to);
}

export interface LogSummary {
  duels: number;
  recognitions: number;
  circles: Record<CircleId, number>;
  quests: number;
  paths: number;
  alliances: number;
}

export function logSummary(items: LogItem[]): LogSummary {
  const circles: Record<CircleId, number> = Object.fromEntries(circlesOfImpact().map((c) => [c.id, 0]));
  for (const i of items) if (i.circle && i.circle in circles) circles[i.circle]!++;
  const n = (k: LogKind) => items.filter((i) => i.kind === k).length;
  return { duels: n("duel"), recognitions: n("recognition"), circles, quests: n("quest"), paths: n("path"), alliances: n("alliance") };
}

/* ---------- Performance season ---------- */

/** Days before the Performance conversation when prep shows up across the app: the company's Performance season. */
export const seasonDays = () => (performanceConversation()?.seasonWeeks ?? 0) * 7;
/** Months between one Performance conversation and the next, from how often the company holds it (a year when it has none). */
const cycleMonths = () => 12 / (performanceConversation()?.perYear ?? 1);

export interface ConnectSeason {
  next: string;
  daysLeft: number | null;
  inSeason: boolean;
  /** Start of this Performance conversation period: your last one, or one cycle before the next (at Microsoft, six months). */
  periodStart: string;
}

export function connectSeason(connectDate: string, lastConnectDate: string, today: string): ConnectSeason {
  const daysLeft = connectDate ? daysSince(today, connectDate) : null;
  // A company with no Performance conversation has no season at all.
  const inSeason = !!performanceConversation() && daysLeft !== null && daysLeft >= 0 && daysLeft <= seasonDays();
  const periodStart = lastConnectDate || format(subMonths(parseISO(connectDate || today), cycleMonths()), "yyyy-MM-dd");
  return { next: connectDate, daysLeft, inSeason, periodStart };
}

export interface ConnectReady {
  person: Person;
  duels: number;
  circles: Record<CircleId, number>;
  recognitions: number;
  pathDiscussed: boolean;
  hasQuest: boolean;
  /** What's still missing before their Connect, most important first. */
  gaps: string[];
}

export function connectReadiness(person: Person, pn: PersonNotes, plan: DevelopmentPlan | undefined, periodStart: string, pairings: Pairing[]): ConnectReady {
  const s = logSummary(inPeriod(campaignLog(person, pn, pairings), periodStart));
  const pathDiscussed = !!pn.path && pn.path.date >= periodStart;
  const hasQuest = !!plan && !!plan.goal.trim();
  const gaps: string[] = [];
  if (!s.duels) gaps.push(fill("No {duel:plain} notes this period"));
  if (!s.recognitions) gaps.push("No recognition logged this period");
  else {
    const tagged = circlesOfImpact().reduce((sum, c) => sum + (s.circles[c.id] ?? 0), 0);
    const missing = circlesOfImpact().filter((c) => !s.circles[c.id]);
    const named = circleShortNames().length > 0;
    if (tagged && missing.length)
      gaps.push(named ? `No ${missing.map((c) => c.name).join(" or ")} logged` : `No recognition for ${missing.map((c) => c.label.charAt(0).toLowerCase() + c.label.slice(1)).join(" or ")} logged`);
  }
  if (!pathDiscussed) gaps.push(fill("{Path} not discussed this period"));
  if (!hasQuest) gaps.push(fill("No {quest}"));
  return { person, duels: s.duels, circles: s.circles, recognitions: s.recognitions, pathDiscussed, hasQuest, gaps };
}

/* ---------- Your weekly self-check over time ---------- */

/** ISO week for a yyyy-MM-dd date, like "2026-W43". */
export function isoWeek(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7; // Monday 1 … Sunday 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // the Thursday of this week decides the year
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The last n ISO weeks, this week first. */
export function lastWeeks(today: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const w = isoWeek(addDays(today, -7 * i));
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** Consecutive weeks, ending with this week or last, where at least one check was ticked. */
export function selfCheckStreak(checks: Record<string, string[]>, today: string): number {
  const weeks = lastWeeks(today, 52);
  let i = (checks[weeks[0]!]?.length ?? 0) > 0 ? 0 : 1;
  let streak = 0;
  for (; i < weeks.length && (checks[weeks[i]!]?.length ?? 0) > 0; i++) streak++;
  return streak;
}
