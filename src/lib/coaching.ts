import type { Domain } from "@/lib/roster";
import { fill, fillAll, fromSkin, type Skin } from "@/lib/skin";

// Built-in manager guidance. Grounded in established practice: motivation
// needs (autonomy, competence, belonging), adapting leadership style to the
// person's readiness for a goal, team development stages, psychological
// safety, open coaching questions, and sustainable performance. Links between
// themes and these ideas are coaching prompts, not Gallup research. Text is
// written once with {term} placeholders that the Skin fills in (fill, in skin.ts).

/* ---------- Per theme: recognition, drains, a starter quest ---------- */

export interface ThemeCoaching {
  recognize: string;
  drains: string;
  quest: string;
}

const THEME_COACHING_TEXT: Record<string, ThemeCoaching> = {
  Analytical: { recognize: "Credit the rigor behind a decision, not just the outcome.", drains: "Being asked to accept conclusions without the data.", quest: "Own the root-cause analysis for one recurring {party} problem and present findings." },
  Context: { recognize: "Thank them for the history that prevented a repeat mistake.", drains: "Change announced with no explanation of why.", quest: "Write the 'how we got here' brief for a project being handed over." },
  Futuristic: { recognize: "Name how their picture of the future rallied people.", drains: "Endless short-term firefighting with no horizon.", quest: "Draft and share a one-page 12-month vision for a workstream." },
  Ideation: { recognize: "Call out the idea that changed the approach.", drains: "Repetitive work with no room to improve it.", quest: "Run one brainstorm and take the best idea to a small pilot." },
  Input: { recognize: "Recognize them as the go-to resource others rely on.", drains: "Being cut off from information.", quest: "Build a shared resource library for one recurring {party} question." },
  Intellection: { recognize: "Acknowledge the depth of their thinking in writing.", drains: "Being pushed to decide on the spot.", quest: "Write a short think-piece on a hard problem and lead the discussion." },
  Learner: { recognize: "Celebrate a new skill they picked up and applied.", drains: "Plateaus with nothing new to learn.", quest: "Learn one new skill and teach it back to the {party}." },
  Strategic: { recognize: "Point to the path they spotted that others missed.", drains: "Being handed a fixed plan with no options.", quest: "Map three options for an upcoming decision and recommend one." },
  Achiever: { recognize: "Acknowledge their output and stamina specifically.", drains: "Days with nothing finished; vague goals.", quest: "Set a visible weekly target on one priority and track completion." },
  Arranger: { recognize: "Credit how they fit people and resources together.", drains: "Rigid processes that block better setups.", quest: "Reorganize how one project's work is split for a better result." },
  Belief: { recognize: "Connect their contribution to the values it served.", drains: "Work that conflicts with their values.", quest: "Lead an effort that ties directly to the {party}'s mission." },
  Consistency: { recognize: "Thank them for making things fair and predictable.", drains: "Favoritism and shifting rules.", quest: "Design a clear, fair process for one recurring {party} decision." },
  Deliberative: { recognize: "Credit the risk they caught before it hurt.", drains: "Pressure to commit before risks are understood.", quest: "Run a pre-mortem on an upcoming launch and own the mitigation list." },
  Discipline: { recognize: "Recognize the order and reliability they create.", drains: "Constant last-minute changes.", quest: "Build a routine or checklist that removes chaos from one workflow." },
  Focus: { recognize: "Note how their prioritization kept the {party} on track.", drains: "Scattered priorities and interruptions.", quest: "Own one priority end to end with clear milestones." },
  Responsibility: { recognize: "Thank them for the commitments they reliably keep.", drains: "Unclear ownership; others not following through.", quest: "Take full ownership of one deliverable and its stakeholder updates." },
  Restorative: { recognize: "Credit the problem they solved and the pain it removed.", drains: "Being told to ignore known issues.", quest: "Own a fix for one recurring defect or friction point." },
  Adaptability: { recognize: "Thank them for staying steady when plans changed.", drains: "Rigid long-range plans with no flex.", quest: "Be the point person for a fast-moving or changing piece of work." },
  Connectedness: { recognize: "Name how they linked the work to a bigger purpose.", drains: "Siloed work with no sense of the whole.", quest: "Connect two {party:many} working on related problems." },
  Developer: { recognize: "Recognize the growth they sparked in someone else.", drains: "No one to help grow.", quest: "Mentor a newer {crawler} on one skill for a month." },
  Empathy: { recognize: "Acknowledge how they read and supported the room.", drains: "Cold, purely transactional work.", quest: "Gather and share how a change is landing with the people affected." },
  Harmony: { recognize: "Credit the common ground they found.", drains: "Unproductive conflict and posturing.", quest: "Facilitate agreement on one decision where people disagree." },
  Includer: { recognize: "Thank them for bringing someone into the conversation.", drains: "Exclusive groups and closed decisions.", quest: "Make onboarding warmer for the next new {crawler}." },
  Individualization: { recognize: "Recognize how they tailored work to each person.", drains: "One-size-fits-all rules.", quest: "Match people to tasks on one project based on what each does best." },
  Positivity: { recognize: "Name the energy they brought to a hard stretch.", drains: "Chronic negativity.", quest: "Lead how the {party} celebrates wins for one quarter." },
  Relator: { recognize: "Recognize the trust they've built with a partner.", drains: "Constantly shifting {party:many}; surface-level contact.", quest: "Deepen one key working relationship with a regular check-in." },
  Activator: { recognize: "Credit them for getting something moving.", drains: "Endless discussion without action.", quest: "Kick off one stalled initiative and land the first milestone." },
  Command: { recognize: "Acknowledge the clarity they brought when it was needed.", drains: "Indecision and unclear authority.", quest: "Own a decision that has been stuck and drive it to closure." },
  Communication: { recognize: "Name the message they made land.", drains: "No chance to present or explain.", quest: "Tell the story of a project's results to stakeholders." },
  Competition: { recognize: "Recognize the result against a clear benchmark.", drains: "No scoreboard; no way to measure winning.", quest: "Set a measurable target against a benchmark and chase it." },
  Maximizer: { recognize: "Credit them for taking something good to great.", drains: "Being stuck fixing weaknesses.", quest: "Take one thing the {party} does well and make it excellent." },
  "Self-Assurance": { recognize: "Acknowledge their sound judgment under uncertainty.", drains: "Being second-guessed on everything.", quest: "Make the call on an ambiguous situation and own it." },
  Significance: { recognize: "Recognize their impact visibly, in front of others.", drains: "Invisible work with no recognition.", quest: "Lead a high-visibility project with a clear measure of impact." },
  Woo: { recognize: "Thank them for the relationships they opened.", drains: "Isolated work with no new people.", quest: "Build relationships with three new stakeholders this quarter." },
};

