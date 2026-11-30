import { DOMAIN_NEEDS, PRESSURE_SIGNS, STYLE_HOW, THEME_COACHING, type Style } from "@/lib/coaching";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { weight } from "@/lib/playbook";
import { DOMAINS, firstName, type Domain, type Pairing, type Person } from "@/lib/roster";
import { MANAGER_PRACTICES, PRACTICES, naturalPractices, practiceFits } from "@/lib/practices";
import { circleName, pathById, pathName, type PathId } from "@/lib/paths";
import { isNatural } from "@/lib/ranks";

// Leadership layer for managers at Microsoft: Model · Coach · Care, the
// leadership principles (create clarity, generate energy, deliver success),
// the three circles of impact used in Connect conversations, and "keep doing /
// rethink" feedback. The practices behind each prompt draw on established
// leadership, coaching, motivation, decision and wellbeing research. Prompts
// describe how people tend to work, never their performance.

const rankOf = (p: Person, theme: string) => p.themes.find((t) => t.theme === theme)?.rank;
const lead = (p: Person): Domain => p.dominantDomains[0] ?? p.themes[0]?.domain ?? "Strategic Thinking";

export const CARES_LINE =
  "Point them to Microsoft CARES for free, confidential counseling and support, for them and their family. Listen and help; don't diagnose.";
export const URGENT_LINE = "If someone may be in danger, contact local emergency services right away.";

/* ---------- Model · Coach · Care ---------- */

export type Pillar = "model" | "coach" | "care";

/** Model · Coach · Care, each with its three formal practices. */
export const PILLARS: { id: Pillar; label: string; ask: string }[] = (["model", "coach", "care"] as Pillar[]).map((id) => ({
  id,
  label: id.charAt(0).toUpperCase() + id.slice(1),
  ask: MANAGER_PRACTICES[id].map((x) => x.label).join(" · "),
}));

/** What each crawler most needs to see you do, by the domain they lead with. */
const MODEL_FOR: Record<Domain, string[]> = {
  Executing: [
    "Show a sustainable pace: protect focus time, end your day visibly, and say no to low-value work out loud.",
    "Make clear commitments: say what you'll do and by when, then close the loop.",
  ],
  Influencing: [
    "Listen before deciding, and give credit for ideas publicly.",
    "Change your mind openly when the evidence changes; it makes it safe for them to do the same.",
  ],
  "Relationship Building": [
    "Show candor with care: raise the hard thing early, kindly and in private.",
    "Keep healthy boundaries so caring for others doesn't become overload.",
  ],
  "Strategic Thinking": [
    "Share your reasoning, not just the decision.",
    "Decide with incomplete information when the time to decide arrives.",
  ],
};

export const MODEL_ALWAYS = "Share a recent mistake and what you learned from it. When the leader admits being wrong, people speak up sooner.";

/** Readiness for a specific goal (a person can be at different levels on different goals). */
export type Readiness = "new" | "struggling" | "capable" | "ready";

export const READINESS: { id: Readiness; label: string; detail: string; style: Style; build: string }[] = [
  {
    id: "new",
    label: "New to this, and keen",
    detail: "Little experience with this goal, but enthusiastic.",
    style: "Directing",
    build: "Line up a small early win, and let them watch someone who does this well.",
  },
  {
    id: "struggling",
    label: "Learning, and finding it hard",
    detail: "Some skill, but confidence or motivation has dipped.",
    style: "Coaching",
    build: "Break it into smaller steps, and give specific encouragement about what's improving.",
  },
  {
    id: "capable",
    label: "Capable, but unsure",
    detail: "Has the skill; needs confidence or backing to own it.",
    style: "Supporting",
    build: "Ask for their plan before offering yours, lower the stakes, and debrief together afterwards.",
  },
  {
    id: "ready",
    label: "Capable and confident",
    detail: "Skilled and committed; ready to run with it.",
    style: "Delegating",
    build: "Hand over the decisions, raise the stretch, and make their impact visible.",
  },
];

