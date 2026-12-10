import { COMPANY_MODEL, circleInText } from "@/lib/company-model";
import { matchupReady } from "@/lib/party-stats";
import type { DevelopmentPlan } from "@/lib/development";
import type { WeekItem } from "@/lib/this-week";
import { firstName, personHref, type Person } from "@/lib/roster";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { readinessNudges } from "@/lib/boss-record";
import { rerunDue, top5, type Bestiary, type GapPlan, type GapRow } from "@/lib/boss-engine";
import type { Room, RoomCategory, Session } from "@/lib/boss-types";
import { glossed, labelWord, lowerWord, midWord, termCount } from "@/lib/skin";

// How Boss Rooms shows up across Mordecai: This week, Lead this week, the
// character sheet and Connect prep. Pure functions over plain data.

/** A gap's mentor for the weekly lists: one in scope, else any but the Manager; none when only the Manager fits. */
function mentorOf(g: GapPlan, inScope: (name: string) => boolean, isManager: (name: string) => boolean): string | undefined {
  return g.mentors.find(inScope) ?? g.mentors.find((m) => !isManager(m));
}

/**
 * This week's Boss Rooms rows. `inScope` is the weekly lists' scope (weeklyScope's `covers`: the people on screen
 * minus the Manager), and `isManager` keeps the Manager from being named as a mentor.
 */
export function bossWeekItems(
  sessions: Session[],
  rooms: Room[],
  plan: GapPlan[],
  plans: DevelopmentPlan[],
  today: string,
  inScope: (name: string) => boolean,
  readinessDate: (name: string) => string = () => "",
  isManager: (name: string) => boolean = () => false,
): WeekItem[] {
  const items: WeekItem[] = [];
  for (const n of readinessNudges(sessions, readinessDate))
    if (inScope(n.name))
      items.push({ id: `brd-${n.name}`, kind: "boss-readiness", priority: 1, person: n.name, title: `Check ${firstName(n.name)}'s readiness`, detail: `"${n.room}" went poorly. Coach before the next ${lowerWord("stretch")}.`, to: `${personHref(n.name)}#crawler-lead` });
  for (const s of sessions) {
    if (s.status === "vote2" || s.status === "discussion" || s.status === "roundrobin" || s.status === "vote1" || s.status === "read")
      items.push({ id: `br-${s.id}`, kind: "boss-reveal", priority: 0, title: `Finish "${s.room.title}"`, detail: `This ${midWord("bossRoom")} is waiting for its ${lowerWord("reveal")}.`, to: `/boss/${s.id}` });
    else if ((s.status === "revealed" || s.status === "closed") && s.revealedAt && !s.decisions.length && matchupReady(s.loadouts.length))
      items.push({ id: `bm-${s.id}`, kind: "boss-matchup", priority: 1, title: `Decide the ${midWord("matchup")} for "${s.room.title}"`, detail: `${labelWord("lead")}, ${labelWord("support")} or ${labelWord("stretch")}: the evidence is ready.`, to: `/boss/${s.id}/matchup` });
  }
  for (const r of rerunDue(sessions, today, rooms).slice(0, 3))
    items.push({ id: `bx-${r.key}`, kind: "boss-rerun", priority: 2, title: `Rerun "${r.title}"`, detail: "A quarter since its last session. See how demand has shifted.", to: "/encounters?tab=boss" });
  for (const g of plan) {
    const started = plans.some((p) => p.leadTheme === g.theme && p.status !== "done" && g.learners.some((l) => l.name === p.person));
    const mentor = mentorOf(g, inScope, isManager);
    if (!started && g.learners.some((l) => inScope(l.name)))
      items.push({ id: `bg-${g.theme}`, kind: "boss-gap", priority: 2, title: `Start growing ${g.theme}`, detail: `A critical gap. ${termCount(g.learners.length, "crawler")} ${g.learners.length === 1 ? "is" : "are"} in the growth zone${mentor ? `; ${firstName(mentor)} could mentor` : ""}.`, to: "/encounters?tab=boss#boss-gaps" });
  }
  for (const s of sessions)
    for (const d of s.decisions.filter((x) => x.role === "stretch" && inScope(x.name)))
      if (!plans.some((p) => p.person === d.name && p.status !== "done" && p.goal.trim()))
        items.push({ id: `bs-${s.id}-${d.name}`, kind: "boss-gap", priority: 1, person: d.name, title: `Start ${firstName(d.name)}'s ${lowerWord("stretch")} ${midWord("quest")}`, detail: `From "${s.room.title}", with ${!d.guide ? "a mentor" : isManager(d.guide) ? "you" : firstName(d.guide)}.` });
  return items;
}

