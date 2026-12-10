import { COMPANY_MODEL, circleShortNames, circlesOfImpact, type Circle } from "@/lib/company-model";
import { naturalPractices, practiceFits, principlesInWords } from "@/lib/practices";
import type { Recognition } from "@/lib/manager-notes";
import type { Person } from "@/lib/roster";
import { follow } from "@/lib/follow";
import { activeSkin, knownSkins, pairName, fill, word, type Skin } from "@/lib/skin";
import { countWord, listOf } from "@/lib/text";

// Leadership at every level, in the Skin's words. A crawler's path is what they
// want next (deeper expertise, informal leadership, or people management),
// recorded privately by the manager after a career conversation. It's a
// development conversation, never a rating, and no path promises a role.
// Next moves are ordered by the practices the crawler's own strengths carry;
// the Company model says which practices each move calls on.

export type PathId = "specialist" | "lead" | "guide" | "crossroads";

export interface PathMove {
  /** "" when the move is the circles log and the company has no circles of impact; pathMoves leaves it out. */
  text: string;
  /** The ids of the practices this move exercises, to match it to their strengths. */
  practices: string[];
}

export interface LeadPath {
  id: PathId;
  /** The Skin's name for it. */
  game: string;
  /** What it means at work. */
  label: string;
  detail: string;
  moves: PathMove[];
  /** Reflection questions to ask them, not a checklist to score. */
  reflect: string[];
}

/** A Path's game and plain words, from the Skin. */
const pair = (id: PathId) => {
  const p = activeSkin().labels.paths[id];
  return { game: p.game, label: p.plain };
};

/** `circleLog`: the move is the weekly log of every circle of impact, worded from the Company model (see circleLogStep). */
type PathDef = Omit<LeadPath, "moves"> & { moves: { text: string; circleLog?: true }[] };

/** A Path with each move linked to the practices it calls on ("path.<id>.<n>", n from 1). */
const linked = (p: PathDef): LeadPath => ({
  ...p,
  moves: p.moves.map((m, i) => {
    const practices = COMPANY_MODEL.callsOn(`path.${p.id}.${i + 1}`).map((x) => x.id);
    // The circles log is worded from the Company model each time it's read.
    return m.circleLog
      ? {
          get text() {
            return circleLogStep();
          },
          practices,
        }
      : { text: m.text, practices };
  }),
});

/** Read when PATHS is worked out, so the words follow the Skin in use. */
const pathDefs = (): PathDef[] => [
  {
    id: "specialist",
    ...pair("specialist"),
    detail: "Lead through expertise and influence, without a title or direct reports.",
    moves: [
      { text: "Lead one cross-boundary issue from ambiguity to closure." },
      { text: fill("Turn one complex topic into a brief the whole {party} can use.") },
      { text: "Mentor someone through a real deliverable, and ask for feedback on the coaching." },
      { text: "Build something reusable that others can build on, and track who uses it." },
      { text: "Pair AI fluency with deeper technical, customer and business knowledge." },
    ],
    reflect: [
      "Where do people come to you for expertise, and how could more of them benefit?",
      "What could you build that others would reuse?",
      "How are you keeping your depth current as AI changes the work?",
    ],
  },
  {
    id: "lead",
    ...pair("lead"),
    detail: fill("Lead a workstream, {guild} or initiative, and own how the group works together."),
    moves: [
      { text: "Own the decision log and dependency map for a live workstream." },
      { text: fill("Kick off a workstream or {guild}: purpose, roles and working agreements.") },
      { text: "Lead one cross-group dependency or decision to closure." },
      { text: "Run the debrief after the next milestone, and turn it into one change." },
      { text: "Invite dissent, recognize contributions and rotate who gets the visible work." },
    ],
    reflect: [
      "Where do you already help a group agree on what to do next?",
      "How do you lead people who don't report to you?",
      "What would you change about how your group works together?",
    ],
  },
  {
    id: "guide",
    ...pair("guide"),
    detail: "Try the real work of managing before deciding. Every path is valued equally.",
    moves: [
      { text: fill("Mentor or onboard a new {crawler} through real work.") },
      { text: "Practice coaching questions before offering solutions." },
      { text: fill("Run a retrospective or alignment session for the {party}.") },
      { text: "Give one piece of clear, kind feedback on a hard issue." },
      { text: "Shadow a manager routine, such as interviewing, onboarding or planning." },
    ],
    reflect: [
      "Do you already lead before you have authority: aligning people and closing work across groups?",
      "Does helping others succeed satisfy you as much as succeeding yourself?",
      "Can you hold back your answer so others learn?",
      "Can you give clear feedback on a hard issue and keep trust?",
      "Are you curious about the whole job: priorities, hiring, careers, inclusion, performance and wellbeing?",
      "Is your motivation about the people and the environment, more than promotion or control?",
    ],
  },
  {
    id: "crossroads",
    ...pair("crossroads"),
    detail: "Try a little of each path, then decide.",
    moves: [
      { text: "Try one thing from each path: a hard problem to own, a small group to lead, someone to mentor." },
      { text: "", circleLog: true },
      { text: "Notice what energizes them and what drains them along the way." },
    ],
    reflect: [
      "Which parts of your work give you the most energy right now?",
      "Would you rather own a hard problem, lead a group or grow people?",
      "What would you need to try to know for sure?",
    ],
  },
];