/** Growth-mindset coaching: what tends to trigger a fixed mindset, and how to reframe it. */
export const GROWTH_BY_DOMAIN: Record<Domain, { trigger: string; reframe: string }> = {
  Executing: {
    trigger: "Measuring their worth by output, so a miss feels like failure.",
    reframe: "Debrief misses as data: \"What did this teach us about planning the next one?\"",
  },
  Influencing: {
    trigger: "Losing a debate or a deal in front of others.",
    reframe: "Praise the learning in a visible setback, and ask what they'd try differently next time.",
  },
  "Relationship Building": {
    trigger: "Conflict or critical feedback that feels like a hit to the relationship.",
    reframe: "Frame tough feedback as an investment in them, and say why you're giving it.",
  },
  "Strategic Thinking": {
    trigger: "Being wrong about an idea they've thought through.",
    reframe: "Treat a disproven idea as progress: \"Good, we learned something. What's the next hypothesis?\"",
  },
};

export const GROWTH_LANGUAGE: { from: string; to: string }[] = [
  { from: "I'm not good at this.", to: "I'm not good at this yet." },
  { from: "That didn't work.", to: "What did that teach us?" },
  { from: "You're so talented.", to: "Your approach and effort made this work." },
  { from: "Who's to blame?", to: "What will we change next time?" },
];

/** Reflection questions after a piece of work: experience, observe, learn, try. */
export const DEBRIEF = [
  "What happened, step by step?",
  "What did you notice about how you used your strengths?",
  "What's the lesson you'd pass on?",
  "What will you try next time, and when?",
];

/** Recovery that tends to restore people, by the domain they lead with. */
const RECOVER_FOR: Record<Domain, string> = {
  Executing: "Permission to stop: mark things done, celebrate finishing, and cap the list.",
  Influencing: "Time with people and visible wins; quiet stretches drain them.",
  "Relationship Building": "Real connection, with limits on how much of others' stress they carry.",
  "Strategic Thinking": "Uninterrupted thinking time, and fewer context switches.",
};

export interface PersonMcc {
  model: { label?: string; text: string }[];
  coach: { label?: string; text: string }[];
  care: { label?: string; text: string }[];
  style: Style;
}

export function mccForPerson(p: Person, readiness: Readiness | "", recognizeHow: string, path: PathId | null = null): PersonMcc {
  const d = lead(p);
  const top = p.themes.filter((t) => isNatural(t.rank));
  const r = READINESS.find((x) => x.id === readiness);
  const growth = GROWTH_BY_DOMAIN[d];
  const coach: PersonMcc["coach"] = r
    ? [
        { label: `${r.style} style`, text: STYLE_HOW[r.style] },
        { label: "Build confidence", text: r.build },
      ]
    : [{ label: "Set readiness", text: "Pick how ready they are for their current goal to get a coaching style." }];
  coach.push({ label: "Growth mindset", text: growth.reframe });
  if (top[0] && THEME_GUIDE[top[0].theme]) coach.push({ label: `Aim ${top[0].theme}`, text: THEME_GUIDE[top[0].theme]!.ask });
  const practice = naturalPractices(p, 1)[0];
  if (practice) coach.push({ label: practice.practice.label, text: practice.practice.ask });

  const need = DOMAIN_NEEDS[d][0]!;
  const care: PersonMcc["care"] = [
    { label: need.need, text: need.move },
    { label: "Recognize", text: recognizeHow },
    { label: "Recharge", text: RECOVER_FOR[d] },
    { label: "Watch for", text: PRESSURE_SIGNS[d] },
  ];
  const lp = pathById(path);
  care.push({
    label: "What they want next",
    text: lp
      ? `${pathName(lp)}. Back it with one move from their path this month.`
      : "Not discussed yet. Ask whether they want deeper expertise, to lead a group, or to manage people.",
  });
  return {
    model: [...MODEL_FOR[d].map((text) => ({ text })), { text: MODEL_ALWAYS }],
    coach,
    care,
    style: r?.style ?? "Coaching",
  };
}

/* ---------- Leadership principles: clarity, energy, success ---------- */

export type PrincipleId = "clarity" | "energy" | "success";

/** Every theme behind a principle's three practices. */
function principleThemes(id: PrincipleId): string[] {
  return [...new Set(PRACTICES.filter((p) => p.principle === id).flatMap((p) => p.themes))];
}

export const PRINCIPLES: { id: PrincipleId; label: string; themes: string[]; light: string; personAsk: string }[] = [
  {
    id: "clarity",
    label: "Create clarity",
    themes: principleThemes("clarity"),
    light: "Before work starts, write down the goal, why it matters and what done looks like. Ask each person to say it back in their own words.",
    personAsk: "Ask them to turn a messy problem into a one-page plan the party can follow.",
  },
  {
    id: "energy",
    label: "Generate energy",
    themes: principleThemes("energy"),
    light: "Open each battle (meeting) with a recent win, connect the work to customers and mission, and recognize effort publicly.",
    personAsk: "Ask them to kick off the next push and rally people around it.",
  },
  {
    id: "success",
    label: "Deliver success",
    themes: principleThemes("success"),
    light: "Agree one owner and date per action, review progress weekly, and remove one blocker every week.",
    personAsk: "Ask them to own delivery of one outcome end to end, with the party's milestones.",
  },
];

