import { fill, word } from "@/lib/skin";
// What the Tactics leadership tools show: Coaching, Decision check, Care check, Your leadership
// and the weekly self-check. Views only render these; the rules and text live here.
import { lastWeeks, selfCheckStreak } from "@/lib/campaign-log";
import { COMPANY_MODEL } from "@/lib/company-model";
import { formatDate, isOverdue, type DevelopmentPlan } from "@/lib/development";
import type { DuelInfo } from "@/lib/duels";
import type { PrepSection } from "@/lib/email";
import { RAPPORT_LABEL, flexFor, flexMap } from "@/lib/flex";
import { briefing, coverage, depthNote, reportActions, strainSigns, type Knowledge } from "@/lib/knowledge";
import {
  COACHING_PURPOSES,
  DECISION_STEPS,
  PRINCIPLES,
  STANCE,
  TRANSFER_JUDGMENT,
  UNDER_PRESSURE,
  coachingFlow,
  decisionCheck,
  expectationsFrame,
  leaderChecks,
  leaderProfile,
  lenses,
  ownLoad,
  pillars,
  type CoachingPurpose,
} from "@/lib/leadership";
import { lastDate, notesFor, type PersonNotes } from "@/lib/manager-notes";
import { strainCues } from "@/lib/note-signals";
import { PATHS, pathById, pathMoves, pathName } from "@/lib/paths";
import { daysSince } from "@/lib/playbook";
import { otherPrinciplesCount, practiceWithThemes } from "@/lib/practices";
import { personHref, type Person } from "@/lib/roster";
import { synergies } from "@/lib/synergy";
import { plural } from "@/lib/text";
import { localDay } from "@/lib/this-week";

type Line = { label?: string; text: string };

/* ---------- Coaching conversation ---------- */

export interface CoachingPlan {
  setup: string;
  known: { label: string; text: string }[];
  stance: { label: string; text: string };
  careerLines: Line[];
  steps: { title: string; lines: string[] }[];
  ideas: { theme: string; text: string }[];
  sections: PrepSection[];
  emailHeading: string;
  subtitle: string;
}

/** A question-led conversation with `name` (null if they're not in the party). */
export function coachingPlan(people: Person[], name: string, purpose: CoachingPurpose, of: (p: Person) => Knowledge, me: Person | undefined): CoachingPlan | null {
  const person = people.find((p) => p.name === name);
  if (!person) return null;
  const flow = coachingFlow(person, purpose);
  const k = of(person);
  // In a career talk the path gets its own block, so the briefing doesn't repeat it.
  const syn = synergies(person, 1)[0];
  const fx = me && me.name !== person.name ? flexFor(me, person, k.readiness ?? null) : null;
  const known = [
    ...briefing(k, me).lines.filter((l) => purpose !== "career" || l.label !== "Their path"),
    ...(syn ? [{ label: word("synergy"), text: `${syn.a} + ${syn.b}: ${syn.best}` }] : []),
    ...(fx?.pulls[0] ? [{ label: word("flex"), text: `Your ${fx.pulls[0].mine} and their ${fx.pulls[0].theirs}: ${fx.pulls[0].flex}` }] : []),
  ];
  const ideas = reportActions(k, 3);
  const stance = STANCE[k.readiness ?? "unset"];
  const path = pathById(k.path);
  const careerLines: Line[] =
    purpose !== "career"
      ? []
      : path
        ? [
            { label: "Their path", text: pathName(path) },
            ...path.reflect.slice(0, 2).map((text) => ({ label: "Ask", text })),
            ...pathMoves(person, path.id, 2).map((m) => ({ label: "Try", text: m.text })),
          ]
        : [
            { text: "Ask which kind of leadership they want to grow next. Every path is valued equally." },
            ...PATHS.filter((x) => x.id !== "crossroads").map((x) => ({ label: x.game, text: `${x.label}. ${x.detail}` })),
          ];
  const sections: PrepSection[] = [
    { title: "Before you start", lines: [{ text: flow.setup }] },
    { title: "What you know going in", lines: known },
    { title: "Your answer or their learning?", lines: [{ label: stance.label, text: stance.text }, { text: TRANSFER_JUDGMENT }] },
    ...(careerLines.length ? [{ title: fill("{Path:many} to explore"), lines: careerLines }] : []),
    ...flow.steps.map((s) => ({ title: s.title, lines: s.lines.map((text) => ({ text })) })),
    ...(ideas.length ? [{ title: "Ideas from their report (offer, don't prescribe)", lines: ideas.map((i) => ({ label: i.theme, text: i.text })) }] : []),
  ];
  return {
    setup: flow.setup,
    known,
    stance,
    careerLines,
    steps: flow.steps,
    ideas,
    sections,
    emailHeading: `Coaching conversation · ${person.name}`,
    subtitle: COACHING_PURPOSES.find((p) => p.id === purpose)!.label,
  };
}

