import { fill, word } from "@/lib/skin";
import { THEME_COACHING, lensTip, PRESSURE_SIGNS } from "@/lib/coaching";
import { isOverdue, type DevelopmentPlan } from "@/lib/development";
import type { PersonInsights } from "@/lib/insights-store";
import { lastDate, openFollowUps, type PersonNotes, type ReadinessLevel } from "@/lib/manager-notes";
import { firstSentence } from "@/lib/report-sections";
import { pathById, pathName, type PathId } from "@/lib/paths";
import { DOMAINS, firstName, THEME_DOMAIN, type Domain, type Pairing, type Person } from "@/lib/roster";
import { GROWTH_TO, isNatural } from "@/lib/ranks";

// What the app actually knows about a person, so every tactic can reason from
// it: how much of their ranking is on file (an All 34 ranks every theme; a Top
// 10, Top 5 or typed list leaves the rest UNKNOWN, which is not the same as
// weak), what their own report says, and what the manager has recorded.

/* ---------- Report depth ---------- */

export type Depth = "full" | "top10" | "top5" | "partial";

export function profileDepth(p: Person): Depth {
  const n = p.themes.length;
  if (n >= 34) return "full";
  if (n >= 10) return "top10";
  if (n >= 5) return "top5";
  return "partial";
}

/** Short label: "All 34", "Top 10", "Top 7", "3 themes". */
export function depthLabel(p: Person): string {
  const n = p.themes.length;
  if (n >= 34) return "All 34";
  if (n >= 5) return `Top ${n}`;
  return n === 1 ? "1 theme" : `${n} themes`;
}

/** True when the person's rank for every theme down to `rank` is on file. */
export function knowsRank(p: Person, rank: number): boolean {
  return p.themes.length >= rank;
}

/** One line on what this report can and can't tell you ("self" = written to the manager about their own profile). */
export function depthNote(p: Person, self = false): string {
  const who = self ? "Your" : `${firstName(p.name)}'s`;
  const n = p.themes.length;
  const ask = self ? "add your All 34 report" : "ask for their All 34";
  if (n >= 34) return self ? "Your full ranking is on file, so this uses all 34 of your themes." : `${who} full ranking is on file, so this uses all 34 themes, including what tends to drain them.`;
  if (n >= GROWTH_TO) return `${who} top ${n} themes are on file. ${self ? "Your" : "Their"} lowest themes aren't, so nothing here assumes what drains ${self ? "you" : "them"}.`;
  if (n >= 10) return `Only ${self ? "your" : `${firstName(p.name)}'s`} top ${n} themes are on file, so stretch and drain advice is left out; ${ask} to unlock it.`;
  if (n >= 5) return `Only ${self ? "your" : `${firstName(p.name)}'s`} top ${n} themes are on file. Strengths outside these are unknown, not missing; ${ask} for sharper advice.`;
  return `Only ${n === 1 ? "1 theme" : `${n} themes`} of ${self ? "your" : `${firstName(p.name)}'s`} ranking ${n === 1 ? "is" : "are"} on file, so treat this as a starting point${self ? " and add your report" : " and ask about the rest"}.`;
}

/* ---------- Lowest themes (full rankings only) ---------- */

/** Ranks 25–34, for full rankings only (otherwise unknown). */
export function lesserThemes(p: Person): { theme: string; rank: number }[] {
  if (!knowsRank(p, 34)) return [];
  return p.themes.filter((t) => t.rank >= 25).map((t) => ({ theme: t.theme, rank: t.rank }));
}

/** The domain most present in someone's lowest ten themes (full rankings only). */
export function lesserDomain(p: Person): Domain | null {
  const low = lesserThemes(p);
  if (low.length === 0) return null;
  const counts = Object.fromEntries(DOMAINS.map((d) => [d, 0])) as Record<Domain, number>;
  for (const t of low) counts[THEME_DOMAIN[t.theme]!]++;
  const max = Math.max(...Object.values(counts));
  const tops = DOMAINS.filter((d) => counts[d] === max);
  // Only meaningful when one domain clearly dominates the bottom.
  return tops.length === 1 && max >= 4 ? tops[0]! : null;
}