/** Each Path, its moves linked to the Proficiencies of the model the app runs on. */
export const PATHS: LeadPath[] = follow(() => [COMPANY_MODEL, activeSkin()], () => pathDefs().map(linked));

export const PATH_NOTE = "A development conversation, not a rating. Every path is valued equally, and exploring one doesn't promise a role.";

/** Days before a recorded path is worth revisiting. */
export const PATH_REFRESH_DAYS = 180;
/** Days from starting a Campaign to its Quest's first check-in. */
export const CAMPAIGN_FIRST_CHECK_IN_DAYS = 30;

export const pathById = (id: string | undefined | null) => PATHS.find((p) => p.id === id);

/** "Guide (explore people management)"; a Path whose two words are the same says it once. */
export function pathName(p: LeadPath): string {
  return pairName(p.game, p.label);
}

export interface MoveFit {
  text: string;
  /** Their themes that make this a natural first step, strongest first. */
  because: string[];
}

/** A path's moves, the ones their strengths already carry first. */
export function pathMoves(p: Person, id: PathId, max = 3): MoveFit[] {
  const path = pathById(id);
  if (!path) return [];
  const fits = new Map(practiceFits(p).map((f) => [f.practice.id, f]));
  return path.moves
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => m.text)
    .map(({ m, i }) => {
      const hits = m.practices.map((pid) => fits.get(pid)).filter((f) => !!f && f.score > 0);
      const score = hits.reduce((s, f) => s + f!.score, 0);
      const because = [...new Set(hits.flatMap((f) => f!.themes))].slice(0, 2);
      return { text: m.text, because, score, i };
    })
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map(({ text, because }) => ({ text, because }));
}

/* ---------- The 90-day campaign: three floors ---------- */

export interface Floor {
  floor: number;
  days: string;
  title: string;
  steps: string[];
}

/** Floor 3's first step on each path, worded when read so it follows the Skin. */
const floor3 = (): Record<PathId, string> => ({
  specialist: fill("Teach the {party} something only they know, and leave it reusable."),
  lead: fill("Run a retrospective or alignment session for a workstream or {guild}."),
  guide: "Shadow a manager routine, such as interviewing, onboarding or planning.",
  crossroads: "Run one retrospective, and shadow one manager routine.",
});

export function campaign(p: Person, id: PathId): Floor[] {
  const path = pathById(id) ?? PATHS[3]!;
  const start = naturalPractices(p, 1)[0];
  const practice = id === "specialist" ? "Mentor someone through a real deliverable." : "Practice coaching questions before offering solutions.";
  // Their best-fitting move, unless it's the practice step already on this floor.
  const first = pathMoves(p, id, path.moves.length).find((m) => m.text !== practice && m.text !== "Mentor someone through a real deliverable, and ask for feedback on the coaching.");
  return [
    {
      floor: 1,
      days: "Days 1–30",
      title: "Establish a baseline",
      steps: [
        `Pick one important live outcome, and map it to ${principlesInWords("and", "each of")}.`,
        start
          ? `Start from a strength: ${start.practice.label.charAt(0).toLowerCase()}${start.practice.label.slice(1)}, through their ${start.themes.slice(0, 2).join(" and ")}.`
          : "Start from a strength: ask which of their top themes they want to lead with.",
        ...(circleLogStep() ? [circleLogStep()] : []),
        "Agree which capability would most expand their scope.",
      ],
    },
    {
      floor: 2,
      days: "Days 31–60",
      title: "Lead beyond their own output",
      steps: [
        first ? first.text : "Lead one cross-group dependency or decision.",
        practice,
        "Ask collaborators for targeted feedback.",
      ],
    },
    {
      floor: 3,
      days: "Days 61–90",
      title: "Test more scope",
      steps: [
        floor3()[path.id],
        "Reflect: what energized them, what drained them, and whether they preferred owning a hard problem, leading a group or growing people.",
        path.id === "crossroads"
          ? `Decide the next step: the ${listOf((["specialist", "lead", "guide"] as const).map((id) => activeSkin().labels.paths[id].game), "or")} path.`
          : `Decide together: keep going on the ${path.game} path, or try another.`,
      ],
    },
  ];
}