export const THEME_COACHING: Record<string, ThemeCoaching> = fromSkin(() => fillAll(THEME_COACHING_TEXT));

/* ---------- Motivation needs by domain ---------- */

export type Need = "Autonomy" | "Competence" | "Belonging";

const DOMAIN_NEEDS_TEXT: Record<Domain, { need: Need; move: string }[]> = {
  "Strategic Thinking": [
    { need: "Autonomy", move: "Give them the problem, not the solution; let them choose the approach." },
    { need: "Competence", move: "Stretch them with complex, ambiguous questions." },
    { need: "Belonging", move: "Ask for their thinking early so their analysis shapes decisions." },
  ],
  Executing: [
    { need: "Autonomy", move: "Agree on the outcome and deadline, then let them run the plan." },
    { need: "Competence", move: "Make progress visible; finishing things fuels them." },
    { need: "Belonging", move: "Thank them for reliability; don't take follow-through for granted." },
  ],
  Influencing: [
    { need: "Autonomy", move: "Give them a visible stage and room to drive." },
    { need: "Competence", move: "Hand them a goal they can win and a way to show the result." },
    { need: "Belonging", move: "Let them represent the {party} and bring others along." },
  ],
  "Relationship Building": [
    { need: "Autonomy", move: "Let them shape how the {party} works together." },
    { need: "Competence", move: "Use them to onboard, mentor or mediate, and say it matters." },
    { need: "Belonging", move: "Protect real connection time; check in on them as a person." },
  ],
};

export const DOMAIN_NEEDS: Record<Domain, { need: Need; move: string }[]> = fromSkin(() => fillAll(DOMAIN_NEEDS_TEXT));

/* ---------- Leadership style for a quest ---------- */

export type Style = "Directing" | "Coaching" | "Supporting" | "Delegating";