/** Model · Coach · Care moves from gaps and accepted Leads, about the people in scope (never pairing the Manager with anyone). */
export function bossMoves(sessions: Session[], plan: GapPlan[], inScope: (name: string) => boolean, isManager: (name: string) => boolean = () => false): { model: string[]; coach: string[]; care: string[] } {
  const model: string[] = [];
  const coach: string[] = [];
  const care: string[] = [];
  const recent = [...sessions].filter((s) => s.decisions.some((d) => d.role === "lead" && inScope(d.name))).sort((a, b) => b.date.localeCompare(a.date))[0];
  const lead = recent?.decisions.find((d) => d.role === "lead" && inScope(d.name));
  if (recent && lead) model.push(`Ask ${firstName(lead.name)} to narrate how they'd lead "${recent.room.title}" in your next ${glossed("battle", labelWord("battle"), "meeting")}, so others can learn the approach.`);
  const g = plan.find((x) => mentorOf(x, inScope, isManager) && x.learners.some((l) => inScope(l.name)));
  if (g) coach.push(`Pair ${firstName(mentorOf(g, inScope, isManager)!)} with ${firstName(g.learners.find((l) => inScope(l.name))!.name)} on real work that calls on ${g.theme}, a critical gap.`);
  else if (plan[0]) model.push(`Model ${plan[0].theme} yourself this week: it's a critical gap with no natural mentor in view.`);
  const counts = new Map<string, Set<RoomCategory>>();
  for (const s of sessions)
    for (const d of s.decisions)
      if ((d.role === "lead" || d.role === "support") && inScope(d.name)) {
        const set = counts.get(d.name) ?? new Set();
        set.add(s.room.category);
        counts.set(d.name, set);
      }
  const heavy = [...counts.entries()].filter(([, c]) => c.size >= 3).map(([n]) => n);
  if (heavy.length) care.push(`Check ${heavy.map(firstName).join(" and ")}'s load: they lead or support across 3 or more kinds of work.`);
  return { model, coach, care };
}

export interface CalledUpon {
  /** Their Top 5 themes the work calls on most (top 9 by demand). */
  picked: string[];
  /** Critical gaps they could mentor others in (in their Top 5). */
  mentor: string[];
  /** Room categories they've led (from your Matchup decisions). */
  led: RoomCategory[];
}

export function calledUpon(person: Person, b: Bestiary | null, gaps: GapRow[], sessions: Session[]): CalledUpon {
  const mine = top5(person);
  const top = (b?.rows ?? []).slice(0, 9).map((r) => r.theme);
  return {
    picked: mine.filter((t) => top.includes(t)),
    mentor: gaps.filter((g) => g.zone === "Critical gap" && mine.includes(g.theme)).map((g) => g.theme),
    led: [...new Set(sessions.flatMap((s) => (s.decisions.some((d) => d.name === person.name && d.role === "lead") ? [s.room.category] : [])))],
  };
}

export function calledUponLines(c: CalledUpon): string[] {
  const out: string[] = [];
  if (c.picked.length) out.push(`The ${midWord("party")}'s work calls on ${c.picked.join(", ")}, which ${c.picked.length === 1 ? "is" : "are"} in their Top 5.`);
  if (c.mentor.length) out.push(`Could mentor others in ${c.mentor.join(", ")} (critical ${c.mentor.length === 1 ? "gap" : "gaps"}).`);
  if (c.led.length) out.push(`Has led: ${c.led.map((x) => CATEGORY_LABEL[x].toLowerCase()).join(", ")}.`);
  return out;
}

/** Mentoring a crawler in a critical gap counts as impact in the company's mentoring circle (at Microsoft, Assist) in Performance conversation prep. */
export function guidingImpact(name: string, plans: DevelopmentPlan[], gapThemes: string[]): { circle: string; text: string } | null {
  const mentoring = COMPANY_MODEL.circlesOfImpact?.mentoring;
  const guided = plans.filter((p) => p.partner === name && p.person !== name && p.leadTheme && gapThemes.includes(p.leadTheme) && p.goal.trim());
  if (!mentoring || !guided.length) return null;
  const who = [...new Set(guided.map((p) => firstName(p.person)))];
  const themes = [...new Set(guided.map((p) => p.leadTheme))];
  return {
    circle: mentoring.id,
    text: `Mentoring ${who.join(", ")} in ${themes.join(", ")}, a critical gap for the ${midWord("party")} (${circleInText(mentoring)}).`,
  };
}