/** How strongly someone's known top 10 carries each principle: the sum of its three practices. */
export function principleScores(p: Person): Record<PrincipleId, number> {
  const out: Record<PrincipleId, number> = { clarity: 0, energy: 0, success: 0 };
  for (const f of practiceFits(p)) out[f.practice.principle] += f.score;
  return out;
}

/** The principle a person most naturally brings. */
export function bringsPrinciple(p: Person): PrincipleId | null {
  const s = principleScores(p);
  const best = PRINCIPLES.reduce((m, pr) => (s[pr.id] > s[m.id] ? pr : m), PRINCIPLES[0]!);
  return s[best.id] > 0 ? best.id : null;
}

export function teamPrinciples(people: Person[]) {
  const totals = Object.fromEntries(PRINCIPLES.map((pr) => [pr.id, 0])) as Record<PrincipleId, number>;
  const champions = Object.fromEntries(PRINCIPLES.map((pr) => [pr.id, [] as Person[]])) as Record<PrincipleId, Person[]>;
  for (const p of people) {
    const s = principleScores(p);
    for (const pr of PRINCIPLES) totals[pr.id] += s[pr.id];
    const b = bringsPrinciple(p);
    if (b) champions[b].push(p);
  }
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const share = Object.fromEntries(PRINCIPLES.map((pr) => [pr.id, totals[pr.id] / sum])) as Record<PrincipleId, number>;
  const lightest = PRINCIPLES.reduce((m, pr) => (share[pr.id] < share[m.id] ? pr : m), PRINCIPLES[0]!).id;
  return { share, champions, lightest };
}

/* ---------- Connect prep: three circles of impact ---------- */

const INDIVIDUAL_BY_DOMAIN: Record<Domain, string> = {
  Executing: "What did they deliver, and what customer or business outcome did it drive?",
  Influencing: "Where did they move a customer, partner or decision forward?",
  "Relationship Building": "Which relationship, party outcome or customer trust did they make possible?",
  "Strategic Thinking": "Which insight, plan or analysis changed a decision?",
};

const CONTRIBUTE_THEMES = ["Developer", "Includer", "Arranger", "Individualization", "Relator", "Empathy", "Maximizer", "Positivity"];
const BUILD_ON_THEMES = ["Input", "Learner", "Connectedness", "Context", "Adaptability", "Arranger", "Intellection", "Strategic"];

export interface ConnectPrep {
  circles: { id: "solo" | "assist" | "combo"; title: string; prompts: string[] }[];
  questions: string[];
}

export function connectPrep(p: Person, pairings: Pairing[], path?: PathId | null): ConnectPrep {
  const first = firstName(p.name);
  const d = lead(p);
  const helpThemes = CONTRIBUTE_THEMES.filter((t) => (rankOf(p, t) ?? 99) <= 10);
  const buildThemes = BUILD_ON_THEMES.filter((t) => (rankOf(p, t) ?? 99) <= 10);
  const partners = pairings
    .filter((h) => h.status === "active" && h.names.includes(p.name))
    .flatMap((h) => h.names.filter((n) => n !== p.name));
  const top = p.themes.filter((t) => t.rank <= 3).map((t) => t.theme);
  return {
    circles: [
      {
        id: "solo",
        title: circleName("solo"),
        prompts: [INDIVIDUAL_BY_DOMAIN[d], top.length ? `Where did ${top.join(", ")} show up in the results?` : "Which strengths showed up in the results?"],
      },
      {
        id: "assist",
        title: circleName("assist"),
        prompts: [
          partners.length ? `How did ${first} help ${partners.join(", ")} succeed in their alliance?` : `Whose success did ${first} help with this period?`,
          helpThemes.length
            ? `${helpThemes.slice(0, 2).join(" and ")} often ${helpThemes.length > 1 ? "show" : "shows"} up as mentoring, unblocking or connecting people. Look for examples.`
            : "Look for mentoring, unblocking and knowledge sharing that others benefited from.",
        ],
      },
      {
        id: "combo",
        title: circleName("combo"),
        prompts: [
          "What did they reuse, adapt or build on instead of starting from scratch?",
          buildThemes.length
            ? `${buildThemes.slice(0, 2).join(" and ")} ${buildThemes.length > 1 ? "tend" : "tends"} to find and build on what already exists. Ask where that saved time.`
            : "Ask whose ideas or work made their results possible.",
        ],
      },
    ],
    questions: [
      "What are you most proud of since we last talked?",
      "Who helped you, and whose success did you help?",
      "Where did the outcome differ from what you intended, and what did you learn?",
      "What will you focus on next, and how do you want to grow?",
      pathById(path)?.reflect[0] ?? "Which kind of leadership do you want to grow next: deeper expertise, leading a group, or managing people?",
      "What should I keep doing, and what should I rethink, to support you?",
    ],
  };
}