export const STYLE_HOW: Record<Style, string> = {
  Directing: "New goal: set clear steps, examples and short check-ins.",
  Coaching: "Building skill and confidence: explain the why, ask for their ideas, check in often.",
  Supporting: "Capable but needs backing: listen, encourage and remove obstacles; let them lead the how.",
  Delegating: "Ready to own it: agree on the outcome, then step back and stay available.",
};

export function suggestStyle(plan: { status: string; checkIn: string; goal: string } | undefined, overdue: boolean): { style: Style; why: string } {
  if (!plan || !plan.goal) return { style: "Directing", why: fill("No {quest} yet, so start by agreeing a clear goal together.") };
  if (plan.status === "not-started") return { style: "Coaching", why: fill("The {quest} hasn't started; build commitment and a first step together.") };
  if (plan.status === "in-progress" && overdue) return { style: "Coaching", why: "The check-in has slipped; re-plan together and shorten the cycle." };
  if (plan.status === "in-progress") return { style: "Supporting", why: fill("The {quest} is moving; back them and remove obstacles.") };
  return { style: "Delegating", why: fill("The {quest} is done; give the next goal with more ownership.") };
}

/* ---------- Coaching questions (open, person-led) ---------- */

export const OPEN_QUESTIONS = [
  "What would make the next two weeks a win for you?",
  "Where did you feel at your best recently, and what made that possible?",
  "What's getting in the way, and what have you already tried?",
  "On a scale of 1 to 10, how ready are you to take this on? What would move it up one point?",
  "What support would help most from me?",
];

export const REFLECTION_QUESTIONS = [
  "What happened since we last talked?",
  "What did you notice about how you used your strengths?",
  "What will you try differently before the next check-in?",
];

/* ---------- Manager and report: domain-to-domain tips ---------- */

export function lensTip(manager: Domain, report: Domain): string {
  if (manager === report)
    return `You both lead with ${manager}. You'll understand each other quickly, but you share the same blind spots; invite a different view on important decisions.`;
  const key = `${manager}>${report}`;
  const tips: Record<string, string> = {
    "Strategic Thinking>Executing": "You think in options; they think in actions. Agree on the plan sooner than feels natural, then let them run.",
    "Executing>Strategic Thinking": "You want to move; they want to think it through. Give them a deadline for options before you commit.",
    "Strategic Thinking>Influencing": "You weigh ideas quietly; they persuade out loud. Give them airtime before you decide, and share your reasoning.",
    "Influencing>Strategic Thinking": "You drive the conversation; they need time to think. Send topics ahead and ask for their view in writing.",
    "Strategic Thinking>Relationship Building": "You focus on the problem; they focus on the people. Ask how a decision will land on the {party}.",
    "Relationship Building>Strategic Thinking": "You lead with care; they lead with analysis. Bring data to the conversation, not just reassurance.",
    "Executing>Influencing": "You want it done; they want it seen. Let them champion the result while you keep the work on track.",
    "Influencing>Executing": "You set the pace in public; they deliver behind the scenes. Recognize the follow-through others don't see.",
    "Executing>Relationship Building": "You push for output; they protect the {party}. Check how the pace is affecting people before adding more.",
    "Relationship Building>Executing": "You build trust; they build results. Be specific about expectations; warmth isn't clarity.",
    "Influencing>Relationship Building": "You move fast to persuade; they move at the speed of trust. Slow down and invite their read on people.",
    "Relationship Building>Influencing": "You seek consensus; they want to win the room. Give them the floor, and step in if others go quiet.",
  };
  return fill(tips[key] ?? "Your strengths differ; agree on how you'll make decisions and communicate.");
}

/* ---------- Party: overused-theme risks ---------- */

