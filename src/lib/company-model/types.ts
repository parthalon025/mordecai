// The Company model as a company file holds it: Principles, each with the Proficiencies behind it,
// and the optional parts, each present or left out.

export interface ProficiencyData {
  id: string;
  /** The Proficiency as the company names it. */
  label: string;
  /** What it looks like day to day. */
  how: string;
  /** Themes that tend to carry it. */
  themes: string[];
  /** A stretch for someone who carries it naturally. */
  ask: string;
  /** A Party habit when no one carries it naturally. */
  habit: string;
}

export interface PrincipleData {
  id: string;
  label: string;
  /** How the Manager lights it up when the Party carries it least. */
  light: string;
  /** A stretch for a Crawler who brings it. */
  personAsk: string;
  /** The Manager's weekly self-check question for it. */
  check: string;
  /** Its Proficiencies; none for a flat Principle, which names its own Themes. */
  proficiencies?: ProficiencyData[];
  /** Themes that tend to carry a flat Principle; only when it has no Proficiencies. */
  themes?: string[];
}

/** One of the Manager expectations, with its practices and habits. */
export interface ManagerExpectationData {
  id: string;
  label: string;
  practices: { label: string; how: string }[];
  /** Themes that make it come naturally to a Manager. */
  themes: string[];
  /** A habit for a Manager it doesn't come naturally to. */
  plan: string;
  /** The Manager's weekly self-check question for it. */
  check: string;
}

export interface PerformanceConversationData {
  /** The company's name for the conversation. */
  name: string;
  /** Its name for the weeks before it. */
  season: string;
  seasonWeeks: number;
  /** How many times a year it happens: 1, 2, 3, 4, 6 or 12. */
  perYear: number;
}

/** What Performance conversation prep asks about a circle: their own results, helping others, or building on others' work. */
export type CircleFocus = "own" | "others" | "reuse";

export interface CircleData {
  id: string;
  /** The circle's short name. */
  game: string;
  /** What it means at work. */
  label: string;
  hint: string;
  focus: CircleFocus;
  /** Themes that tend to show up as impact in this circle. */
  themes: string[];
}

export interface CirclesOfImpactData {
  circles: CircleData[];
  /** The id of the circle mentoring always falls into. */
  mentoring: string;
}

export interface SupportReferralData {
  /** The program's name. */
  program: string;
  /** What the Manager says to point someone to it. */
  line: string;
}

export interface CultureAndValuesData {
  /** Decision-check lenses drawn from the culture and values. */
  lenses: { label: string; text: string }[];
  /** The culture the company states, in its own words. */
  culture?: string[];
  /** The values the company states. */
  values?: string[];
}

export interface CompanyModelData {
  principles: PrincipleData[];
  managerExpectations?: ManagerExpectationData[];
  performanceConversation?: PerformanceConversationData;
  circlesOfImpact?: CirclesOfImpactData;
  supportReferral?: SupportReferralData;
  cultureAndValues?: CultureAndValuesData;
  /** Which Proficiencies each activity in the app calls on, most important first, by activity key. */
  callsOn?: Record<string, string[]>;
}