/** "Keep doing / rethink" feedback, framed from a person's top themes. */
export function keepRethink(p: Person): { keep: { theme: string; text: string }[]; rethink: { theme: string; text: string }[] } {
  const top = p.themes.filter((t) => isNatural(t.rank) && THEME_GUIDE[t.theme]);
  return {
    keep: top.slice(0, 2).map((t) => ({ theme: t.theme, text: THEME_GUIDE[t.theme]!.best })),
    rethink: top.slice(0, 2).map((t) => ({ theme: t.theme, text: THEME_GUIDE[t.theme]!.watch })),
  };
}

/* ---------- Coaching conversation builder ---------- */

export const COACHING_PURPOSES = [
  { id: "develop", label: "Grow a skill or strength" },
  { id: "stuck", label: "They're stuck on something" },
  { id: "career", label: "Career and next steps" },
  { id: "setback", label: "After a setback" },
  { id: "stretch", label: "Taking on something bigger" },
] as const;
export type CoachingPurpose = (typeof COACHING_PURPOSES)[number]["id"];

const OPENERS: Record<CoachingPurpose, string> = {
  develop: "What's one thing you'd like to get better at in the next few months?",
  stuck: "What's the situation, and what makes it hard right now?",
  career: "When you picture yourself in two years, what are you doing that you love?",
  setback: "How are you feeling about what happened?",
  stretch: "What excites you about this, and what makes you nervous?",
};

const DOMAIN_OPENER: Record<Domain, string> = {
  Executing: "Start with the concrete outcome they want; they'll engage faster with a clear target.",
  Influencing: "Let them talk it through out loud first; reflect back what you hear.",
  "Relationship Building": "Start with how they're doing as a person before the topic.",
  "Strategic Thinking": "Share the topic ahead of time so they can think before you meet.",
};

export interface CoachingFlow {
  setup: string;
  steps: { title: string; lines: string[] }[];
}

export function coachingFlow(p: Person, purpose: CoachingPurpose): CoachingFlow {
  const d = lead(p);
  const top = p.themes.filter((t) => t.rank <= 3).map((t) => t.theme);
  const strengths = top.join(", ");
  const explore =
    purpose === "setback"
      ? ["On a scale of 0 to 10, how are you doing with it now? What makes it that number and not lower?", "What has helped you get through hard stretches before?"]
      : purpose === "career"
        ? ["Which parts of your work give you the most energy?", `How could you use ${strengths || "your top strengths"} more in your next role?`]
        : ["On a scale of 0 to 10, where are you now? What would one point higher look like?", "When has this gone better, even a little? What was different then?"];
  const commit =
    purpose === "career"
      ? ["What's one experience or conversation that would test this direction?", "Who could you learn from, and how will you reach them?"]
      : ["What's your first step, and when exactly will you take it? (\"When ___, I will ___.\")", "What support do you need from me?"];
  return {
    setup: DOMAIN_OPENER[d],
    steps: [
      { title: "Open", lines: [OPENERS[purpose], "Listen, reflect back what you hear, and summarize before moving on."] },
      { title: "Explore", lines: explore },
      {
        title: "Use their strengths",
        lines: [
          top.length ? `How could ${top[0]} help here? Where has it helped before?` : "Which of your strengths could help here?",
          GROWTH_BY_DOMAIN[d].reframe,
        ],
      },
      { title: "Commit", lines: commit },
      { title: "Follow up", lines: ["Note the follow-up in your duel (1:1) notes and check in on it next time.", DEBRIEF[3]!] },
    ],
  };
}

/* ---------- Decision check ---------- */