// What a team can over-rely on when many people share a theme.
const OVERLAP_RISK_TEXT: Partial<Record<string, string>> = {
  Analytical: "Analysis paralysis; set a decide-by date.",
  Deliberative: "Risk-aversion can stall bets; agree what 'good enough' looks like.",
  Futuristic: "Optimistic plans; build in a reality check on timelines.",
  Strategic: "Jumping to a path before others are aligned; show the reasoning.",
  Ideation: "Too many new ideas, too little finishing; cap work in progress.",
  Input: "Collecting information without deciding.",
  Learner: "Learning for its own sake; tie it to outcomes.",
  Achiever: "Overcommitting near deadlines; watch for burnout.",
  Responsibility: "Saying yes to everything; protect capacity.",
  Focus: "Tunnel vision; schedule a step back to scan the wider picture.",
  Discipline: "Resisting needed change; review processes on a cadence.",
  Consistency: "One-size-fits-all rules; leave room for exceptions.",
  Context: "Anchoring on how it was done before.",
  Belief: "Seeing only evidence that confirms the {party}'s values; invite challenge.",
  Restorative: "Focusing on what's broken; also name what's working.",
  Harmony: "Avoiding conflict; assign someone to argue the other side.",
  Includer: "Slow decisions from involving everyone; clarify who decides.",
  Empathy: "Absorbing stress from others; normalize boundaries.",
  Positivity: "Glossing over problems; make it safe to raise bad news.",
  Adaptability: "Drifting without a plan; set a few fixed anchors.",
  Command: "Strong voices crowding out quieter ones; use round-robins.",
  "Self-Assurance": "Overconfidence; ask 'what would change our mind?'",
  Competition: "Internal rivalry; compete against benchmarks, not each other.",
  Activator: "Starting before thinking it through; add a short pause to plan.",
  Communication: "Talking over listening; build in quiet thinking time.",
  Woo: "Breadth of relationships over depth.",
  Significance: "Chasing visible work over essential work.",
  Maximizer: "Neglecting basics that need fixing.",
};

export const OVERLAP_RISK: Partial<Record<string, string>> = fromSkin(() => fillAll(OVERLAP_RISK_TEXT));

/* ---------- Party: missing domains ---------- */

const DOMAIN_GAP_MOVE_TEXT: Record<Domain, string> = {
  "Strategic Thinking": "Few people lead with analysis or long-range thinking. Schedule regular step-back reviews and ask 'what are we missing?' before big decisions.",
  Executing: "Few people lead with getting things done. Name a clear owner and deadline for every action, and use simple checklists.",
  Influencing: "Few people lead with persuading or taking charge. Decide who speaks for the {party}, and practice making the case for your work.",
  "Relationship Building": "Few people lead with building connection. Protect time for {duel:many,plain} and {party} rituals, and check how changes land on people.",
};

export const DOMAIN_GAP_MOVE: Record<Domain, string> = fromSkin(() => fillAll(DOMAIN_GAP_MOVE_TEXT));

/* ---------- Psychological safety prompts by party make-up ---------- */

/** A Domain holding less than this share of a Party's Top 5 themes is a blind spot. */
export const BLIND_SPOT_SHARE = 0.15;
/** A Domain holding this share of a Party's Top 5 themes or more dominates (under pressure, and in the prompts). */
export const DOMINANT_SHARE = 0.35;

export function safetyPrompts(domainShare: Record<Domain, number>): string[] {
  const out: string[] = [];
  if (domainShare.Influencing >= DOMINANT_SHARE) out.push("Strong voices are common here: use round-robins so quieter people speak first.");
  if (domainShare["Relationship Building"] >= DOMINANT_SHARE) out.push("This {party} values harmony: invite dissent explicitly ('what's the strongest argument against?').");
  if (domainShare.Executing >= DOMINANT_SHARE) out.push("Delivery pressure can hide mistakes: thank people for raising problems early.");
  if (domainShare["Strategic Thinking"] >= DOMINANT_SHARE) out.push("Ideas get debated hard: separate critiquing the idea from the person.");
  out.push("Admit one of your own mistakes this week to show it's safe to do the same.");
  return out.map((t) => fill(t));
}

/* ---------- Party stage ---------- */

export type TeamStage = "forming" | "storming" | "norming" | "performing";

export const STAGES: { id: TeamStage; label: string; leader: string; lean: string[] }[] = fromSkin((skin) => {
  const { stages } = skin.labels;
  return [
  {
    id: "forming",
    label: stages.forming,
    leader: "Set direction, roles and norms clearly; help people get to know each other.",
    lean: ["Includer", "Woo", "Relator", "Communication", "Focus", "Arranger"],
  },
  {
    id: "storming",
    label: stages.storming,
    leader: "Treat conflict as normal. Surface it, keep it about the work, and coach people through it.",
    lean: ["Harmony", "Empathy", "Command", "Consistency", "Individualization", "Deliberative"],
  },
  {
    id: "norming",
    label: stages.norming,
    leader: fill("Shift from directing to supporting; let the {party} set and own its ways of working.", skin),
    lean: ["Discipline", "Responsibility", "Developer", "Arranger", "Consistency", "Connectedness"],
  },
  {
    id: "performing",
    label: stages.performing,
    leader: fill("Delegate, stretch people with bigger goals, and protect the {party} from distraction.", skin),
    lean: ["Maximizer", "Strategic", "Futuristic", "Achiever", "Activator", "Learner"],
  },
  ];
});

