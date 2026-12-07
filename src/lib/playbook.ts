import { fill, fillAll, fromSkin } from "@/lib/skin";
import { AXES } from "@/lib/partners";
import { DOMAINS, THEME_DOMAIN, domainCounts, firstName, type Domain, type Pairing, type Person } from "@/lib/roster";
import type { TeamStage, TeamingPhase } from "@/lib/coaching";
import type { ReadinessLevel } from "@/lib/manager-notes";
import type { PathId } from "@/lib/paths";
import { circlesOfImpact, performanceConversation, type Circle } from "@/lib/company-model";
import { isNatural, weight } from "@/lib/ranks";
import { countWord } from "@/lib/text";

export { weight };

// Manager playbook: staffing, feedback, friction, change, new-hire fit,
// recognition, alliance growth and team exercises. These are coaching prompts
// about how people tend to work, not judgments of performance.

const rankOf = (p: Person, theme: string) => p.themes.find((t) => t.theme === theme)?.rank;


/* ---------- Who should take this? ---------- */

export interface WorkNeed {
  id: string;
  label: string;
  themes: string[];
}

export const WORK_NEEDS: WorkNeed[] = [
  { id: "analyze", label: "Dig into data or a hard problem", themes: ["Analytical", "Input", "Intellection", "Deliberative", "Learner"] },
  { id: "plan", label: "Plan and organize moving parts", themes: ["Arranger", "Discipline", "Focus", "Strategic", "Responsibility"] },
  { id: "start", label: "Get something started fast", themes: ["Activator", "Command", "Self-Assurance", "Ideation"] },
  { id: "finish", label: "Push it over the finish line", themes: ["Achiever", "Focus", "Discipline", "Responsibility"] },
  { id: "fix", label: "Fix something that's broken", themes: ["Restorative", "Analytical", "Deliberative", "Responsibility"] },
  { id: "ideas", label: "Come up with new ideas", themes: ["Ideation", "Futuristic", "Strategic", "Connectedness", "Learner"] },
  { id: "persuade", label: "Present, persuade or sell", themes: ["Communication", "Woo", "Command", "Activator", "Self-Assurance"] },
  { id: "relationships", label: "Build trust with a customer or stakeholder", themes: ["Relator", "Woo", "Empathy", "Includer", "Communication"] },
  { id: "consensus", label: "Bring people to agreement", themes: ["Harmony", "Empathy", "Includer", "Arranger", "Consistency"] },
  { id: "coach", label: "Coach or onboard someone", themes: ["Developer", "Individualization", "Maximizer", "Empathy", "Includer"] },
  { id: "vision", label: "Set direction or long-range strategy", themes: ["Strategic", "Futuristic", "Context", "Belief"] },
  { id: "learn", label: "Get up to speed on something new", themes: ["Learner", "Input", "Intellection", "Adaptability"] },
  { id: "quality", label: "Raise the quality bar", themes: ["Maximizer", "Discipline", "Deliberative", "Consistency"] },
  { id: "crisis", label: "Handle a crisis or shifting plans", themes: ["Adaptability", "Self-Assurance", "Restorative", "Command", "Positivity"] },
  { id: "target", label: "Hit a measurable target", themes: ["Competition", "Achiever", "Significance", "Focus"] },
  { id: "energy", label: "Lift morale and energy", themes: ["Positivity", "Includer", "Woo", "Developer"] },
];

// Words in a work description that point to each need.
const NEED_WORDS: Record<string, string[]> = {
  analyze: ["data", "analy", "research", "investigat", "root cause", "metric", "dashboard", "insight", "deep dive", "audit", "model", "numbers", "report"],
  plan: ["plan", "organiz", "organis", "coordinat", "schedul", "logistic", "roadmap", "program", "project manag", "migration", "rollout", "process"],
  start: ["kick off", "kickoff", "launch", "start", "pilot", "new initiative", "get going", "stalled", "jumpstart", "bootstrap"],
  finish: ["deliver", "finish", "deadline", "ship", "complete", "close out", "execute", "backlog", "due"],
  fix: ["fix", "broken", "bug", "issue", "incident", "escalation", "outage", "troubleshoot", "repair", "recover", "problem"],
  ideas: ["idea", "brainstorm", "innovat", "creative", "new approach", "reimagin", "design", "concept", "hackathon"],
  persuade: ["present", "pitch", "sell", "sales", "persuad", "convince", "demo", "keynote", "executive", "briefing", "speak", "proposal"],
  relationships: ["customer", "client", "stakeholder", "partner", "relationship", "account", "trust", "agency", "mission owner"],
  // wording-ok: keywords matched against free text, never shown
  consensus: ["align", "agree", "consensus", "conflict", "mediat", "negotiat", "cross-team", "cross team", "competing", "both teams", "on the same page", "buy-in", "buy in"],
  coach: ["coach", "mentor", "onboard", "train", "new hire", "teach", "develop people", "enable"],
  vision: ["strategy", "strategic", "vision", "long-term", "long term", "direction", "future", "north star", "multi-year"],
  learn: ["learn", "new technology", "new tool", "ramp", "upskill", "certif", "unfamiliar", "explore", "ai "],
  quality: ["quality", "review", "standard", "polish", "accuracy", "compliance", "security", "excellent", "best practice"],
  crisis: ["crisis", "urgent", "emergency", "fire drill", "firefight", "ambigu", "changing", "uncertain", "pivot", "outage"],
  target: ["target", "quota", "goal", "kpi", "okr", "revenue", "growth", "win", "consumption", "number"],
  // wording-ok: keywords matched against free text, never shown
  energy: ["morale", "energy", "culture", "celebrat", "engagement", "burnout", "motivat", "team spirit", "retention"],
};