export const BIAS_BY_DOMAIN: Record<Domain, { bias: string; counter: string }[]> = {
  "Strategic Thinking": [
    { bias: "Analysis paralysis: waiting for information that won't come.", counter: "Set a decision deadline and name what 'good enough' looks like." },
    { bias: "Falling for an elegant model or the favored option.", counter: "Ask someone to argue for the option no one likes." },
  ],
  Executing: [
    { bias: "Underestimating how long things take.", counter: "Compare with how long similar work actually took, then add buffer." },
    { bias: "Sticking with a plan because of the effort already spent.", counter: "Ask: if we were starting today, would we choose this?" },
  ],
  Influencing: [
    { bias: "Anchoring on the first or loudest opinion.", counter: "Have everyone write their view before anyone speaks." },
    { bias: "Deferring to the most senior person in the room.", counter: "The most senior person speaks last." },
  ],
  "Relationship Building": [
    { bias: "Agreeing to keep the peace.", counter: "Ask directly: what's the strongest argument against this?" },
    { bias: "Only discussing what everyone already knows.", counter: "Ask each person for one fact the others may not have." },
  ],
};

export const DECISION_STEPS = [
  "What outcome are we trying to change, for which customer or business result, and why now?",
  "What exactly are we deciding, and what's out of scope?",
  "Who owns the final call, and by when?",
  "What do we know, what are we assuming, and what's still unclear?",
  "Which assumption would hurt most if it's wrong, and what evidence would change our mind?",
  "Which groups, constraints, or security and quality requirements could change the plan?",
  "What does done look like, and how would we find out early that we're wrong?",
  "Whose point of view haven't we heard: customers, partners, the people doing the work?",
];

/** Microsoft's culture as a final check on a decision. */
export const LENSES = [
  { label: "Customer obsessed", text: "Which customer outcome changes, and how will we see it?" },
  { label: "Diverse and inclusive", text: "Whose perspective is missing? Ask for dissent before the decision hardens." },
  { label: "One Microsoft", text: "Which other groups does this touch, and who should hear it from us first?" },
  { label: "Growth mindset", text: "What will we learn, and what would make us change course?" },
  { label: "Security and quality", text: "What could this put at risk, and who should check it?" },
];

export const UNDER_PRESSURE = [
  "Observe: what's actually happening, beyond what we fear?",
  "Orient: what matters most right now?",
  "Decide: what's good enough for now, and when will we revisit it?",
  "Act, then review quickly and adjust.",
];

const ROLE_THEMES: { role: string; why: string; themes: string[] }[] = [
  { role: "Devil's advocate", why: "spots risks and weak spots", themes: ["Deliberative", "Analytical", "Restorative", "Consistency"] },
  { role: "People impact", why: "asks how it lands on people", themes: ["Empathy", "Harmony", "Includer", "Individualization"] },
  { role: "Long view", why: "asks where this leads", themes: ["Futuristic", "Strategic", "Context", "Ideation"] },
  { role: "Facts", why: "brings evidence and history", themes: ["Input", "Analytical", "Context", "Learner"] },
  { role: "Closer", why: "drives to a decision and owner", themes: ["Command", "Activator", "Focus", "Achiever"] },
];

