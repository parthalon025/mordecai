import { fill, word } from "@/lib/skin";
// Tactics plan: what each Tactics tab shows, worked out from the people and what's on file.
// Pure: the page passes in its inputs (and the knowledge lookup) and renders the result.
import { careAndClarity, keepRethink } from "@/lib/leadership";
import { briefing, coverage, depthLabel, depthNote, mirrorThemes, reportLine, type Knowledge } from "@/lib/knowledge";
import { PRESSURE_SIGNS, STAGES, phaseName, type TeamStage } from "@/lib/coaching";
import type { PrepSection } from "@/lib/email";
import {
  DOMAIN_OPENING,
  FEEDBACK_STEPS,
  FEEDBACK_TIPS,
  FEEDBACK_TOPICS,
  FRICTION_STEPS,
  KICKOFF,
  PATH_NEEDS,
  SAY_IT_STRAIGHT,
  STEP_IN,
  WORK_NEEDS,
  changeKind,
  changeTiming,
  drainingFor,
  firstOneOnOneQuestions,
  frictionBetween,
  inferNeeds,
  kickoffFor,
  newcomerFit,
  onboardingPlan,
  placeForChange,
  exercises,
  recommendExercises,
  staffing,
  type Exercise,
  type FeedbackTopic,
  type Fit,
  type Staffing,
} from "@/lib/playbook";
import { firstName, type Person, type Roster } from "@/lib/roster";
import { pathById, pathName } from "@/lib/paths";
import { exerciseRoles, pairsText, type ExerciseRoles } from "@/lib/roles";
import { flexFor } from "@/lib/flex";
import { plural } from "@/lib/text";
import { GROWTH_RANGE, GROWTH_TO, NATURAL_LABEL, isNatural } from "@/lib/ranks";

type Of = (p: Person) => Knowledge;

/** Most needs a piece of work can pick. */
export const MAX_NEEDS = 3;

export const themeList = (xs: { theme: string; rank: number }[]) => xs.map((t) => `${t.theme} #${t.rank}`).join(", ");

/* ---------- Who should take this? ---------- */

export interface OfferEmail {
  label: string;
  title: string;
  description: string;
  subject: string;
  note: string;
}

export function offerEmail(fit: Fit, work: string, needs: string, signOff: string): OfferEmail {
  const first = firstName(fit.person.name);
  const themes = [...fit.natural, ...fit.growth].slice(0, 3).map((t) => t.theme);
  const what = work.trim() || needs;
  return {
    label: `Offer it to ${first}`,
    title: `Offer the work to ${first}`,
    description: `${fit.person.name} · sent from your Outlook`,
    subject: work.trim() ? `Would you take on: ${work.trim()}?` : "A piece of work I think suits you",
    note: `Hi ${first},\n\nI'd like you to take on ${what}. I think it plays to your ${themes.join(", ")}. Can we talk it through in our next 1:1?\n\n${signOff}`,
  };
}

export interface FitView {
  fit: Fit;
  kind: "natural" | "stretch";
  /** The theme their report excerpt is about, when there is one. */
  lead: string;
  fromReport: string;
  /** Their path's name, when this work moves it forward. */
  pathLabel: string;
  capacity: string;
}

export function fitView(fit: Fit, kind: "natural" | "stretch", needIds: string[], k: Knowledge): FitView {
  const path = pathById(k.path);
  const fitsPath = !!path && needIds.some((n) => PATH_NEEDS[path.id].includes(n));
  const lead = (kind === "natural" ? fit.natural[0] : fit.growth[0])?.theme ?? "";
  const first = firstName(fit.person.name);
  return {
    fit,
    kind,
    lead,
    fromReport: lead ? reportLine(k, lead, "succeed") : "",
    pathLabel: fitsPath && path ? pathName(path) : "",
    capacity: k.questOverdue
      ? fill`${first}'s {quest} check-in is overdue, so check their capacity first.`
      : k.readiness === "struggling"
        ? `${first} is finding their current goal hard, so weigh their capacity.`
        : "",
  };
}