/** Needs suggested by a free-text work description, strongest first (up to 3). */
export function inferNeeds(text: string): string[] {
  const t = ` ${text.toLowerCase()} `;
  if (t.trim().length < 3) return [];
  return Object.entries(NEED_WORDS)
    .map(([id, words]) => ({ id, hits: words.filter((w) => t.includes(w)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || WORK_NEEDS.findIndex((n) => n.id === a.id) - WORK_NEEDS.findIndex((n) => n.id === b.id))
    .slice(0, 3)
    .map((x) => x.id);
}

export interface Fit {
  person: Person;
  score: number;
  /** Matching themes ranked 1–10. */
  natural: { theme: string; rank: number }[];
  /** Matching themes in their growth zone (ranks 6–17). */
  growth: { theme: string; rank: number }[];
  perNeed: Record<string, number>;
}

export function fitForWork(people: Person[], needIds: string[]): Fit[] {
  const needs = WORK_NEEDS.filter((n) => needIds.includes(n.id));
  return people
    .map((person) => {
      const natural: Fit["natural"] = [];
      const growth: Fit["growth"] = [];
      const perNeed: Record<string, number> = {};
      const seen = new Set<string>();
      for (const n of needs) {
        perNeed[n.id] = 0;
        for (const t of n.themes) {
          const r = rankOf(person, t);
          const w = weight(r);
          perNeed[n.id] += w;
          if (!r || w === 0 || seen.has(t)) continue;
          seen.add(t);
          (isNatural(r) ? natural : growth).push({ theme: t, rank: r });
        }
      }
      const score = Object.values(perNeed).reduce((a, b) => a + b, 0);
      natural.sort((a, b) => a.rank - b.rank);
      growth.sort((a, b) => a.rank - b.rank);
      return { person, score, natural, growth, perNeed };
    })
    .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name));
}

export interface Staffing {
  natural: Fit[];
  stretch: Fit[];
  partner: { fit: Fit; covers: string[] } | null;
}

export function staffing(people: Person[], needIds: string[]): Staffing {
  const fits = fitForWork(people, needIds);
  const natural = fits.filter((f) => f.natural.length > 0).slice(0, 3);
  const lead = natural[0];
  // Stretch: none of the needed themes in their Top 5, but the work sits in their growth zone (ranks 6–17).
  const stretch = fits.filter((f) => f.natural.length === 0 && f.growth.length > 0).slice(0, 2);
  let partner: Staffing["partner"] = null;
  if (lead && needIds.length > 1) {
    const weak = needIds.filter((id) => (lead.perNeed[id] ?? 0) < 2);
    if (weak.length) {
      const best = fits
        .filter((f) => f.person.name !== lead.person.name)
        .map((f) => ({ fit: f, covers: weak.filter((id) => (f.perNeed[id] ?? 0) >= 2) }))
        .filter((x) => x.covers.length > 0)
        .sort((a, b) => b.covers.length - a.covers.length || b.fit.score - a.fit.score)[0];
      if (best) partner = { fit: best.fit, covers: best.covers.map((id) => WORK_NEEDS.find((n) => n.id === id)!.label) };
    }
  }
  return { natural, stretch, partner };
}

/* ---------- Kickoff brief: before the work starts ---------- */

export const KICKOFF: { label: string; text: string }[] = fromSkin(() => fillAll([
  { label: "Outcome", text: "Which customer, business or {party} outcome should change?" },
  { label: "Done", text: "What does job complete look like, and how will you see it?" },
  { label: "Owner", text: "One owner, who makes the final call, and by when." },
  { label: "Checkpoints", text: "Delegate the method; agree the outcome, the constraints and when you'll check in." },
  { label: "Dependencies", text: "Which groups, constraints, or security and quality requirements could change the plan?" },
  { label: "Escalate", text: "When decision rights or risk require it, not just because persuasion is hard." },
]));

const KICKOFF_READINESS: Record<ReadinessLevel, string> = {
  new: "is new to their current goal: agree the first step together, and check in within a week.",
  struggling: "is finding their current goal hard: if they take this, keep checkpoints short and steps small.",
  capable: "is capable but unsure: ask for their plan first, then add only the risks they may miss.",
  ready: "is ready to run: hand over the method, and agree checkpoints only.",
};

const KICKOFF_PATH: Record<PathId, string> = {
  specialist: "wants to deepen senior-IC leadership: ask them to leave something reusable behind.",
  lead: "wants to expand informal leadership: this is a chance to lead without authority.",
  guide: "is exploring people management: let them practice delegating, coaching and closing.",
  crossroads: "is still choosing a path: afterwards, ask what energized them and what drained them.",
};

/** The kinds of work that move each path forward: encounters that fit the arc. */
export const PATH_NEEDS: Record<PathId, string[]> = {
  specialist: ["analyze", "fix", "quality", "learn", "ideas"],
  lead: ["plan", "consensus", "start", "vision", "crisis"],
  guide: ["coach", "consensus", "energy"],
  crossroads: ["coach", "plan", "consensus"],
};

/** How to hand this work to the top pick, from what you've recorded about them. */
export function kickoffFor(first: string, readiness: ReadinessLevel | null, path: PathId | null): string[] {
  return [...(readiness ? [`${first} ${KICKOFF_READINESS[readiness]}`] : []), ...(path ? [`${first} ${KICKOFF_PATH[path]}`] : [])];
}

/* ---------- Feedback ---------- */

export const FEEDBACK_TOPICS = [
  { id: "commitment", label: "A missed commitment", ask: "What got in the way, and what would make the next one land?" },
  { id: "quality", label: "Quality isn't where it needs to be", ask: "What does great look like here, in your words?" },
  { id: "collaboration", label: "How they work with others", ask: "How do you think that came across to the others involved?" },
  { id: "growth", label: "A stretch or growth area", ask: "Which part of this would you most like to get better at?" },
  { id: "praise", label: "Something that went really well", ask: "What made that work, so we can do it again?" },
] as const;

export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number]["id"];