export const LESSER_DOMAIN_TIP: Record<Domain, string> = {
  "Strategic Thinking": "Bring options already worked out and a concrete next step; open-ended \"what do you think?\" can stall.",
  Executing: "Agree specific next steps, owners and dates in writing; don't assume follow-through structure will appear on its own.",
  Influencing: "Don't wait for them to push back in the moment. Ask directly for their view, and give notice if they'll need to present or persuade.",
  "Relationship Building": "Say plainly what matters and why; they may not pick up on the emotional subtext, so don't rely on it.",
};

/** Themes one person leads with that the other ranks among their lowest (both full rankings). */
export function mirrorThemes(a: Person, b: Person): { theme: string; high: Person; low: Person; highRank: number; lowRank: number }[] {
  if (!knowsRank(a, 34) || !knowsRank(b, 34)) return [];
  const out: { theme: string; high: Person; low: Person; highRank: number; lowRank: number }[] = [];
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const t of x.themes.filter((t) => isNatural(t.rank))) {
      const r = y.themes.find((u) => u.theme === t.theme)?.rank ?? 0;
      if (r >= 30) out.push({ theme: t.theme, high: x, low: y, highRank: t.rank, lowRank: r });
    }
  }
  return out.sort((m, n) => m.highRank - n.highRank).slice(0, 3);
}

/* ---------- Everything known about one person ---------- */

export interface Knowledge {
  person: Person;
  depth: Depth;
  /** Personalized report sections, when their report was imported. */
  report: PersonInsights | undefined;
  plan: DevelopmentPlan | undefined;
  questOverdue: boolean;
  readiness: ReadinessLevel | null;
  /** What they want next, if you've recorded it. */
  path: PathId | null;
  followUps: string[];
  lastDuel: string;
  lastRecognized: string;
  allies: string[];
  pastAllies: string[];
}

export function knowledgeOf(
  p: Person,
  ctx: { plans: DevelopmentPlan[]; notes: PersonNotes; insights: PersonInsights | undefined; pairings: Pairing[] },
): Knowledge {
  const plan = ctx.plans.find((x) => x.person === p.name && x.goal.trim() && x.status !== "done");
  const others = (status: "active" | "ended") =>
    ctx.pairings.filter((h) => h.status === status && h.names.includes(p.name)).flatMap((h) => h.names.filter((n) => n !== p.name));
  const report = ctx.insights && Object.keys(ctx.insights.themes).length > 0 ? ctx.insights : undefined;
  return {
    person: p,
    depth: profileDepth(p),
    report,
    plan,
    questOverdue: !!plan && isOverdue(plan),
    readiness: ctx.notes.readiness?.level ?? null,
    path: ctx.notes.path?.id ?? null,
    followUps: openFollowUps(ctx.notes).map((f) => f.item.text),
    lastDuel: lastDate(ctx.notes.notes),
    lastRecognized: lastDate(ctx.notes.recognitions),
    allies: [...new Set(others("active"))],
    pastAllies: [...new Set(others("ended"))].filter((n) => !others("active").includes(n)),
  };
}

/** A short excerpt from their own report for a theme, if imported. */
export function reportLine(k: Knowledge, theme: string, part: "succeed" | "blindSpot" | "action" | "unique" | "thrive"): string {
  const s = k.report?.themes[theme];
  if (!s) return "";
  const raw =
    part === "succeed"
      ? s.succeed
      : part === "unique"
        ? s.unique
        : part === "thrive"
          ? s.thrive
          : part === "blindSpot"
            ? (s.blindSpots[0] ?? "")
            : (s.actions[0] ?? "");
  return raw ? firstSentence(raw) : "";
}

/** "How they can thrive", in their own report's words, for their top themes that have it. */
export function thriveLines(k: Knowledge, max = 2): { theme: string; text: string }[] {
  return k.person.themes
    .filter((t) => t.rank <= 10)
    .map((t) => ({ theme: t.theme, text: reportLine(k, t.theme, "thrive") }))
    .filter((x) => x.text)
    .slice(0, max);
}