export interface StaffingPlan {
  needs: string[];
  /** The line under the work box: how the needs were picked. */
  hint: string;
  /** Lower-case labels of the chosen needs, joined with "and". */
  needLabel: string;
  result: Staffing | null;
  natural: FitView[];
  stretch: FitView[];
  naturalEmpty: string;
  /** People with part of their ranking on file who may fit better than shown. */
  unknownFitNote: string;
  partnerText: string;
  noPartnerText: string;
  stretchEmpty: string;
  draining: { person: Person; text: string }[];
  handOff: string[];
  sections: PrepSection[];
  emailHeading: string;
}

export function staffingPlan(people: Person[], work: string, picked: string[] | null, of: Of): StaffingPlan {
  const inferred = inferNeeds(work);
  // The description picks the needs until the manager chooses them by hand.
  const needs = picked ?? inferred;
  const result = needs.length ? staffing(people, needs) : null;
  const draining = needs.length ? drainingFor(people, needs) : [];
  const unknownFit = result ? people.filter((p) => p.themes.length < 34 && !result.natural.some((f) => f.person.name === p.name)) : [];
  const anyGrowthRange = people.some((p) => p.themes.length >= GROWTH_TO);
  const chosen = WORK_NEEDS.filter((n) => needs.includes(n.id));
  const needLabel = chosen.map((n) => n.label.toLowerCase()).join(" and ");
  // How to hand it to the top pick, from what you've recorded about them.
  const pick = result?.natural[0]?.person;
  const pickK = pick ? of(pick) : null;
  const handOff = pick && pickK ? kickoffFor(firstName(pick.name), pickK.readiness, pickK.path) : [];
  const sections: PrepSection[] = result
    ? [
        { title: "What it needs", lines: chosen.map((n) => ({ text: n.label })) },
        { title: "Natural fit", lines: result.natural.map((f) => ({ label: f.person.name, text: themeList(f.natural) })) },
        ...(result.partner ? [{ title: "Pair with", lines: [{ label: result.partner.fit.person.name, text: `covers ${result.partner.covers.join(", ").toLowerCase()}` }] }] : []),
        ...(result.stretch.length ? [{ title: "Stretch", lines: result.stretch.map((f) => ({ label: f.person.name, text: themeList(f.growth) })) }] : []),
        ...(draining.length ? [{ title: "Likely draining", lines: draining.map((d) => ({ label: d.person.name, text: themeList(d.low) })) }] : []),
        { title: "Kickoff brief", lines: [...KICKOFF, ...handOff.map((text) => ({ label: "Hand-off", text }))] },
      ]
    : [];
  const hint = picked
    ? "You chose the needs below. "
    : work.trim()
      ? inferred.length
        ? `Picked from your description: ${WORK_NEEDS.filter((n) => inferred.includes(n.id)).map((n) => n.label.toLowerCase()).join("; ")}. Change them below if needed.`
        : "Couldn't tell what this work needs from the description. Pick up to three below."
      : "Describe the work and the needs below are picked for you, or choose them yourself.";
  return {
    needs,
    hint,
    needLabel,
    result,
    natural: result ? result.natural.map((f) => fitView(f, "natural", needs, of(f.person))) : [],
    stretch: result ? result.stretch.map((f) => fitView(f, "stretch", needs, of(f.person))) : [],
    naturalEmpty: fill`Nobody has these in their ${NATURAL_LABEL}. Look at the stretch options, or bring in help from outside the {party}.`,
    unknownFitNote: unknownFit.length
      ? `${unknownFit.length === 1 ? `${unknownFit[0]!.name} has` : `${plural(unknownFit.length, fill("{crawler}"), fill("{crawler:many}"))} have`} only part of their ranking on file, so they may fit better than this shows. Ask for their All 34.`
      : "",
    partnerText:
      result?.partner && result.natural[0]
        ? `Covers what ${firstName(result.natural[0].person.name)} is lighter on: ${result.partner.covers.join(", ").toLowerCase()}.`
        : "",
    noPartnerText: needs.length < 2 ? "Pick two or more needs to find a partner who covers the gaps." : "The top fit covers every need on their own.",
    stretchEmpty: anyGrowthRange
      ? `No one has this in their growth zone (themes ${GROWTH_RANGE}).`
      : `Stretch picks need themes ${GROWTH_RANGE}, and no one has those on file yet. All 34 reports unlock this.`,
    draining: draining.map((d) => ({
      person: d.person,
      text: `This leans on ${firstName(d.person.name)}'s lowest themes (${themeList(d.low)}). If it goes to them, pair them with a natural fit.`,
    })),
    handOff,
    sections,
    emailHeading: work.trim() ? `Staffing: ${work.trim()}` : "Who should take this?",
  };
}