export const FEEDBACK_TIPS: Record<string, string> = {
  Achiever: "Be concrete about what 'done' looks like and give a clear next target.",
  Activator: "Get to the point and end with an action they can start today.",
  Adaptability: "Focus on the present situation, not a long history of examples.",
  Analytical: "Bring specific examples and data; expect questions and welcome them.",
  Arranger: "Talk about the setup and what to rearrange, not just the result.",
  Belief: "Connect the feedback to the values and purpose they care about.",
  Command: "Be direct and candid; they respect straight talk more than softening.",
  Communication: "Let them talk it through out loud; ask them to say it back in their words.",
  Competition: "Use a clear measure or benchmark so they can see the gap to close.",
  Connectedness: "Show how the issue ripples out to others and the bigger picture.",
  Consistency: "Show the expectation is fair and applies to everyone equally.",
  Context: "Explain the history: what happened before and why it matters now.",
  Deliberative: "Give notice of the topic and room to think; avoid surprises.",
  Developer: "Frame it as growth; they'll engage if they see progress is possible.",
  Discipline: "Be specific and structured; agree a clear plan with dates.",
  Empathy: "Acknowledge the feelings in the room before getting to the issue.",
  Focus: "Tie the feedback to their priority goal so it doesn't feel like a detour.",
  Futuristic: "Point to where this leads; describe the better future it unlocks.",
  Harmony: "Keep it calm and private; look for the common ground first.",
  Ideation: "Invite them to come up with fresh ways to solve it.",
  Includer: "Reassure them they belong while you address the issue.",
  Individualization: "Make it about them specifically, not a generic standard.",
  Input: "Share resources or examples they can dig into afterwards.",
  Intellection: "Send the topic ahead and give them time to reflect before responding.",
  Learner: "Frame it as something new to learn, with a path to get there.",
  Maximizer: "Start from what's already strong and show how to make it excellent.",
  Positivity: "Keep the tone hopeful and pair the issue with what's working.",
  Relator: "Lean on the trust you've built; be genuine and one-on-one.",
  Responsibility: "Be clear but kind; they may already be hard on themselves.",
  Restorative: "Present it as a problem to solve together; they'll want to fix it.",
  "Self-Assurance": "Ask for their read first, then share yours; avoid micromanaging.",
  Significance: "Connect the change to the impact and credibility they want to have.",
  Strategic: "Ask them to map options to fix it rather than prescribing one.",
  Woo: "Keep it warm and personal; note the relationships involved.",
};

export const DOMAIN_OPENING: Record<Domain, string> = {
  Executing: "Lead with the outcome and what needs to happen next.",
  Influencing: "Be direct, and let them shape how to respond.",
  "Relationship Building": "Start with the relationship and the people involved.",
  "Strategic Thinking": "Start with the reasoning and invite their analysis.",
};

export const FEEDBACK_STEPS = fromSkin(() => fillAll([
  "Describe the situation and what you saw — facts, not labels.",
  "Say the impact it had on the work, the {party} or customers.",
  "Ask how they see it, and listen before responding.",
  "Agree one next step, using one of their strengths to get there.",
]));

/* ---------- Friction between two people ---------- */

export interface Tension {
  a: string;
  b: string;
  where: string;
  bridge: string;
}

export const TENSIONS: Tension[] = [
  { a: "Activator", b: "Deliberative", where: "Speed versus caution: one wants to start, the other wants to check first.", bridge: "Agree a decision deadline plus a short, time-boxed risk check." },
  { a: "Adaptability", b: "Discipline", where: "Going with the flow versus sticking to the plan.", bridge: "Fix the few things that must not change; leave the rest flexible." },
  { a: "Adaptability", b: "Focus", where: "Responding to what's in front of them versus staying on the goal.", bridge: "Name the goal, then agree what counts as a good reason to change course." },
  { a: "Consistency", b: "Individualization", where: "Same rules for all versus tailoring to each person.", bridge: "Agree which things are standard and which can be tailored." },
  { a: "Command", b: "Harmony", where: "Saying it straight versus keeping the peace.", bridge: "Agree how disagreement gets raised: directly, privately and early." },
  { a: "Competition", b: "Includer", where: "Winning versus making sure everyone's in.", bridge: "Make the goal a shared win the whole group can claim." },
  { a: "Futuristic", b: "Context", where: "Looking forward versus learning from the past.", bridge: "Start with what history teaches, then decide where to go next." },
  { a: "Ideation", b: "Discipline", where: "New ideas versus predictable routine.", bridge: "Set a regular, bounded time for ideas so routine work stays steady." },
  { a: "Analytical", b: "Empathy", where: "Facts first versus feelings first.", bridge: "Look at both: what the data says and how people are affected." },
  { a: "Self-Assurance", b: "Deliberative", where: "Trusting the gut versus wanting evidence.", bridge: "Name which decisions need evidence and which can be a judgment call." },
  { a: "Maximizer", b: "Restorative", where: "Making strengths excellent versus fixing what's broken.", bridge: "Split the backlog: one owns the fixes, the other owns the upgrades." },
  { a: "Achiever", b: "Intellection", where: "Doing more versus thinking deeper.", bridge: "Build thinking time into the plan up front, then commit to delivery dates." },
  { a: "Woo", b: "Relator", where: "Meeting many people versus going deep with a few.", bridge: "Divide the stakeholder map: wide outreach and deep key relationships." },
  { a: "Significance", b: "Includer", where: "Wanting visible credit versus sharing the spotlight.", bridge: "Agree up front how credit and visibility will be shared." },
  { a: "Focus", b: "Input", where: "Narrowing down versus gathering everything.", bridge: "Set a research window with a clear question, then narrow." },
  { a: "Communication", b: "Intellection", where: "Talking it out versus thinking quietly first.", bridge: "Share topics ahead; give quiet time, then discuss." },
  { a: "Command", b: "Command", where: "Both want to take charge.", bridge: "Split clear areas of ownership so each has their own call to make." },
  { a: "Competition", b: "Competition", where: "Both want to win, sometimes against each other.", bridge: "Point the competition outward, at a shared external benchmark." },
  { a: "Activator", b: "Analytical", where: "Act now versus prove it first.", bridge: "Agree the one fact that must be checked before moving, then move." },
  { a: "Command", b: "Empathy", where: "Making the call versus reading how people feel.", bridge: "Ask one question about impact before deciding, then decide." },
  { a: "Ideation", b: "Deliberative", where: "New ideas versus careful risk checks.", bridge: "Brainstorm first, then run a short risk check on the top idea." },
  { a: "Positivity", b: "Deliberative", where: "Upbeat momentum versus naming the risks.", bridge: "Treat the risk check as part of keeping good news real." },
  { a: "Strategic", b: "Discipline", where: "Switching to the best path versus keeping the plan.", bridge: "Agree set checkpoints where the plan is allowed to change." },
  { a: "Woo", b: "Intellection", where: "Time with people versus time alone to think.", bridge: "Mix group sessions with quiet time to think things through." },
  { a: "Self-Assurance", b: "Harmony", where: "Deciding alone versus seeking agreement.", bridge: "Say up front which calls are one person's and which need the group." },
  { a: "Focus", b: "Ideation", where: "Staying on the goal versus exploring new ideas.", bridge: "Park new ideas in a shared list, and review it at set times." },
  { a: "Responsibility", b: "Adaptability", where: "Keeping every commitment versus taking each day as it comes.", bridge: "Agree which commitments are fixed and which can flex." },
  { a: "Competition", b: "Harmony", where: "Pushing to win versus keeping the peace.", bridge: "Compete against a goal or a benchmark, not against each other." },
  { a: "Achiever", b: "Empathy", where: "Getting through the list versus making time for how people feel.", bridge: "Build a short people check into each work review." },
  { a: "Analytical", b: "Belief", where: "What the data says versus what feels right.", bridge: "Name the values at stake, then look at the evidence together." },
];