/**
 * "90-day campaign" ("90-day campaigns" with many), or the Skin's word alone when it already says how
 * long it runs (the plain word, "90-day plan").
 */
export function campaignName(opts: { many?: boolean } = {}, skin: Skin = activeSkin()): string {
  const w = word("campaign", { many: opts.many, lower: true }, skin);
  return /^90-day\b/i.test(w) ? w : `90-day ${w}`;
}

/**
 * True when a quest was started from a path's 90-day campaign, in any Skin it may have been saved in: a
 * built-in one, any of the company file's own (not only the one in use), the one in use, or one the app no
 * longer knows (removed from the company file, or left out after an app update). campaignQuest names it
 * "90-day <campaign word>: <path name>". For a Skin the app no longer knows, that shape counts when the path
 * name is one a known Skin gives, or when the approach still opens on the campaign's first floor (a company
 * Skin can rename the paths, but the floors' headings never follow the Skin).
 */
export function isCampaignQuest(goal: string, approach = ""): boolean {
  const skins = [activeSkin(), ...knownSkins()];
  if (skins.some((skin) => goal.startsWith(`${campaignName({}, skin)}:`))) return true;
  const m = /^90-day [^:\n]+: (.+)$/.exec(goal);
  if (!m) return false;
  const names = skins.flatMap((skin) => PATH_IDS.map((id) => pairName(skin.labels.paths[id].game, skin.labels.paths[id].plain)));
  return names.includes(m[1]!) || approach.startsWith(FIRST_FLOOR);
}

const PATH_IDS: readonly PathId[] = ["specialist", "lead", "guide", "crossroads"];

/** A floor's heading in a campaign quest's approach. It never follows the Skin, so isCampaignQuest can read it. */
const floorHeading = (f: Floor) => `Floor ${f.floor} · ${f.days} · `;
const FIRST_FLOOR = "Floor 1 · Days 1–30 · ";

/** A quest draft from a campaign: agree it with them before saving. */
export function campaignQuest(p: Person, id: PathId): { goal: string; leadTheme: string; approach: string } {
  const path = pathById(id) ?? PATHS[3]!;
  const start = naturalPractices(p, 1)[0];
  const top = p.themes.find((t) => t.rank === 1)?.theme ?? "";
  return {
    goal: `${campaignName()}: ${pathName(path)}`,
    leadTheme: start?.themes[0] ?? top,
    approach: campaign(p, id)
      .map((f) => `${floorHeading(f)}${f.title}\n${f.steps.map((s) => `- ${s}`).join("\n")}`)
      .join("\n\n"),
  };
}

/* ---------- Circles of impact (at Microsoft: Solo, Assist, Combo) ---------- */

/** A circle of impact's id, from the Company model. */
export type CircleId = string;

/** "Keep a weekly log of Solo, Assist and Combo impact (all three circles of impact)."; "" when the company has none. */
export function circleLogStep(): string {
  const n = circlesOfImpact().length;
  if (!n) return "";
  const games = circleShortNames();
  if (!games.length) return `Keep a weekly log of impact in all ${countWord(n)} circles of impact.`;
  return `Keep a weekly log of ${listOf(games)} impact (all ${countWord(games.length)} circles of impact).`;
}

/** The circle with this id in the company's model; none for a saved id the model doesn't know. */
export function circleOf(id: CircleId | undefined): Circle | undefined {
  return id ? circlesOfImpact().find((c) => c.id === id) : undefined;
}

/** "Assist (contributing to others' success)", "Contributing to others' success" in a Skin without game words, or "" for an id the model doesn't know. */
export function circleName(id: CircleId): string {
  const c = circleOf(id);
  return c ? pairName(c.name, c.label) : "";
}

/** How many recognitions fall in each of the company's circles; ids the model doesn't know aren't counted. */
export function circleTally(log: Recognition[]): Record<CircleId, number> {
  const out: Record<CircleId, number> = Object.fromEntries(circlesOfImpact().map((c) => [c.id, 0]));
  for (const r of log) if (r.circle && r.circle in out) out[r.circle]!++;
  return out;
}

/** The first circle with nothing logged, once at least two are tagged. */
export function circleGap(t: Record<CircleId, number>): CircleId | null {
  const ids = circlesOfImpact().map((c) => c.id);
  const total = ids.reduce((s, id) => s + (t[id] ?? 0), 0);
  if (total < 2) return null;
  return ids.find((id) => t[id] === 0) ?? null;
}