/* ---------- Decision check ---------- */

/** Blind spots, roles and questions before a party decision; `fast` swaps in the under-pressure steps. */
export function decisionPlan(people: Person[], fast: boolean) {
  const check = decisionCheck(people);
  const stepsTitle = fast ? "Under pressure" : "Before you decide";
  const steps = fast ? UNDER_PRESSURE : DECISION_STEPS;
  const sections: PrepSection[] = [
    { title: "Watch for", lines: check.risks.map((r) => ({ label: r.bias, text: r.counter })) },
    { title: "Roles", lines: check.roles.filter((r) => r.person).map((r) => ({ label: r.role, text: `${r.person!.name} (${r.why})` })) },
    { title: stepsTitle, lines: steps.map((text) => ({ text })) },
    // The company's culture and values, when it has them.
    ...(lenses().length ? [{ title: "Check it against", lines: lenses() }] : []),
  ];
  return {
    coverageNote: coverage(people).note,
    heavy: check.heavy,
    risks: check.risks,
    roles: check.roles,
    stepsTitle,
    steps,
    lenses: lenses(),
    sections,
    subtitle: plural(people.length, fill("{crawler}"), fill("{crawler:many}")),
  };
}

/* ---------- Care check ---------- */

export interface CareContext {
  notes: Record<string, PersonNotes> | undefined;
  plans: DevelopmentPlan[] | undefined;
  duels: Record<string, Pick<DuelInfo, "last">>;
  today: string;
  of: (p: Person) => Knowledge;
  me: Person | undefined;
}

/** Who to check in with (most to check first) and your own load. */
export function careCheck(people: Person[], ctx: CareContext) {
  const { today } = ctx;
  const checkIns = people
    .map((p) => {
      const pn = notesFor(ctx.notes, p.name);
      const cues: string[] = [];
      const noted = lastDate(pn.notes);
      const duel = ctx.duels[p.name]?.last;
      const met = duel ? localDay(duel) : "";
      const l1 = met > noted ? met : noted;
      if (!l1) cues.push(fill("no {duel:plain} notes yet"));
      else if (daysSince(l1, today) >= 21) cues.push(fill`last {duel:plain} ${formatDate(l1, "MMM d")}`);
      for (const s of strainCues(pn, today)) cues.push(`you wrote "${s.cue}" on ${formatDate(s.date, "MMM d")}`);
      const lr = lastDate(pn.recognitions);
      if (!lr || daysSince(lr, today) >= 30) cues.push(lr ? `last recognized ${formatDate(lr, "MMM d")}` : "not recognized yet");
      const plan = (ctx.plans ?? []).find((x) => x.person === p.name && x.status !== "done" && x.goal.trim());
      if (plan && isOverdue(plan)) cues.push(fill("{quest} check-in overdue"));
      if (pn.readiness?.level === "struggling") cues.push("finding their goal hard");
      return { person: p, cues };
    })
    .filter((x) => x.cues.length > 0)
    .sort((a, b) => b.cues.length - a.cues.length)
    .map((x) => ({ ...x, strain: strainSigns(ctx.of(x.person)) }));
  return { checkIns, ownLoad: ownLoad(ctx.me) };
}

/* ---------- Weekly self-check ---------- */

const SELF_CHECK_WEEKS = 8;