export interface FrictionRead {
  tensions: (Tension & { aTheme: string; bTheme: string; flip: boolean })[];
  axis: { label: string; friction: string } | null;
  shared: string[];
}

export function frictionBetween(a: Person, b: Person): FrictionRead {
  const top = (p: Person) => new Set(p.themes.filter((t) => t.rank <= 10).map((t) => t.theme));
  const ta = top(a);
  const tb = top(b);
  const tensions: FrictionRead["tensions"] = [];
  for (const t of TENSIONS) {
    if (ta.has(t.a) && tb.has(t.b)) tensions.push({ ...t, aTheme: t.a, bTheme: t.b, flip: false });
    else if (t.a !== t.b && ta.has(t.b) && tb.has(t.a)) tensions.push({ ...t, aTheme: t.b, bTheme: t.a, flip: true });
  }
  let axis: FrictionRead["axis"] = null;
  for (const ax of AXES) {
    const [x, y] = ax.ends;
    if ((a.dominantDomains.includes(x) && b.dominantDomains.includes(y)) || (a.dominantDomains.includes(y) && b.dominantDomains.includes(x))) {
      axis = { label: ax.label, friction: ax.friction };
      break;
    }
  }
  const shared = [...ta].filter((t) => tb.has(t));
  return { tensions, axis, shared };
}

export const FRICTION_STEPS = [
  "Talk to each person on their own first. Ask what's hard, and what they need from the other.",
  "Name the friction as two strengths pulling different ways, not bad intent.",
  "Bring them together and agree how decisions get made between them.",
  "Write down one or two working agreements, and check in on them two weeks from now.",
];

/** When a manager should step into friction, and when to let it run. */
export const STEP_IN = [
  "Let them work it out first, with shared purpose, context and commitments as the frame.",
  "Step in when decision rights or risk require it, not just because it's uncomfortable.",
  "Hold both to the same standard: respect, integrity and accountability.",
];

/* ---------- Change planner ---------- */

export interface ChangeGroup {
  id: "champions" | "why" | "stability" | "people";
  label: string;
  themes: string[];
  need: string;
  say: string;
  when: string;
  role: string;
}

export const CHANGE_GROUPS: ChangeGroup[] = [
  {
    id: "champions",
    label: "Likely to welcome it",
    themes: ["Adaptability", "Activator", "Futuristic", "Ideation", "Strategic", "Learner", "Maximizer"],
    need: "A chance to shape it and move early.",
    say: "Here's where we're going and the problem it solves. Help us figure out how to get there.",
    when: "Before the wider announcement.",
    role: "Pilot it, collect quick wins, and answer peer questions.",
  },
  {
    id: "why",
    label: "Will need the reasons",
    themes: ["Analytical", "Deliberative", "Context", "Belief", "Intellection", "Input"],
    need: "The reasoning, the evidence and the risks you considered.",
    say: "Here's why we're changing, what we looked at, and the risks we're managing.",
    when: "Early, in writing, with time to read before discussing.",
    role: "Stress-test the plan and spot gaps before rollout.",
  },
  {
    id: "stability",
    label: "Will need time and a plan",
    themes: ["Consistency", "Discipline", "Responsibility", "Focus", "Achiever", "Restorative"],
    need: "A clear timeline, what stays the same, and what's expected of them.",
    say: "Here's what changes, what doesn't, and exactly what happens when.",
    when: "With the announcement, plus a written timeline.",
    role: "Build the checklist and the routine for the new way of working.",
  },
  {
    id: "people",
    label: "Will ask who's affected",
    themes: ["Empathy", "Harmony", "Includer", "Relator", "Individualization", "Developer", "Connectedness"],
    need: "To know how people will be affected and supported.",
    say: "Here's how this affects each of us, and how we'll support people through it.",
    when: "In person or one-on-one, soon after it's announced.",
    role: "Gather how it's landing and flag who needs support.",
  },
];