export function decisionCheck(people: Person[]) {
  const counts = Object.fromEntries(DOMAINS.map((d) => [d, 0])) as Record<Domain, number>;
  for (const p of people) counts[lead(p)]++;
  const ranked = [...DOMAINS].sort((a, b) => counts[b] - counts[a]);
  const heavy = ranked.filter((d) => counts[d] > 0).slice(0, 2);
  const used = new Set<string>();
  const roles = ROLE_THEMES.map((r) => {
    const best = people
      .map((p) => ({ p, s: r.themes.reduce((acc, t) => acc + weight(rankOf(p, t)), 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => Number(used.has(a.p.name)) - Number(used.has(b.p.name)) || b.s - a.s)[0];
    if (best) used.add(best.p.name);
    return { ...r, person: best?.p ?? null };
  });
  return { heavy, risks: heavy.flatMap((d) => BIAS_BY_DOMAIN[d].map((b) => ({ ...b, domain: d }))), roles };
}

/* ---------- Care check ---------- */

export const BURNOUT_SIGNS = [
  { sign: "Running on empty", look: "More tired than usual; missing things they normally catch." },
  { sign: "Pulling away", look: "More cynical, quieter or withdrawn from the party." },
  { sign: "Losing confidence", look: "Saying things like \"nothing I do makes a difference\"." },
];

export const ENERGY_PRACTICES = [
  { area: "Body", practice: "Protect breaks between battles (meetings), avoid late-night messages, and respect time off." },
  { area: "Emotions", practice: "Make room for connection and thanks; address conflict before it festers." },
  { area: "Focus", practice: "Agree focus blocks, fewer priorities at once and fewer context switches." },
  { area: "Purpose", practice: "Connect the work to customers and to what each person cares about." },
];

export const CARE_STEPS = [
  "Ask privately: \"How are you doing, really?\" Then listen without fixing.",
  "Ask what would help, and adjust workload, deadlines or priorities where you can.",
  "Follow up within a week, and keep what they share confidential.",
  CARES_LINE,
  URGENT_LINE,
];

/* ---------- Your leadership (the manager's own strengths) ---------- */

const PILLAR_THEMES: Record<Pillar, string[]> = {
  model: ["Responsibility", "Belief", "Consistency", "Discipline", "Command", "Self-Assurance", "Achiever", "Significance"],
  coach: ["Developer", "Individualization", "Maximizer", "Learner", "Arranger", "Strategic", "Futuristic", "Ideation"],
  care: ["Empathy", "Harmony", "Includer", "Relator", "Positivity", "Connectedness", "Adaptability", "Woo"],
};

const PILLAR_PLAN: Record<Pillar, string> = {
  model: "Pick one behavior you want the party to copy this month, and do it visibly every week.",
  coach: "Put one coaching question on every duel (1:1) agenda, and let them answer before you advise.",
  care: "Block 10 minutes a week to check how each person is doing, not just what they're doing.",
};

export const LEADER_CHECKS = [
  { label: "Create clarity", text: "Could each crawler say the outcome, owner and date for their top priority?" },
  { label: "Generate energy", text: "Did each crawler hear why their work matters, and did you thank someone for helping another succeed?" },
  { label: "Deliver success", text: "Did you remove one blocker, especially one that crosses a boundary?" },
  { label: "Model", text: "Did you act on respect, integrity and accountability, especially under pressure?" },
  { label: "Coach", text: "Did you ask \"What would you do?\" before giving your answer?" },
  { label: "Care", text: "Did you adapt one thing to a crawler's strengths or to what they want next?" },
];

/** Staying a player-coach without becoming the bottleneck. */
export const PLAYER_COACH = [
  "Stay close enough to the work to understand it and remove blockers.",
  "Coach judgment and ownership through real work, not side projects.",
  "Don't become the person every critical task needs.",
];

/* ---------- Tensions every leader balances ---------- */

export const TENSIONS: { label: string; pull: string[]; risk: string; move: string }[] = [
  {
    label: "Empowerment vs. accountability",
    pull: ["Achiever", "Responsibility", "Focus", "Discipline", "Maximizer", "Restorative"],
    risk: "may tempt you to take the work back",
    move: "Delegate the method where you can, and keep clarity on outcomes, constraints, checkpoints and ownership.",
  },
  {
    label: "Care vs. difficult feedback",
    pull: ["Harmony", "Empathy", "Includer", "Positivity", "Relator", "Developer"],
    risk: "may tempt you to soften or delay hard feedback",
    move: "Care isn't avoidance. Respectful clarity protects the person, the party and the business better than long ambiguity.",
  },
  {
    label: "Influence vs. authority",
    pull: ["Command", "Self-Assurance", "Activator", "Competition"],
    risk: "may push for a decision before others are with you",
    move: "Start with shared purpose, context, expertise and commitments. Escalate when decision rights or risk require it, not just because persuasion is hard.",
  },
  {
    label: "Learning vs. execution",
    pull: ["Learner", "Input", "Intellection", "Ideation", "Analytical", "Deliberative"],
    risk: "may keep you exploring past the point of deciding",
    move: "Time-box experiments, say what evidence would change the decision, and turn learning into delivery.",
  },
  {
    label: "Your own impact vs. enabling others",
    pull: ["Competition", "Significance", "Achiever", "Self-Assurance"],
    risk: "may pull you toward winning it yourself",
    move: "Keep a credible personal contribution, and invest in reusable work, mentoring and others' success. Solo, Assist and Combo all count.",
  },
  {
    label: "Technical depth vs. leading the organization",
    pull: ["Analytical", "Intellection", "Learner", "Restorative", "Context", "Deliberative"],
    risk: "may draw you back into solving it yourself",
    move: "Keep enough depth to spot risk and ask strong questions, without becoming the person every critical task needs.",
  },
  {
    label: "Optimism vs. realism",
    pull: ["Positivity", "Futuristic", "Woo", "Belief", "Activator"],
    risk: "may lead you to play down constraints",
    move: "Generate energy by making progress possible, not by downplaying constraints or holding back bad news.",
  },
];

/** The tensions your own known top 10 pulls on most; the two most common ones when none show. */
export function myTensions(me: Person | undefined, max = 3): { label: string; text: string; move: string; mine: boolean }[] {
  const top = me ? me.themes.filter((t) => t.rank <= 10) : [];
  const pool = TENSIONS.map((t, i) => {
    const hits = top.filter((x) => t.pull.includes(x.theme)).sort((a, b) => a.rank - b.rank);
    return { t, i, hits, score: hits.reduce((s, h) => s + weight(h.rank), 0) };
  }).filter((x) => x.score > 0);
  // Strongest pull first, preferring tensions that cite a theme not already named.
  const used = new Set<string>();
  const mine: { label: string; text: string; move: string; mine: boolean }[] = [];
  while (mine.length < max && pool.length) {
    const fresh = (x: (typeof pool)[number]) => x.hits.some((h) => !used.has(h.theme));
    pool.sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || b.score - a.score || a.i - b.i);
    const x = pool.shift()!;
    const cite = [...x.hits].sort((a, b) => Number(used.has(a.theme)) - Number(used.has(b.theme)) || a.rank - b.rank).slice(0, 2);
    cite.forEach((h) => used.add(h.theme));
    mine.push({ label: x.t.label, text: `Your ${cite.map((h) => h.theme).join(" and ")} ${x.t.risk}.`, move: x.t.move, mine: true });
  }
  if (mine.length >= 2) return mine;
  const fill = TENSIONS.filter((t) => !mine.some((m) => m.label === t.label))
    .slice(0, 2 - mine.length)
    .map((t) => ({ label: t.label, text: "Common for every manager.", move: t.move, mine: false }));
  return [...mine, ...fill];
}

/* ---------- Coaching stance: your answer or their learning? ---------- */

export const STANCE: Record<Readiness | "unset", { label: string; text: string }> = {
  unset: { label: "Ask first", text: "Ask \"What would you do?\" before you share your view. Set their readiness on their page for a sharper read." },
  new: { label: "Show, then hand over", text: "Give direction and show how, then let them try a small piece while you watch." },
  struggling: { label: "Ask, then offer", text: "Ask what they've tried. If they're stuck, offer one option and keep the next step small." },
  capable: { label: "Ask, don't tell", text: "Let them choose the approach, and add only the risks they may miss." },
  ready: { label: "Let them struggle productively", text: "Stay out of the method, and agree a checkpoint so a struggle doesn't become stuck." },
};

export const TRANSFER_JUDGMENT = "Transfer judgment, not answers: after they decide, ask what made it the right call.";

/* ---------- Care and accountability together (feedback) ---------- */

const SOFTEN = ["Harmony", "Empathy", "Includer", "Positivity", "Relator", "Developer"];
const SHARPEN = ["Command", "Activator", "Self-Assurance", "Competition"];

export function careAndClarity(me: Person | undefined, first: string): string[] {
  const out = [
    "Care isn't avoidance: name the expectation in one sentence, then the impact.",
    `Respectful clarity protects ${first}, the party and the business better than long ambiguity.`,
  ];
  const top = me ? me.themes.filter((t) => t.rank <= 10) : [];
  const soft = top.find((t) => SOFTEN.includes(t.theme));
  const sharp = top.find((t) => SHARPEN.includes(t.theme));
  if (soft && (!sharp || soft.rank < sharp.rank)) out.push(`Your ${soft.theme} may tempt you to soften it. Lead with the expectation, then listen.`);
  else if (sharp) out.push(`Your ${sharp.theme} can make it land harder than you mean. Ask for their view before your conclusion.`);
  return out;
}

/* ---------- Your own load (care check) ---------- */

const SELF_PRESSURE: Record<Domain, string> = {
  "Strategic Thinking": "You may overthink late into the night. Set a decision point, and stop there.",
  Executing: "You may say yes to everything. Cap your own commitments too.",
  Influencing: "You may push harder and talk more. Build in recovery after big pushes.",
  "Relationship Building": "You may absorb everyone's stress. Limit how much you carry, and ask for support.",
};

export function ownLoad(me: Person | undefined): string[] {
  const d = me?.dominantDomains[0];
  return [
    "Supporting people through uncertainty while making hard calls is heavy. Talk it through with your manager or a peer.",
    ...(d ? [SELF_PRESSURE[d]] : []),
    "Kindness and clear expectations go together; caring doesn't mean carrying it all.",
    "Microsoft CARES offers free, confidential support to managers too.",
  ];
}

export function leaderProfile(me: Person) {
  const top10 = me.themes.filter((t) => t.rank <= 10);
  const pillars = (Object.keys(PILLAR_THEMES) as Pillar[]).map((id) => {
    const natural = top10.filter((t) => PILLAR_THEMES[id].includes(t.theme)).map((t) => t.theme);
    return { id, natural, plan: PILLAR_PLAN[id] };
  });
  const principle = bringsPrinciple(me);
  const d = lead(me);
  const overuse = me.themes
    .filter((t) => t.rank <= 3 && THEME_GUIDE[t.theme])
    .map((t) => ({ theme: t.theme, text: THEME_GUIDE[t.theme]!.watch }));
  return {
    pillars,
    principle,
    // The practices behind the principle they bring, so the two always agree.
    practices: naturalPractices(me, 9)
      .filter((f) => f.practice.principle === principle)
      .slice(0, 2),
    tensions: myTensions(me),
    pressure: PRESSURE_SIGNS[d],
    growth: GROWTH_BY_DOMAIN[d],
    overuse,
    drains: THEME_COACHING[me.themes[0]?.theme ?? ""]?.drains ?? "",
  };
}

/* ---------- Party: Model · Coach · Care this week ---------- */

export interface TeamMccInput {
  people: Person[];
  stage: string;
  overdueQuests: number;
  noQuest: number;
  needOneOnOne: number;
  needRecognition: number;
  openFollowUps: number;
  /** Crawlers with no path on file, or one older than six months. */
  needPath?: number;
  /** Their first names, to say who. */
  needPathNames?: string[];
}

/** "Priya", "Priya and Sam", "Priya, Sam, Ola and 2 more". */
function whoList(names: string[]): string {
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} more`;
  return shown.length < 2 ? (shown[0] ?? "") : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

export function teamMcc(x: TeamMccInput): Record<Pillar, string[]> {
  const model: string[] = [MODEL_ALWAYS];
  if (x.stage === "storming") model.unshift("Model how to disagree well: keep it about the work, and thank people who raise concerns.");
  else if (x.stage === "forming") model.unshift("Model the norms you want: start on time, share context openly, and include quieter voices.");
  else model.unshift("Model learning out loud: share something new you tried this week and how it went.");

  const coach: string[] = [];
  if (x.overdueQuests) coach.push(`${x.overdueQuests} quest check-in${x.overdueQuests === 1 ? " is" : "s are"} overdue. Re-plan together and shorten the cycle.`);
  if (x.noQuest) coach.push(`${x.noQuest} ${x.noQuest === 1 ? "crawler has" : "crawlers have"} no growth goal. Agree one they'll lead with a top strength.`);
  if (x.openFollowUps) coach.push(`${x.openFollowUps} open follow-up${x.openFollowUps === 1 ? "" : "s"} from your duels (1:1s). Close the loop.`);
  coach.push("Ask before you advise: \"What have you tried, and what would you do next?\"");
  coach.push("Define outcomes: connect each priority to one customer, business, security or quality result.");

  const care: string[] = [];
  if (x.needOneOnOne) care.push(`${x.needOneOnOne} ${x.needOneOnOne === 1 ? "crawler hasn't" : "crawlers haven't"} had a duel (1:1) in 3+ weeks.`);
  if (x.needRecognition) care.push(`${x.needRecognition} ${x.needRecognition === 1 ? "crawler hasn't" : "crawlers haven't"} been recognized in 30+ days.`);
  if (x.needPath) {
    const who = x.needPathNames?.length ? whoList(x.needPathNames) : x.needPath === 1 ? "1 crawler" : `${x.needPath} crawlers`;
    care.push(`Ask ${who} what they want next: Specialist (deeper expertise), Leader (informal leadership) or Guide (people management).`);
  }
  care.push("Ask each crawler \"How are you doing, really?\", and point anyone who's struggling to Microsoft CARES.");
  return { model: model.slice(0, 2), coach: coach.slice(0, 3), care: care.slice(0, 4) };
}
