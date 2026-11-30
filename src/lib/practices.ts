import { weight } from "@/lib/playbook";
import type { Person } from "@/lib/roster";

// Where CliftonStrengths meets Microsoft's leadership principles. Each of the
// nine practices behind create clarity, generate energy and deliver success is
// matched to the themes that tend to carry it, so every crawler's strengths read
// as the ways they already lead, with or without a title. Only themes on file in
// someone's top 10 count; themes outside a partial report are unknown, not weak.

export type PrincipleKey = "clarity" | "energy" | "success";

export type PracticeId =
  | "synthesize"
  | "shared"
  | "course"
  | "optimism"
  | "environment"
  | "stronger"
  | "innovation"
  | "boundaryless"
  | "tenacious";

export interface Practice {
  id: PracticeId;
  principle: PrincipleKey;
  /** The practice as Microsoft names it. */
  label: string;
  /** What it looks like day to day. */
  how: string;
  /** Themes that tend to carry it. */
  themes: string[];
  /** A stretch for someone who carries it naturally. */
  ask: string;
  /** A party habit when no one carries it naturally. */
  habit: string;
}

export const PRACTICES: Practice[] = [
  {
    id: "synthesize",
    principle: "clarity",
    label: "Synthesize the complex",
    how: "Turn a messy problem into a few clear facts and choices.",
    themes: ["Strategic", "Analytical", "Intellection", "Input", "Context", "Connectedness"],
    ask: "Ask them to turn the messiest open problem into a one-page brief: facts, choices and a recommendation.",
    habit: "Before each big decision, write one page with the facts, the choices and a recommendation.",
  },
  {
    id: "shared",
    principle: "clarity",
    label: "Ensure shared understanding",
    how: "Check that everyone can say the goal and why it matters in their own words.",
    themes: ["Communication", "Includer", "Individualization", "Empathy", "Harmony", "Relator"],
    ask: "Ask them to close the next battle (meeting) by checking that every crawler can say the decision back.",
    habit: "End each battle (meeting) by asking each crawler to say the decision and their next step back.",
  },
  {
    id: "course",
    principle: "clarity",
    label: "Define a course of action",
    how: "Turn direction into decisions, owners and dates.",
    themes: ["Focus", "Command", "Activator", "Arranger", "Futuristic", "Deliberative"],
    ask: "Ask them to turn the next big goal into owners, dates and a decision deadline.",
    habit: "Give every priority one owner, a decision date and a clear picture of done.",
  },
  {
    id: "optimism",
    principle: "energy",
    label: "Inspire optimism, creativity and growth",
    how: "Make progress feel possible, invite new ideas and celebrate learning.",
    themes: ["Positivity", "Ideation", "Belief", "Woo", "Activator", "Learner"],
    ask: "Ask them to open the next push with what's possible and one new idea worth trying.",
    habit: "Open each battle (meeting) with one win and one thing the party learned.",
  },
  {
    id: "environment",
    principle: "energy",
    label: "Create an environment where everyone does their best work",
    how: "Make it safe to speak up, include every voice and remove friction.",
    themes: ["Includer", "Harmony", "Empathy", "Individualization", "Relator", "Consistency"],
    ask: "Ask them to make sure every voice is heard in the next decision, especially the quiet ones.",
    habit: "Go round the room before debate so every voice is heard.",
  },
  {
    id: "stronger",
    principle: "energy",
    label: "Build parties stronger tomorrow than today",
    how: "Grow people's skills, share what you know and spread ownership.",
    themes: ["Developer", "Maximizer", "Individualization", "Learner", "Arranger", "Relator"],
    ask: "Ask them to mentor someone through a real piece of work.",
    habit: "Rotate who leads each piece of work, and pair each crawler with someone to learn from.",
  },
  {
    id: "innovation",
    principle: "success",
    label: "Drive innovation people love",
    how: "Start from the customer, and try ideas that make their work or life better.",
    themes: ["Ideation", "Strategic", "Futuristic", "Maximizer", "Empathy", "Significance", "Competition"],
    ask: "Ask them to bring one customer-tested idea to the next battle (meeting).",
    habit: "Start each new piece of work with one customer story: what would they love?",
  },
  {
    id: "boundaryless",
    principle: "success",
    label: "Be boundary-less in seeking solutions",
    how: "Look for answers across groups and organizations, not only inside your own.",
    themes: ["Woo", "Connectedness", "Adaptability", "Input", "Relator", "Communication", "Includer"],
    ask: "Ask them to find a group that has already solved a problem you're facing, and bring back what works.",
    habit: "For each hard problem, ask which other group has already solved it, then go and ask them.",
  },
  {
    id: "tenacious",
    principle: "success",
    label: "Tenaciously pursue the right outcomes",
    how: "Stay with the outcome through obstacles, without cutting corners.",
    themes: ["Achiever", "Responsibility", "Discipline", "Restorative", "Focus", "Belief", "Self-Assurance", "Competition"],
    ask: "Ask them to own one outcome end to end, including the blockers outside the party.",
    habit: "Review outcomes, not activity: what moved for customers or the business this week?",
  },
];