export interface ChangeKind {
  id: string;
  label: string;
  words: string[];
  tips: Record<ChangeGroup["id"], string>;
}

export const CHANGE_KINDS: ChangeKind[] = fromSkin(() => fillAll([
  {
    id: "tool",
    label: "New tool or system",
    words: ["tool", "system", "platform", "software", "app ", "migrat", "switch to", "adopt", "copilot", "crm", "upgrade", "rollout of"],
    tips: {
      champions: "Give them early access so they become the go-to helpers.",
      why: "Show what the old way costs and what the new tool fixes.",
      stability: "Share the training plan, a place to practice, and the date the old tool goes away.",
      people: "Ask who's worried about learning it, and pair them with a champion.",
    },
  },
  {
    id: "team",
    label: "{Party} or reporting change",
    // wording-ok: keywords matched against free text, never shown
    words: ["reorg", "re-org", "restructur", "new manager", "reporting", "report to", "merge", "split", "new team", "realign", "headcount", "role change", "new role"],
    tips: {
      champions: "Involve them in shaping how the new {party} will work together.",
      why: "Explain the business reasons, and be clear about what isn't changing.",
      stability: "Spell out who they report to, what's expected of them, and when.",
      people: "Hold {duel:many,plain} quickly; people will want to know how it affects them personally.",
    },
  },
  {
    id: "process",
    label: "New process or way of working",
    words: ["process", "workflow", "procedure", "cadence", "standup", "approval", "template", "hybrid", "return to office", "rto", "way we work", "ways of working", "policy"],
    tips: {
      champions: "Ask them to try it first and suggest improvements.",
      why: "Share the problem the process solves and how you'll know it's working.",
      stability: "Give a clear before-and-after, a checklist, and a date it starts.",
      people: "Check how the new routine fits people's lives and workloads.",
    },
  },
  {
    id: "priority",
    label: "Priority or strategy shift",
    words: ["priorit", "strategy", "pivot", "focus area", "okr", "goals", "stop doing", "new direction", "fiscal", " fy", "deprioritiz", "refocus"],
    tips: {
      champions: "Let them help translate the new direction into first steps.",
      why: "Explain what changed in the bigger picture, and what you'll stop doing.",
      stability: "Say which current work continues, which pauses, and who decides.",
      people: "Recognize work that's being stopped, so effort doesn't feel wasted.",
    },
  },
  {
    id: "location",
    label: "Location or schedule change",
    words: ["office", "location", "relocat", "remote", "onsite", "on-site", "in person", "building", "move to", "commute", "hours", "shift"],
    tips: {
      champions: "Ask them to help set up the new space or rhythm.",
      why: "Share the reasons, and what you looked at before deciding.",
      stability: "Give exact dates, logistics and what to do on day one.",
      people: "Ask about personal constraints (caregiving, commute) and where you can flex.",
    },
  },
]));

/** The kind of change a description points to, if any. */
/** Optimism with realism: how to say a change straight. */
export const SAY_IT_STRAIGHT = [
  "Make progress feel possible without downplaying constraints or holding back bad news.",
  "Say what's changing, what isn't, what's still undecided and when they'll hear more.",
  "Connect it to the long-term why, and to what changes this quarter.",
  "If it's an experiment, say so: time-box it, and name what would change the decision.",
];

export function changeKind(text: string): ChangeKind | undefined {
  const t = ` ${text.toLowerCase()} `;
  const scored = CHANGE_KINDS.map((k) => ({ k, hits: k.words.filter((w) => t.includes(w)).length })).filter((x) => x.hits > 0);
  scored.sort((a, b) => b.hits - a.hits);
  return scored[0]?.k;
}

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec";

/** When the change lands, if the description says ("in March", "next quarter", "by 6/30", "Q3"). */
export function changeTiming(text: string): string | undefined {
  const m = new RegExp(
    `\\b((?:in|by|on|from|starting|before|after)\\s+)?((?:next|this)\\s+(?:week|month|quarter|year|sprint)|(?:${MONTHS})\\.?(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?(?:,?\\s+\\d{4})?|q[1-4](?:\\s+(?:fy)?\\d{2,4})?|fy\\s?\\d{2,4}|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|tomorrow|today|monday|tuesday|wednesday|thursday|friday)\\b`,
    "i",
  ).exec(text);
  return m ? m[0].trim() : undefined;
}

export function changeGroups(people: Person[]): { group: ChangeGroup; people: Person[] }[] {
  const out = CHANGE_GROUPS.map((group) => ({ group, people: [] as Person[] }));
  for (const p of people) {
    const scores = CHANGE_GROUPS.map((g) => g.themes.reduce((s, t) => s + weight(rankOf(p, t)), 0));
    const best = scores.indexOf(Math.max(...scores));
    // Nobody with zero signal gets forced into a group; they default to "why".
    out[Math.max(...scores) > 0 ? best : 1]!.people.push(p);
  }
  return out;
}

/**
 * Change groups that don't guess: someone whose shared themes give no signal
 * (and whose full ranking isn't on file) goes to "ask first" instead.
 */
export function placeForChange(people: Person[]): { groups: { group: ChangeGroup; people: Person[] }[]; askFirst: Person[] } {
  const groups = CHANGE_GROUPS.map((group) => ({ group, people: [] as Person[] }));
  const askFirst: Person[] = [];
  for (const p of people) {
    const scores = CHANGE_GROUPS.map((g) => g.themes.reduce((s, t) => s + weight(rankOf(p, t)), 0));
    const max = Math.max(...scores);
    if (max === 0 && p.themes.length < 34) askFirst.push(p);
    else groups[max > 0 ? scores.indexOf(max) : 1]!.people.push(p);
  }
  return { groups, askFirst };
}

