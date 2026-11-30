import { weight } from "@/lib/playbook";
import { FIT_TOP } from "@/lib/ranks";
import type { Person } from "@/lib/roster";
import type {
  CircleData,
  CompanyModelData,
  CultureAndValuesData,
  ManagerExpectationData,
  PerformanceConversationData,
  PrincipleData,
  ProficiencyData,
  SupportReferralData,
} from "@/lib/company-model/types";

// One employer's leadership model, built from the model part of its company file, answering every
// leadership question. Proficiency fit reads only Themes ranked in a Crawler's top FIT_TOP: a Theme
// outside a partial Profile is unknown, not weak. Each optional part is null when the company file
// leaves it out.

export interface Proficiency extends ProficiencyData {
  /** The Principle it sits under. */
  principle: string;
}

export interface Principle extends Omit<PrincipleData, "proficiencies"> {
  /** Every Theme behind its Proficiencies, or its own Themes when it is flat (has no Proficiencies). */
  themes: string[];
}

export interface ProficiencyFit {
  proficiency: Proficiency;
  /** The Crawler's Themes behind it, strongest first. */
  themes: string[];
  score: number;
}

export interface PrincipleFit {
  principle: Principle;
  /** The Crawler's Themes behind it (through any of its Proficiencies, or its own when flat), strongest first. */
  themes: string[];
  /** The sum of its Proficiency fits, or for a flat Principle the fit of its own Themes. */
  score: number;
}

export type ManagerExpectation = ManagerExpectationData;
export type PerformanceConversation = PerformanceConversationData;
export type Circle = CircleData;
export type SupportReferral = SupportReferralData;
export type CultureAndValues = CultureAndValuesData;

export interface CirclesOfImpact {
  /** In the company file's order. */
  circles: Circle[];
  /** The circle mentoring always falls into. */
  mentoring: Circle;
}

export interface CompanyModel {
  /** The Principles, in the company file's order. */
  principles: Principle[];
  /** Every Proficiency, in the company file's order. */
  proficiencies: Proficiency[];
  /** One Principle's Proficiencies, in order; none for an id the model doesn't have. */
  proficienciesOf(principle: string): Proficiency[];
  /** Every Proficiency with how strongly this Crawler's known top Themes carry it. */
  proficiencyFits(p: Person): ProficiencyFit[];
  /** Every Principle with how strongly this Crawler's known top Themes carry it, in the company file's order. */
  principleFits(p: Person): PrincipleFit[];
  /** Each Principle's fit score, by Principle id. */
  principleScores(p: Person): Record<string, number>;
  /** The Principle a Crawler's Proficiencies add up to most (the earlier one on a tie), or null when none. */
  strongestPrinciple(p: Person): Principle | null;
  /**
   * What a leadership screen shows first, given a score per Principle id (a Crawler's, or a Party's):
   * every Principle in the company file's order when there are SHOWN_FIRST or fewer; otherwise the
   * SHOWN_FIRST strongest first (strongest first, the earlier on a tie; a missing score counts as 0)
   * and the rest, in the company file's order, for the screen to show on expand.
   */
  strongestFirst(scores: Record<string, number>): { first: Principle[]; rest: Principle[] };
  /** The Proficiencies an activity in the app calls on, most important first; none when the file doesn't link it. */
  callsOn(activity: string): Proficiency[];
  managerExpectations: ManagerExpectation[] | null;
  performanceConversation: PerformanceConversation | null;
  circlesOfImpact: CirclesOfImpact | null;
  supportReferral: SupportReferral | null;
  cultureAndValues: CultureAndValues | null;
}

/** How many Principles a leadership screen shows before "show more". */
export const SHOWN_FIRST = 3;

const known = (p: Person, theme: string) => {
  const r = p.themes.find((t) => t.theme === theme)?.rank;
  return r && r <= FIT_TOP ? r : undefined;
};

/** The Crawler's known Themes among these, strongest first, and their summed weight. */
function fitOf(p: Person, themes: string[]): { themes: string[]; score: number } {
  const hits = themes
    .map((t) => ({ t, r: known(p, t) }))
    .filter((x): x is { t: string; r: number } => !!x.r)
    .sort((a, b) => a.r - b.r);
  return { themes: hits.map((h) => h.t), score: hits.reduce((s, h) => s + weight(h.r), 0) };
}

const rankOf = (p: Person, theme: string) => known(p, theme) ?? Infinity;

export function companyModel(data: CompanyModelData): CompanyModel {
  const proficiencies = data.principles.flatMap((pr: PrincipleData) => (pr.proficiencies ?? []).map((x) => ({ ...x, principle: pr.id })));
  const principles: Principle[] = data.principles.map(({ proficiencies: list = [], themes = [], ...pr }) => ({
    ...pr,
    themes: list.length ? [...new Set(list.flatMap((x) => x.themes))] : themes,
  }));
  const proficiencyFits = (p: Person): ProficiencyFit[] => proficiencies.map((pr) => ({ proficiency: pr, ...fitOf(p, pr.themes) }));
  const principleFits = (p: Person): PrincipleFit[] => {
    const fits = proficiencyFits(p);
    return principles.map((principle) => {
      const own = fits.filter((f) => f.proficiency.principle === principle.id);
      if (!own.length) return { principle, ...fitOf(p, principle.themes) };
      const themes = [...new Set(own.flatMap((f) => f.themes))].sort((a, b) => rankOf(p, a) - rankOf(p, b));
      return { principle, themes, score: own.reduce((s, f) => s + f.score, 0) };
    });
  };
  const principleScores = (p: Person) => Object.fromEntries(principleFits(p).map((f) => [f.principle.id, f.score]));
  const circles = data.circlesOfImpact;
  const mentoring = circles?.circles.find((c) => c.id === circles.mentoring);
  return {
    principles,
    proficiencies,
    proficienciesOf: (id) => proficiencies.filter((x) => x.principle === id),
    proficiencyFits,
    principleFits,
    principleScores,
    strongestPrinciple: (p) => {
      const s = principleScores(p);
      return principles.reduce<Principle | null>((m, pr) => (s[pr.id]! > (m ? s[m.id]! : 0) ? pr : m), null);
    },
    strongestFirst: (scores) => {
      if (principles.length <= SHOWN_FIRST) return { first: principles, rest: [] };
      const score = (pr: Principle) => scores[pr.id] ?? 0;
      const first = principles
        .map((pr, i) => ({ pr, i }))
        .sort((a, b) => score(b.pr) - score(a.pr) || a.i - b.i)
        .slice(0, SHOWN_FIRST)
        .map((x) => x.pr);
      return { first, rest: principles.filter((pr) => !first.includes(pr)) };
    },
    callsOn: (activity) =>
      (data.callsOn?.[activity] ?? []).map((id) => proficiencies.find((x) => x.id === id)).filter((x): x is Proficiency => !!x),
    managerExpectations: data.managerExpectations ?? null,
    performanceConversation: data.performanceConversation ?? null,
    circlesOfImpact: circles && mentoring ? { circles: circles.circles, mentoring } : null,
    supportReferral: data.supportReferral ?? null,
    cultureAndValues: data.cultureAndValues ?? null,
  };
}