/** This week's ticks, the streak and each check's 8-week history (dots oldest first). */
export function selfCheck(all: Record<string, string[]>, today: string) {
  const weeks = lastWeeks(today, SELF_CHECK_WEEKS);
  const thisWeek = weeks[0]!;
  const ticked = new Set(all[thisWeek] ?? []);
  const streak = selfCheckStreak(all, today);
  const checks = leaderChecks();
  return {
    thisWeek,
    summary: `This week: ${ticked.size} of ${checks.length}${streak > 1 ? ` · ${streak}-week streak` : ""}. Dots show the last ${SELF_CHECK_WEEKS} weeks, oldest first.`,
    items: checks.map((c) => {
      const dots = [...weeks].reverse().map((w) => (all[w] ?? []).includes(c.label));
      return {
        label: c.label,
        text: c.text,
        checked: ticked.has(c.label),
        historyLabel: `${c.label} history: ${dots.filter(Boolean).length} of the last ${weeks.length} weeks`,
        dots,
      };
    }),
  };
}

/** Every week's self-checks after ticking or unticking `label` this week; ticks keep the order made. */
export function tickSelfCheck(all: Record<string, string[]>, today: string, label: string, on: boolean): Record<string, string[]> {
  const thisWeek = lastWeeks(today, 1)[0]!;
  const next = new Set(all[thisWeek] ?? []);
  if (on) next.add(label);
  else next.delete(label);
  return { ...all, [thisWeek]: [...next] };
}

/* ---------- Your leadership ---------- */

const RAPPORT_ORDER = ["flex", "complement", "natural"] as const;

/** How your own strengths show up as a leader, and the rest of the party through your eyes. */
export function yourLeadership(me: Person, people: Person[]) {
  const prof = leaderProfile(me);
  const principle = PRINCIPLES.find((p) => p.id === prof.principle);
  const party = people.filter((p) => p.name !== me.name);
  const map = flexMap(me, party);
  const groups = RAPPORT_ORDER.map((r) => ({
    rapport: r,
    title: RAPPORT_LABEL[r].game,
    label: RAPPORT_LABEL[r].label,
    hint: RAPPORT_LABEL[r].hint,
    people: map[r].map((x) => ({ name: x.person.name, href: personHref(x.person.name), why: x.why })),
  }));
  const mySyn = synergies(me).map((s) => ({ pair: `${s.a} + ${s.b}`, best: s.best, watch: s.watch }));
  const frame = expectationsFrame();
  const program = COMPANY_MODEL.supportReferral?.program;
  const others = otherPrinciplesCount();
  return {
    intro: `How your own strengths show up ${frame ? `in ${frame}` : "as a leader"}, and where to plan deliberately. Leading well starts with knowing yourself.`,
    selfCare: `Look after yourself too.${program ? ` ${program} is there for managers as well.` : ""}`,
    depthLine: me.themes.length < 34 ? ` ${depthNote(me, true)}` : "",
    pillars: prof.pillars.map((pl) => {
      const meta = pillars().find((p) => p.id === pl.id)!;
      return { id: pl.id, label: meta.label, natural: pl.natural.join(", "), plan: pl.natural.length ? "" : pl.plan, ask: meta.ask };
    }),
    edge: principle
      ? {
          principle: principle.label.toLowerCase(),
          practices: prof.practices
            .map((f) => {
              const t = practiceWithThemes(f);
              return t.charAt(0).toLowerCase() + t.slice(1);
            })
            .join(" and "),
          /** "the other two principles" to partner on; "" when the company has only one. */
          others: others ? `the other ${others} principle${PRINCIPLES.length === 2 ? "" : "s"}` : "",
        }
      : null,
    pressure: prof.pressure,
    overuse: prof.overuse,
    growthTrigger: prof.growth.trigger,
    flex: party.length ? { summary: groups.map((g) => `${g.title} ${g.people.length}`).join(" · "), groups } : null,
    synergies: mySyn.length ? { summary: mySyn.map((s) => s.pair).join(" · "), items: mySyn } : null,
    tensions: { summary: prof.tensions.map((t) => t.label).join(" · "), items: prof.tensions },
  };
}