/**
 * People (full rankings only) for whom this work leans on their lowest themes:
 * every theme it calls for sits at rank 25 or lower.
 */
export function drainingFor(people: Person[], needIds: string[]): { person: Person; low: { theme: string; rank: number }[] }[] {
  const themes = [...new Set(WORK_NEEDS.filter((n) => needIds.includes(n.id)).flatMap((n) => n.themes))];
  if (themes.length === 0) return [];
  return people
    .filter((p) => p.themes.length >= 34)
    .map((p) => ({ person: p, ranks: themes.map((t) => ({ theme: t, rank: rankOf(p, t) ?? 0 })) }))
    .filter((x) => x.ranks.every((r) => r.rank >= 25))
    .map((x) => ({ person: x.person, low: x.ranks.sort((a, b) => b.rank - a.rank).slice(0, 2) }))
    .slice(0, 3);
}

/* ---------- New crawler fit ---------- */

const BUDDY_THEMES = ["Developer", "Includer", "Relator", "Empathy", "Individualization", "Positivity"];

export interface NewcomerFit {
  adds: { domain: Domain; theirs: number; teamAvg: number }[];
  unique: { theme: string; rank: number }[];
  common: { theme: string; count: number }[];
  buddies: { person: Person; why: string[] }[];
}

export function newcomerFit(newcomer: Person, team: Person[]): NewcomerFit {
  const others = team.filter((p) => p.name !== newcomer.name);
  const theirs = domainCounts(newcomer.themes, 10);
  const avg = Object.fromEntries(
    DOMAINS.map((d) => [d, others.length ? others.reduce((s, p) => s + domainCounts(p.themes, 10)[d], 0) / others.length : 0]),
  ) as Record<Domain, number>;
  const adds = DOMAINS.map((d) => ({ domain: d, theirs: theirs[d], teamAvg: Math.round(avg[d] * 10) / 10 }))
    .filter((x) => x.theirs - x.teamAvg >= 1)
    .sort((a, b) => b.theirs - b.teamAvg - (a.theirs - a.teamAvg));
  const teamTop = new Map<string, number>();
  for (const p of others) for (const t of p.themes) if (t.rank <= 10) teamTop.set(t.theme, (teamTop.get(t.theme) ?? 0) + 1);
  const top10 = newcomer.themes.filter((t) => t.rank <= 10);
  const unique = top10.filter((t) => !teamTop.has(t.theme)).map((t) => ({ theme: t.theme, rank: t.rank }));
  const common = top10
    .filter((t) => (teamTop.get(t.theme) ?? 0) >= 2)
    .map((t) => ({ theme: t.theme, count: teamTop.get(t.theme)! }));
  const buddies = others
    .map((p) => {
      const why: string[] = [];
      let score = 0;
      for (const t of BUDDY_THEMES) {
        const r = rankOf(p, t);
        if (r && r <= 10) {
          score += weight(r);
          why.push(`${t} (#${r})`);
        }
      }
      const shared = top10.filter((t) => p.themes.some((x) => x.theme === t.theme && x.rank <= 10)).map((t) => t.theme);
      if (shared.length) {
        score += 1;
        why.push(`shares ${shared.slice(0, 2).join(", ")}`);
      }
      return { person: p, why, score };
    })
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(({ person, why }) => ({ person, why }));
  return { adds, unique, common, buddies };
}

const ONBOARD_ALIGN: Record<Domain, string> = fromSkin(() => fillAll({
  Executing: "Agree a concrete first deliverable for week two.",
  Influencing: "Introduce them to key stakeholders in week one.",
  "Relationship Building": "Set up short coffee chats with each {crawler} in their first two weeks.",
  "Strategic Thinking": "Share background reading, and the why before the what.",
}));

/** A first 90 days in three teaming phases, tailored to what's known about them. */
export function onboardingPlan(p: Person, party: string, buddy?: string): { phase: TeamingPhase; when: string; steps: string[] }[] {
  const first = firstName(p.name);
  const d = p.themes.length >= 5 ? (p.dominantDomains[0] ?? p.themes[0]?.domain) : undefined;
  return [
    {
      phase: "align",
      when: "Weeks 1–2",
      steps: [
        `Share the ${party}'s purpose, priorities and how ${first}'s role connects to customers.`,
        d ? ONBOARD_ALIGN[d] : `Ask ${first} how they like to start: a first task, people to meet, or reading.`,
        "Agree how, and how often, you'll give feedback.",
      ],
    },
    {
      phase: "act",
      when: "Weeks 3–8",
      steps: [
        buddy ? `Give them a small, real piece of work alongside ${buddy}.` : "Give them a small, real piece of work alongside their onboarding buddy.",
        "Ask for one fresh-eyes observation a week, and thank them for it.",
      ],
    },
    {
      phase: "adapt",
      when: "Days 30, 60 and 90",
      steps: ["Debrief: what's clear, what's confusing and what would they change?", "Adjust their onboarding based on what you hear."],
    },
  ];
}

/* ---------- Recognition ---------- */

export interface RecognitionStyle {
  label: string;
  how: string;
}

const RECOGNITION_STYLES: { themes: string[]; style: RecognitionStyle }[] = fromSkin(() => fillAll([
  { themes: ["Significance", "Woo", "Competition", "Communication", "Command"], style: { label: "Out loud, in front of others", how: "Name the impact publicly, in {battle:plain,a} or to their stakeholders." } },
  { themes: ["Achiever", "Focus", "Discipline", "Responsibility", "Arranger"], style: { label: "Specific and about the work", how: "Point to exactly what they delivered and what it made possible." } },
  { themes: ["Empathy", "Harmony", "Relator", "Intellection", "Deliberative", "Consistency"], style: { label: "Private and personal", how: "Say it one-on-one or in a short written note, specific and sincere." } },
  { themes: ["Belief", "Connectedness", "Includer", "Developer"], style: { label: "Tied to purpose and people", how: "Connect what they did to the mission and the people it helped." } },
  { themes: ["Learner", "Maximizer", "Strategic", "Futuristic", "Ideation", "Input", "Analytical"], style: { label: "Through growth and trust", how: "Give them a bigger problem, a learning opportunity or more say in direction." } },
]));