/** Report action ideas for their top themes (up to `max`), each tagged with its theme. */
export function reportActions(k: Knowledge, max = 2): { theme: string; text: string }[] {
  if (!k.report) return [];
  const out: { theme: string; text: string }[] = [];
  for (const t of k.person.themes.filter((x) => x.rank <= 10)) {
    for (const a of k.report.themes[t.theme]?.actions ?? []) {
      if (out.length >= max) return out;
      out.push({ theme: t.theme, text: firstSentence(a) });
    }
  }
  return out;
}

const READINESS_FRAME: Record<ReadinessLevel, string> = {
  new: "They're new to their current goal: be specific, and show what good looks like with an example.",
  struggling: "They're finding their current goal hard: open with what's improving, and keep it to one point.",
  capable: "They're capable but unsure: ask for their view first; they probably know more than they show.",
  ready: "They're ready to run with it: be brief and direct, and treat it as a conversation between peers.",
};

export interface Briefing {
  /** What to know before the conversation, most important first. */
  lines: { label: string; text: string }[];
}

/**
 * Before-you-start notes for a conversation with someone, built only from what
 * is actually on file. `me` is the manager's own profile, when they've added it.
 */
export function briefing(k: Knowledge, me: Person | undefined): Briefing {
  const lines: Briefing["lines"] = [];
  const p = k.person;
  if (k.followUps.length) lines.push({ label: "Close the loop", text: k.followUps.slice(0, 3).join("; ") });
  if (k.plan) {
    lines.push({
      label: fill("Their {quest}"),
      text: `${k.plan.goal}${k.questOverdue ? " (check-in overdue: start here)" : k.plan.status === "not-started" ? " (not started yet)" : ""}`,
    });
  }
  if (k.readiness) lines.push({ label: "Readiness", text: READINESS_FRAME[k.readiness] });
  const path = pathById(k.path);
  if (path) lines.push({ label: "Their path", text: `${pathName(path)}. Link this conversation to what they want next.` });
  const thrive = thriveLines(k, 1)[0];
  if (thrive) lines.push({ label: "Thrives when", text: `"${thrive.text}" (their report, on ${thrive.theme})` });
  if (me && me.name !== p.name && me.dominantDomains[0] && p.dominantDomains[0]) {
    lines.push({ label: "You and them", text: lensTip(me.dominantDomains[0], p.dominantDomains[0]) });
  }
  const ld = lesserDomain(p);
  if (ld) lines.push({ label: "Lower on their list", text: LESSER_DOMAIN_TIP[ld] });
  if (k.allies.length) lines.push({ label: word("alliance"), text: `Working with ${k.allies.join(", ")}; ask how it's going.` });
  if (!k.lastDuel) lines.push({ label: "History", text: fill("No {duel:plain} notes yet; log this one so the next is easier.") });
  lines.push({ label: "What's on file", text: depthNote(p) });
  return { lines };
}

/** What drains someone and how they show pressure, from what's known. */
export function strainSigns(k: Knowledge): { label: string; text: string }[] {
  const p = k.person;
  const out: { label: string; text: string }[] = [];
  const d = p.dominantDomains[0];
  if (d) out.push({ label: "Under pressure", text: PRESSURE_SIGNS[d] });
  const top = p.themes[0];
  if (top && THEME_COACHING[top.theme]) out.push({ label: "Drained by", text: THEME_COACHING[top.theme]!.drains });
  const bs = top ? reportLine(k, top.theme, "blindSpot") : "";
  if (bs) out.push({ label: "Their report", text: bs });
  return out;
}

/** "3 of 5 have their full ranking on file." */
export function coverage(people: Person[]): { full: number; total: number; note: string } {
  const full = people.filter((p) => knowsRank(p, 34)).length;
  const total = people.length;
  const note =
    full === total
      ? "Everyone's full ranking is on file."
      : full === 0
        ? `No one has their full ranking on file yet, so this uses only the top themes each person shared.`
        : `${full} of ${total} have their full ranking on file; for the rest, this uses only the top themes they shared.`;
  return { full, total, note };
}