/* ---------- Teaming: Align · Act · Adapt ---------- */

export type TeamingPhase = "align" | "act" | "adapt";

/** Align · Act · Adapt, each named for the tabletop habit that does the same job. */
const phase = (skin: Skin, id: TeamingPhase) => {
  const p = skin.labels.teaming[id];
  return { id, game: p.game, label: p.plain };
};

export const TEAMING: { id: TeamingPhase; game: string; label: string; what: string }[] = fromSkin((skin) => [
  { ...phase(skin, "align"), what: "Clarify purpose and priorities, confirm roles and strengths, and agree how you'll work." },
  { ...phase(skin, "act"), what: "Make it easy to speak up, trade perspectives, and coach and help one another." },
  { ...phase(skin, "adapt"), what: "Stay aware, debrief early and often, and change what isn't working." },
]);

/** "Session zero (Align)", or "Align" in a Skin whose word is the phase's own. */
export function phaseName(id: TeamingPhase): string {
  const t = TEAMING.find((x) => x.id === id)!;
  return t.game === t.label ? t.game : `${t.game} (${t.label})`;
}

/** The phase that needs the most attention at each stage. */
export const STAGE_FOCUS: Record<TeamStage, TeamingPhase> = { forming: "align", storming: "act", norming: "act", performing: "adapt" };

/** One prompt per phase, from the party's domain mix, stage and size. */
export function teamingPrompts(share: Record<Domain, number>, stage: TeamStage | "", n: number): Record<TeamingPhase, string> {
  const solo = n < 2;
  const align =
    stage === "forming"
      ? solo
        ? "Write down purpose, priorities and their role, and ask them to say it back in their own words."
        : "Write down purpose, priorities and roles, and ask each {crawler} to say them back."
      : share.Executing < BLIND_SPOT_SHARE
        ? "Few top themes here are Executing: give every priority one owner and a date."
        : share["Strategic Thinking"] >= DOMINANT_SHARE
          ? "Ideas are plentiful here: narrow them to three priorities everyone can repeat."
          : "Revisit purpose and the top three priorities each month, and confirm who owns what.";
  const act = solo
    ? "Make speaking up easy in every {duel:plain}: ask for one risk or idea, and thank them for it."
    : stage === "storming"
      ? "Keep disagreement about the work, and coach {crawler:many} through it rather than settling it for them."
      : share.Influencing >= DOMINANT_SHARE
        ? "Before debate, ask each {crawler} for their view in a minute or less, quietest first."
        : share["Relationship Building"] >= DOMINANT_SHARE
          ? "Before you agree, ask someone to argue the other side."
          : share["Relationship Building"] < BLIND_SPOT_SHARE
            ? "Pair {crawler:many} to coach each other on one skill this month."
            : "Thank the first {crawler} who raises a risk, so others follow.";
  const adapt =
    stage === "performing"
      ? "Run one experiment per cycle with an owner, and debrief what it taught you."
      : share.Executing >= DOMINANT_SHARE
        ? "Fast finishers skip debriefs: book 15 minutes after each milestone."
        : stage === "norming"
          ? "After each milestone, compare what you intended with what happened."
          : "Debrief early and often: what worked, what didn't and what you'll change.";
  return { align: fill(align), act: fill(act), adapt: fill(adapt) };
}

/* ---------- Pressure: burnout signals by domain ---------- */

export const PRESSURE_SIGNS: Record<Domain, string> = {
  "Strategic Thinking": "Overthinking and late-night analysis; give a clear decision point.",
  Executing: "Saying yes to everything and working long hours; cap commitments.",
  Influencing: "Pushing harder and talking over others; build in recovery after big pushes.",
  "Relationship Building": "Absorbing others' stress and avoiding hard calls; check in on them, not just the work.",
};