export function recognitionStyle(p: Person): RecognitionStyle {
  let best = RECOGNITION_STYLES[1]!.style;
  let bestScore = 0;
  for (const s of RECOGNITION_STYLES) {
    const score = s.themes.reduce((acc, t) => acc + weight(rankOf(p, t)), 0);
    if (score > bestScore) {
      best = s.style;
      bestScore = score;
    }
  }
  return best;
}

/* ---------- Alliance growth ---------- */

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? NaN : Math.round((b - a) / 86_400_000);
}

export function daysSince(date: string, today: string): number {
  return daysBetween(date, today);
}

/** The company's first circle of impact with this focus, if it has one. */
const circleFor = (focus: Circle["focus"]) => circlesOfImpact().find((c) => c.focus === focus);

/** What a Party names for one circle of impact in the circles round, by what the circle asks about: with the circle's short name, or in plain words. */
const ROUND_ASK: Record<Circle["focus"], { named: (name: string) => string; plain: string }> = {
  own: { named: (g) => `one ${g} result (individual impact)`, plain: "one result of their own" },
  others: { named: (g) => `one ${g} (how they helped someone else succeed)`, plain: "one way they helped someone else succeed" },
  reuse: { named: (g) => `one ${g} (work they built on)`, plain: "one piece of someone else's work they built on" },
};
/** True when the Skin shows the circle by a short name of its own ("Assist"), not by what it means at work. */
const shortName = (c: Circle) => c.name !== c.label;
const roundAsk = (c: Circle) => (shortName(c) ? ROUND_ASK[c.focus].named(c.name) : ROUND_ASK[c.focus].plain);

const CIRCLES_ROUND = "circles";

/** The circles round, from the company's circles of impact; none when it has none. */
function circlesRound(): Exercise | null {
  const circles = circlesOfImpact();
  if (!circles.length) return null;
  const perf = performanceConversation();
  const [first, ...rest] = circles;
  const asks = rest.map(roundAsk);
  return {
    ...EXERCISES.find((e) => e.id === CIRCLES_ROUND)!,
    title: circles.every(shortName) ? `${circles.map((c) => c.name).join(", ")} round` : fill("{CirclesOfImpact} round"),
    why: `Makes all ${countWord(circles.length)} circles of impact visible, not only individual output.`,
    steps: [
      fill`Each {crawler} names ${roundAsk(first!)}.`,
      ...(asks.length ? [`Then ${asks.length < 2 ? asks[0] : `${asks.slice(0, -1).join(", ")} and ${asks[asks.length - 1]}`}.`] : []),
      perf ? `Thank the people named, and note the examples for ${perf.name}s.` : "Thank the people named.",
    ],
  };
}

/** Every Battle (meeting) exercise, the circles round only when the company has circles of impact. */
export function exercises(): Exercise[] {
  const round = circlesRound();
  return EXERCISES.flatMap((e) => (e.id === CIRCLES_ROUND ? (round ? [round] : []) : [e]));
}

export function allianceNextMove(h: Pairing, today: string): { stage: string; move: string } | null {
  if (h.status !== "active") return null;
  const age = h.date ? daysBetween(h.date, today) : NaN;
  if (Number.isNaN(age) || age < 14)
    return { stage: "New", move: "Agree how you'll work together: who leads what, and how you'll share updates." };
  if (age < 60) return { stage: "Settling in", move: "Check in: what's working between you, and one thing to adjust?" };
  const reuse = circleFor("reuse");
  const others = circleFor("others");
  const perf = performanceConversation();
  if (age < 120)
    return {
      stage: "Established",
      move: `Take on something bigger together, or have each teach the other a skill.${reuse ? ` Note ${shortName(reuse) ? `each ${reuse.name} (building on the other's work)` : "each time one builds on the other's work"}${perf ? ` for ${perf.name}` : ""}.` : ""}`,
    };
  return {
    stage: "Long-running",
    move: `Celebrate what it achieved, credit ${others && shortName(others) ? `the ${others.name}s both ways (how each helped the other succeed)` : "how each helped the other succeed"}, and consider rotating partners.`,
  };
}

/* ---------- Party meeting kit ---------- */

export interface Exercise {
  id: string;
  title: string;
  minutes: number;
  stages: TeamStage[];
  /** Align, Act or Adapt. */
  phase: TeamingPhase;
  /** Recommended when the party is light in this domain. */
  gap?: Domain;
  why: string;
  steps: string[];
}