/* ---------- Feedback ---------- */

export interface FeedbackPlan {
  person: Person;
  topicLabel: string;
  sections: PrepSection[];
  emailHeading: string;
}

export function feedbackPlan(people: Person[], name: string, topic: FeedbackTopic, of: Of, me: Person | undefined): FeedbackPlan | null {
  const person = people.find((p) => p.name === name);
  if (!person) return null;
  const t = FEEDBACK_TOPICS.find((x) => x.id === topic)!;
  const domain = person.dominantDomains[0];
  const tips = person.themes.filter((x) => isNatural(x.rank) && FEEDBACK_TIPS[x.theme]).map((x) => ({ label: x.theme, text: FEEDBACK_TIPS[x.theme]! }));
  const k = of(person);
  // Only what's actually on file for this person shapes these lines.
  const fx = me && me.name !== person.name ? flexFor(me, person, k.readiness ?? null) : null;
  const known = [
    ...briefing(k, me).lines.filter((l) => l.label !== "History" && l.label !== word("alliance")),
    ...(fx ? [{ label: word("flex"), text: fx.pulls[0] ? `Your ${fx.pulls[0].mine} and their ${fx.pulls[0].theirs}: ${fx.pulls[0].flex}` : fx.speak }] : []),
  ];
  const flagged = person.themes
    .filter((x) => isNatural(x.rank))
    .map((x) => ({ label: x.theme, text: reportLine(k, x.theme, "blindSpot") }))
    .filter((l) => l.text)
    .slice(0, 2);
  const kr = keepRethink(person);
  return {
    person,
    topicLabel: t.label,
    emailHeading: `Feedback plan · ${person.name}`,
    sections: [
      ...(domain ? [{ title: "Open", lines: [{ text: DOMAIN_OPENING[domain] }] }] : []),
      { title: "Tailored to what you know", lines: known },
      { title: "Care and accountability", lines: careAndClarity(me, firstName(person.name)).map((text) => ({ text })) },
      ...(flagged.length ? [{ title: "Their report flags", lines: flagged }] : []),
      { title: "Land it with their strengths", lines: tips },
      { title: "Structure", lines: FEEDBACK_STEPS.map((s) => ({ text: s })) },
      { title: "Ask", lines: [{ text: t.ask }] },
      { title: "Keep doing", lines: kr.keep.map((x) => ({ label: x.theme, text: x.text })) },
      { title: "Rethink", lines: kr.rethink.map((x) => ({ label: x.theme, text: x.text })) },
      ...(domain ? [{ title: "Watch for", lines: [{ text: PRESSURE_SIGNS[domain] }] }] : []),
    ],
  };
}

/* ---------- Friction ---------- */

export interface FrictionPlan {
  pa: Person;
  pb: Person;
  read: ReturnType<typeof frictionBetween>;
  tensions: { key: string; title: string; where: string; bridge: string }[];
  mirrorLines: { label: string; text: string }[];
  /** Shown instead of the tension list when nothing pulls apart. */
  nothingText: string;
  showPullApart: boolean;
  allianceText: string;
  partialNote: string;
  commonText: string;
  sections: PrepSection[];
  emailHeading: string;
}