export const practicesOf = (principle: PrincipleKey) => PRACTICES.filter((p) => p.principle === principle);

/** One color per principle, shared by the party bar and every practice chip. */
export const PRINCIPLE_DOT: Record<PrincipleKey, string> = { clarity: "bg-emerald-500", energy: "bg-amber-500", success: "bg-violet-500" };

/* ---------- Model · Coach · Care: what people managers add ---------- */

export type PillarKey = "model" | "coach" | "care";

export const MANAGER_PRACTICES: Record<PillarKey, { label: string; how: string }[]> = {
  model: [
    { label: "Live the culture", how: "Growth mindset, customer obsessed, diverse and inclusive, One Microsoft." },
    { label: "Embody the values", how: "Respect, integrity and accountability, especially under pressure." },
    { label: "Practice the leadership principles", how: "Create clarity, generate energy and deliver success where the party can see it." },
  ],
  coach: [
    { label: "Define party objectives and outcomes", how: "Agree what success looks like, then let people own how." },
    { label: "Enable success across boundaries", how: "Clear blockers with other groups, and connect crawlers to people who can help." },
    { label: "Help the party adapt and learn", how: "Debrief often, and turn lessons into the next plan." },
  ],
  care: [
    { label: "Attract and retain great people", how: "Make this a party people want to join and stay in." },
    { label: "Know individual capabilities and aspirations", how: "Know each crawler's strengths and what they want next." },
    { label: "Invest in others' growth", how: "Give stretch, feedback and recognition that build their future." },
  ],
};

/* ---------- Reading strengths as practices ---------- */

const known = (p: Person, theme: string) => {
  const r = p.themes.find((t) => t.theme === theme)?.rank;
  return r && r <= 10 ? r : undefined;
};

export interface PracticeFit {
  practice: Practice;
  /** The person's themes behind it, strongest first. */
  themes: string[];
  score: number;
}

function fitOf(p: Person, pr: Practice): PracticeFit {
  const hits = pr.themes
    .map((t) => ({ t, r: known(p, t) }))
    .filter((x): x is { t: string; r: number } => !!x.r)
    .sort((a, b) => a.r - b.r);
  return { practice: pr, themes: hits.map((h) => h.t), score: hits.reduce((s, h) => s + weight(h.r), 0) };
}

/** Every practice with how strongly this person's known top 10 carries it. */
export function practiceFits(p: Person): PracticeFit[] {
  return PRACTICES.map((pr) => fitOf(p, pr));
}

/** The practices a person most naturally carries, from the themes on file. */
export function naturalPractices(p: Person, max = 3): PracticeFit[] {
  const best = (f: PracticeFit) => known(p, f.themes[0] ?? "") ?? 99;
  return practiceFits(p)
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score || best(a) - best(b) || PRACTICES.indexOf(a.practice) - PRACTICES.indexOf(b.practice))
    .slice(0, max);
}

export interface PartyPractice {
  practice: Practice;
  carriers: { person: Person; themes: string[] }[];
}

/** For each practice, the crawlers who carry it naturally, strongest first. */
export function partyPractices(people: Person[]): PartyPractice[] {
  return PRACTICES.map((pr) => ({
    practice: pr,
    carriers: people
      .map((person) => ({ person, ...fitOf(person, pr) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name))
      .map(({ person, themes }) => ({ person, themes })),
  }));
}

/** "Synthesize the complex (Analytical, Input)". */
export function practiceWithThemes(f: { practice: Practice; themes: string[] }, max = 2): string {
  const t = f.themes.slice(0, max);
  return t.length ? `${f.practice.label} (${t.join(", ")})` : f.practice.label;
}
