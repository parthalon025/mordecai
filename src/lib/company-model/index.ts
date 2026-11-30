import { weight } from "@/lib/playbook";
import { FIT_TOP } from "@/lib/ranks";
import type { Person } from "@/lib/roster";
import { MICROSOFT } from "@/lib/company-model/microsoft";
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

// The Company model module: one employer's leadership model, read from data shaped like its company
// file, answering every leadership question. Only this module names Principle, Proficiency or circle
// ids; every other module asks it. Proficiency fit reads only Themes ranked in a Crawler's top
// FIT_TOP: a Theme outside a partial Profile is unknown, not weak. Each optional part is null when the
// company file leaves it out.

export type { CircleFocus, CompanyModelData } from "@/lib/company-model/types";

export interface Proficiency extends ProficiencyData {
  /** The Principle it sits under. */
  principle: string;
}

export interface Principle extends Omit<PrincipleData, "proficiencies"> {
  /** Every Theme behind its Proficiencies. */
  themes: string[];
}

export interface ProficiencyFit {
  proficiency: Proficiency;
  /** The Crawler's Themes behind it, strongest first. */
  themes: string[];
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
  /** How strongly a Crawler carries each Principle: the sum of its Proficiency fits, by Principle id. */
  principleScores(p: Person): Record<string, number>;
  /** The Principle a Crawler's Proficiencies add up to most (the earlier one on a tie), or null when none. */
  strongestPrinciple(p: Person): Principle | null;
  /** The Proficiencies an activity in the app calls on, most important first; none when the file doesn't link it. */
  callsOn(activity: string): Proficiency[];
  managerExpectations: ManagerExpectation[] | null;
  performanceConversation: PerformanceConversation | null;
  circlesOfImpact: CirclesOfImpact | null;
  supportReferral: SupportReferral | null;
  cultureAndValues: CultureAndValues | null;
}

const known = (p: Person, theme: string) => {
  const r = p.themes.find((t) => t.theme === theme)?.rank;
  return r && r <= FIT_TOP ? r : undefined;
};

function fitOf(p: Person, pr: Proficiency): ProficiencyFit {
  const hits = pr.themes
    .map((t) => ({ t, r: known(p, t) }))
    .filter((x): x is { t: string; r: number } => !!x.r)
    .sort((a, b) => a.r - b.r);
  return { proficiency: pr, themes: hits.map((h) => h.t), score: hits.reduce((s, h) => s + weight(h.r), 0) };
}

export function companyModel(data: CompanyModelData): CompanyModel {
  const proficiencies = data.principles.flatMap((pr: PrincipleData) => pr.proficiencies.map((x) => ({ ...x, principle: pr.id })));
  const principles = data.principles.map(({ proficiencies: list, ...pr }) => ({ ...pr, themes: [...new Set(list.flatMap((x) => x.themes))] }));
  const proficiencyFits = (p: Person) => proficiencies.map((pr) => fitOf(p, pr));
  const principleScores = (p: Person) => {
    const out = Object.fromEntries(principles.map((pr) => [pr.id, 0]));
    for (const f of proficiencyFits(p)) out[f.proficiency.principle] += f.score;
    return out;
  };
  const circles = data.circlesOfImpact;
  const mentoring = circles?.circles.find((c) => c.id === circles.mentoring);
  return {
    principles,
    proficiencies,
    proficienciesOf: (id) => proficiencies.filter((x) => x.principle === id),
    proficiencyFits,
    principleScores,
    strongestPrinciple: (p) => {
      const s = principleScores(p);
      return principles.reduce<Principle | null>((m, pr) => (s[pr.id]! > (m ? s[m.id]! : 0) ? pr : m), null);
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

/** The Company model the app runs on: Microsoft's, until the company file is read at run time. */
export const COMPANY_MODEL: CompanyModel = companyModel(MICROSOFT);