export function frictionPlan(people: Person[], a: string, b: string, of: Of): FrictionPlan | null {
  const pa = people.find((p) => p.name === a);
  const pb = people.find((p) => p.name === b && p.name !== a);
  if (!pa || !pb) return null;
  const read = frictionBetween(pa, pb);
  const fa = firstName(pa.name), fb = firstName(pb.name);
  const mirrorLines = mirrorThemes(pa, pb).map((m) => ({
    label: m.theme,
    text: `${firstName(m.high.name)}'s #${m.highRank} and ${firstName(m.low.name)}'s #${m.lowRank}: what comes naturally to ${firstName(m.high.name)} takes effort for ${firstName(m.low.name)}.`,
  }));
  const ka = of(pa);
  const together = ka.allies.includes(pb.name) ? "active" : ka.pastAllies.includes(pb.name) ? "ended" : "";
  const allianceText = together === "active" ? fill("They're in an active {alliance}: agree how they'll disagree within it.") : together === "ended" ? fill("Their {alliance} has ended: ask each of them what didn't work.") : "";
  const partial = [pa, pb].filter((p) => p.themes.length < 10);
  const known = partial.length ? partial.map((p) => `${firstName(p.name)}: ${depthLabel(p)}`).join(", ") : "";
  const pulls = read.tensions.length > 0 || !!read.axis;
  const tensions = read.tensions.map((x) => ({ key: `${x.aTheme}-${x.bTheme}`, title: `${x.aTheme} (${fa}) vs ${x.bTheme} (${fb})`, where: x.where, bridge: x.bridge }));
  return {
    pa,
    pb,
    read,
    tensions,
    mirrorLines,
    nothingText:
      !pulls && mirrorLines.length === 0
        ? partial.length
          ? `None of the common tension pairs show up in the themes on file (${known}). Their other themes are unknown, so ask each of them where they clash.`
          : "None of the common tension pairs show up in their top 10. The friction may be about workload, roles or something outside strengths. Ask each of them."
        : "",
    showPullApart: pulls,
    allianceText,
    partialNote: partial.length > 0 && pulls ? `Based on the themes on file (${known}); there may be more tension pairs in themes they haven't shared.` : "",
    commonText: read.shared.length > 0 ? `Both have ${read.shared.join(", ")} in their top 10. Start there.` : "",
    emailHeading: `Friction plan · ${pa.name} and ${pb.name}`,
    sections: [
      ...(read.tensions.length ? [{ title: "Where they pull apart", lines: tensions.map((x) => ({ label: x.title, text: `${x.where} Bridge: ${x.bridge}` })) }] : []),
      ...(read.axis ? [{ title: read.axis.label, lines: [{ text: read.axis.friction }] }] : []),
      ...(mirrorLines.length ? [{ title: "Opposite ends", lines: mirrorLines }] : []),
      ...(read.shared.length ? [{ title: "Common ground", lines: [{ text: `Both lead with ${read.shared.join(", ")}. Start there.` }] }] : []),
      ...(allianceText ? [{ title: fill("Their {alliance}"), lines: [{ text: allianceText }] }] : []),
      { title: "Talking points", lines: FRICTION_STEPS.map((s) => ({ text: s })) },
      { title: "When to step in", lines: STEP_IN.map((s) => ({ text: s })) },
    ],
  };
}

/* ---------- Change planner ---------- */

/** "Moving to a new ticketing tool in March" → "moving to a new ticketing tool in March". */
function lowerFirst(s: string): string {
  return s && /^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;
}

export function changePlan(people: Person[], what: string) {
  const placed = placeForChange(people);
  const groups = placed.groups.filter((g) => g.people.length > 0);
  const askFirst = placed.askFirst;
  const desc = what.trim().replace(/[.!\s]+$/, "");
  const kind = changeKind(desc);
  const when = changeTiming(desc);
  // Each group's plan, tailored to the change described.
  const plans = groups.map((g, i) => {
    const say = desc ? `About ${lowerFirst(desc)}: ${g.group.say.charAt(0).toLowerCase()}${g.group.say.slice(1)}` : g.group.say;
    const timing = when ? `${g.group.when} It lands ${/^(in|by|on|from|starting|before|after|next|this)\b/i.test(when) ? when : `on ${when}`}${i === 0 ? ", so start with this group well before then" : ""}.` : g.group.when;
    return { ...g, say, timing, tip: kind?.tips[g.group.id] };
  });
  const sections: PrepSection[] = [
    ...(kind || when ? [{ title: "The change", lines: [...(kind ? [{ label: "Kind", text: kind.label }] : []), ...(when ? [{ label: "Lands", text: when }] : [])] }] : []),
    ...plans.map((g) => ({
      title: `${g.group.label}: ${g.people.map((p) => p.name).join(", ")}`,
      lines: [
        { label: "They need", text: g.group.need },
        ...(g.tip ? [{ label: "For this change", text: g.tip }] : []),
        { label: "Say", text: g.say },
        { label: "When", text: g.timing },
        { label: "Their role", text: g.group.role },
      ],
    })),
    ...(askFirst.length
      ? [{ title: `Ask first: ${askFirst.map((p) => p.name).join(", ")}`, lines: [{ text: "The themes they've shared don't show how they tend to take change. Ask them before the announcement." }] }]
      : []),
    { title: "Say it straight", lines: SAY_IT_STRAIGHT.map((text) => ({ text })) },
  ];
  return {
    plans,
    askFirst,
    askFirstText: `The themes they've shared don't show how they tend to take change. Ask ${askFirst.length === 1 ? "them" : "each of them"} before the announcement rather than guessing.`,
    readHint: !desc
      ? "Describe the change and the plan below is tailored to it: what each group hears, what they need and when."
      : kind || when
        ? `Read as: ${[kind?.label, when ? `lands ${when}` : ""].filter(Boolean).join(" · ")}. The plan below is tailored to it.`
        : fill("The plan below uses your words. Mention the kind of change (a tool, {party:a} change, a process, a priority, a location) or when it lands for more tailored steps."),
    sections,
    emailHeading: desc ? `Change plan: ${desc}` : "Change plan",
    emailSubtitle: plural(people.length, fill("{crawler}"), fill("{crawler:many}")),
  };
}