/** The exercises as written; read them through exercises(), which fills in the circles round. */
const EXERCISES: Exercise[] = fromSkin(() => fillAll([
  {
    id: "spotting",
    phase: "act",
    title: "Strengths spotting round",
    minutes: 20,
    stages: ["forming", "norming"],
    why: "Builds a shared language and helps people see each other's value.",
    steps: [
      "Each person shares their top 3 themes and one recent moment they used one.",
      "The group names a strength they've seen in that person that's not on their list.",
      "Close with: 'Come to me when you need…' from each person.",
    ],
  },
  {
    id: "how-to-work",
    phase: "align",
    title: "\"How to work with me\" cards",
    minutes: 30,
    stages: ["forming", "storming"],
    why: "Makes working styles explicit before they turn into friction.",
    steps: [
      "Each person writes: how I like to get information, how I make decisions, what drains me.",
      "Pairs swap cards and ask one clarifying question.",
      "Save the cards somewhere the {party} can find them.",
    ],
  },
  {
    id: "disagree",
    phase: "align",
    title: "How we disagree",
    minutes: 25,
    stages: ["storming"],
    why: "Turns conflict into a process instead of a personal clash.",
    steps: [
      "Ask: what does healthy disagreement look like here? Capture examples.",
      "Pair up opposite styles (fast/careful, direct/diplomatic) to draft two {party} norms.",
      "Agree the norms and who will call it out when they slip.",
    ],
  },
  {
    id: "premortem",
    phase: "adapt",
    title: "Pre-mortem",
    minutes: 20,
    stages: ["norming", "performing"],
    gap: "Strategic Thinking",
    why: "Brings analysis and foresight into {party:a} light on Strategic Thinking.",
    steps: [
      "Imagine it's six months from now and the project failed. Write why, silently.",
      "Share and cluster the causes.",
      "Pick the top three risks and name an owner for each.",
    ],
  },
  {
    id: "owners",
    phase: "align",
    title: "Owners and next steps",
    minutes: 15,
    stages: ["forming", "norming"],
    gap: "Executing",
    why: "Adds follow-through to {party:a} light on Executing.",
    steps: [
      "List every open action from the last two weeks.",
      "Give each one a single owner and a date.",
      "Review the list at the start of the next {battle:plain}.",
    ],
  },
  {
    id: "voices",
    phase: "act",
    title: "Every voice round",
    minutes: 15,
    stages: ["forming", "storming", "norming"],
    gap: "Relationship Building",
    why: "Builds inclusion and trust in {party:a} light on Relationship Building.",
    steps: [
      "Before a decision, go round the room; everyone gives a view in one minute.",
      "No debate until everyone has spoken.",
      "The quietest voices go first next time.",
    ],
  },
  {
    id: "pitch",
    phase: "act",
    title: "Pitch it in two minutes",
    minutes: 20,
    stages: ["norming", "performing"],
    gap: "Influencing",
    why: "Builds the {party}'s voice and reach when it's light on Influencing.",
    steps: [
      "Each person picks a piece of {party} work worth showing off.",
      "They pitch it in two minutes to an imagined senior stakeholder.",
      "The group picks one to take to a real audience this month.",
    ],
  },
  {
    id: "retro",
    phase: "adapt",
    title: "Strengths retro",
    minutes: 30,
    stages: ["norming", "performing"],
    why: "Keeps a high-performing {party} learning instead of coasting.",
    steps: [
      "What went well, and which strengths made it happen?",
      "What was hard, and which strength was missing or overused?",
      "Agree one experiment for the next cycle and who leads it.",
    ],
  },
  {
    id: "stretch",
    phase: "act",
    title: "Celebrate and stretch",
    minutes: 20,
    stages: ["performing"],
    why: "Recognizes the {party} and keeps it growing.",
    steps: [
      "Each person recognizes one {crawler} for a specific contribution.",
      "Each person names one stretch they want next quarter.",
      "Pair people whose stretches match someone else's strengths.",
    ],
  },
  {
    id: "purpose",
    phase: "align",
    title: "Purpose and priorities check",
    minutes: 15,
    stages: ["forming", "storming"],
    why: "Shows whether everyone is aiming at the same thing before the work starts.",
    steps: [
      "Each {crawler} writes the {party}'s purpose and top three priorities, silently.",
      "Compare answers and spot where they differ.",
      "Agree one version everyone can repeat, and who owns each priority.",
    ],
  },
  // The circles round: its words come from the company's circles of impact (see exercises()).
  { id: "circles", phase: "adapt", title: "", minutes: 20, stages: ["norming", "performing"], why: "", steps: [] },
  {
    id: "boundary",
    phase: "act",
    title: "Cross-boundary map",
    minutes: 20,
    stages: ["norming", "performing"],
    why: "Connects the {party} with the groups it depends on, and the groups that depend on it.",
    steps: [
      "List the groups the {party} depends on, and the groups that depend on it.",
      "Mark each relationship strong, okay or strained.",
      "Pick one to strengthen this month, and name an owner.",
    ],
  },
]));

export function recommendExercises(people: Person[], stage: TeamStage | ""): Exercise[] {
  const share = Object.fromEntries(DOMAINS.map((d) => [d, people.reduce((s, p) => s + domainCounts(p.themes, 5)[d], 0)])) as Record<Domain, number>;
  const lightest = DOMAINS.reduce((m, d) => (share[d] < share[m] ? d : m), DOMAINS[0]!);
  const score = (e: Exercise) => (stage && e.stages.includes(stage) ? 2 : 0) + (e.gap === lightest ? 2 : 0) + (stage ? 0 : e.stages.includes("forming") ? 1 : 0);
  // Best first, with a nudge toward a mix of Align, Act and Adapt.
  const all = exercises();
  const picks: Exercise[] = [];
  while (picks.length < 3) {
    const left = all.filter((e) => !picks.includes(e));
    const fresh = (e: Exercise) => (picks.some((x) => x.phase === e.phase) ? 0 : 1);
    const better = (e: Exercise, m: Exercise) => score(e) + fresh(e) - (score(m) + fresh(m)) || fresh(e) - fresh(m);
    picks.push(left.reduce((m, e) => (better(e, m) > 0 ? e : m), left[0]!));
  }
  return picks;
}

/* ---------- First 1:1 questions for a new crawler ---------- */

export function firstOneOnOneQuestions(p: Person): string[] {
  const first = firstName(p.name);
  const lead = p.themes.find((t) => t.rank === 1)?.theme;
  const domain = lead ? THEME_DOMAIN[lead] : undefined;
  return [
    `What does a great week at work look like for you, ${first}?`,
    lead ? `Where has your ${lead} helped you most in past roles?` : "Which strength have you leaned on most in past roles?",
    "How do you like to get feedback, and how often?",
    domain === "Relationship Building" ? fill("Who in the {party} would you most like to get to know first?") : "What do you need from me in your first month?",
    "What drains your energy at work, so we can keep it to a minimum?",
  ];
}