/* ---------- New crawler ---------- */

export function newcomerView(roster: Roster, name: string, party: string) {
  const people = roster.people;
  const person = people.find((p) => p.name === name);
  if (!person) return null;
  const fit = newcomerFit(person, people);
  const active = roster.pairingHistory.filter((h) => h.status === "active" && h.names.includes(name));
  // Their buddy: an active alliance if they have one, otherwise the best match.
  const ally = active[0]?.names.find((n) => n !== name);
  const buddy = ally ?? fit.buddies[0]?.person.name;
  return {
    person,
    fit,
    /** Names already in an active alliance with them. */
    allied: new Set(active.flatMap((h) => h.names)),
    plan90: onboardingPlan(person, party, buddy ? firstName(buddy) : undefined),
    depthNote: depthNote(person),
    /** Show the depth note at the top (under 10 themes) and under the plan (under 5). */
    depthTop: person.themes.length < 10,
    depthPlan: person.themes.length < 5,
    addsEmpty:
      fit.adds.length === 0 && fit.unique.length === 0
        ? person.themes.length < 5
          ? "Not enough of their ranking is on file to see what they add yet. Ask for their report."
          : `Their strengths overlap with the ${party}. They'll fit in fast; give them room to stand out.`
        : "",
    adds: fit.adds.map((x) => ({ domain: x.domain, text: `${x.theirs} of their top 10 · ${party} average ${x.teamAvg}` })),
    uniqueText: fit.unique.length > 0 ? themeList(fit.unique) : "",
    commonText: fit.common.length > 0 ? `${fit.common.map((c) => `${c.theme} (${c.count} others)`).join(", ")}. Common ground to connect on.` : "",
    questions: firstOneOnOneQuestions(person),
    buddies: fit.buddies.map((b) => ({ person: b.person, why: b.why.join(" · ") })),
  };
}

/* ---------- Battle kit ---------- */

export function meetingKit(people: Person[], stage: TeamStage | "") {
  const picks = recommendExercises(people, stage);
  // Spread facilitation: each recommended exercise goes to a different crawler where possible.
  const used: string[] = [];
  const roleFor = new Map<string, ExerciseRoles>();
  for (const e of picks) {
    const r = exerciseRoles(e, people, [], used);
    if (r.facilitator) used.push(r.facilitator.person.name);
    roleFor.set(e.id, r);
  }
  const rest: Exercise[] = exercises().filter((e) => !picks.some((x) => x.id === e.id));
  const stageLabel = STAGES.find((s) => s.id === stage)?.label;
  const sections: PrepSection[] = picks.map((e) => {
    const r = roleFor.get(e.id);
    return {
      title: `${e.title} · ${phaseName(e.phase)} · ${e.minutes} min`,
      lines: [
        ...e.steps.map((s) => ({ text: s })),
        ...(r?.facilitator ? [{ label: "Facilitator", text: r.facilitator.person.name }] : []),
        ...(r && r.pairs.length ? [{ label: "Pairs", text: pairsText(r.pairs) }] : []),
      ],
    };
  });
  return {
    picks,
    roleFor,
    rest,
    stageLabel,
    coverageNote: coverage(people).note,
    sections,
    emailSubtitle: stageLabel ? `Stage: ${stageLabel}` : "",
  };
}
