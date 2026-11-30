import { COMPANY_MODEL, fromModel, type Proficiency } from "@/lib/company-model";
import { FIT_TOP } from "@/lib/ranks";
import type { Person } from "@/lib/roster";
import { countWord, listOf } from "@/lib/text";

// Where CliftonStrengths meets the company's leadership principles. Each practice
// (Proficiency) behind a principle is matched to the themes that tend to carry it,
// so every crawler's strengths read as the ways they already lead, with or without
// a title. The Company model owns the practices and how a crawler fits them; this
// module ranks and words those fits. Only themes on file in someone's top 10 count;
// themes outside a partial report are unknown, not weak.

export type Practice = Proficiency;

export const PRACTICES: Practice[] = fromModel((m) => m.proficiencies);

export const practicesOf = (principle: string) => COMPANY_MODEL.proficienciesOf(principle);

/** One color per principle, in the company's order, shared by the party bar and every practice chip. */
const DOTS = ["bg-emerald-500", "bg-amber-500", "bg-violet-500", "bg-sky-500", "bg-rose-500", "bg-lime-500"];
export const PRINCIPLE_DOT: Record<string, string> = fromModel((m) => Object.fromEntries(m.principles.map((p, i) => [p.id, DOTS[i % DOTS.length]!])));

/* ---------- Principles in a sentence ---------- */

/** Up to this many Principles are named in a sentence; more are counted instead. */
const NAMED_MAX = 5;
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Every Principle by name, lower-cased ("create clarity, generate energy and deliver success"), or null when there are too many to name in one sentence. */
export function principleNames(conj: "and" | "or" = "and"): string | null {
  const all = COMPANY_MODEL.principles;
  return all.length <= NAMED_MAX ? listOf(all.map((p) => lowerFirst(p.label)), conj) : null;
}

/** How many Principles the company has besides one, in words ("two"), or "" when it has only one. */
export function otherPrinciplesCount(): string {
  const others = COMPANY_MODEL.principles.length - 1;
  return others > 0 ? countWord(others) : "";
}

/* ---------- Manager expectations: what people managers add ---------- */

export const MANAGER_PRACTICES: Record<string, { label: string; how: string }[]> = fromModel((m) =>
  Object.fromEntries((m.managerExpectations ?? []).map((x) => [x.id, x.practices])),
);

/* ---------- Reading strengths as practices ---------- */

const known = (p: Person, theme: string) => {
  const r = p.themes.find((t) => t.theme === theme)?.rank;
  return r && r <= FIT_TOP ? r : undefined;
};

export interface PracticeFit {
  practice: Practice;
  /** The person's themes behind it, strongest first. */
  themes: string[];
  score: number;
}

/** Every practice with how strongly this person's known top 10 carries it. */
export function practiceFits(p: Person): PracticeFit[] {
  return COMPANY_MODEL.proficiencyFits(p).map(({ proficiency, themes, score }) => ({ practice: proficiency, themes, score }));
}

/** The practices a person most naturally carries, from the themes on file. */
export function naturalPractices(p: Person, max = 3): PracticeFit[] {
  const best = (f: PracticeFit) => known(p, f.themes[0] ?? "") ?? 99;
  return practiceFits(p)
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score || best(a) - best(b) || PRACTICES.indexOf(a.practice) - PRACTICES.indexOf(b.practice))
    .slice(0, max);
}

/** One way a Crawler leads: a Proficiency, or a flat Principle (one with no Proficiencies) as itself. */
export interface LeadFit {
  id: string;
  label: string;
  /** What it looks like day to day; for a flat Principle, its weekly self-check question. */
  how: string;
  /** The Principle it sits under (a flat Principle's own id). */
  principle: string;
  /** The Crawler's Themes behind it, strongest first. */
  themes: string[];
  score: number;
}

/** Every way to lead, in the company file's order, with how strongly this Crawler's known top 10 carries it. */
function leadFits(p: Person): LeadFit[] {
  const prof = COMPANY_MODEL.proficiencyFits(p);
  return COMPANY_MODEL.principleFits(p).flatMap((pf) => {
    const own = prof.filter((f) => f.proficiency.principle === pf.principle.id);
    if (!own.length) return [{ id: pf.principle.id, label: pf.principle.label, how: pf.principle.check, principle: pf.principle.id, themes: pf.themes, score: pf.score }];
    return own.map(({ proficiency: x, themes, score }) => ({ id: x.id, label: x.label, how: x.how, principle: x.principle, themes, score }));
  });
}

/** The ways a Crawler most naturally leads, a flat Principle counting as one, from the themes on file. */
export function naturalLeadership(p: Person, max = 3): LeadFit[] {
  const best = (f: LeadFit) => known(p, f.themes[0] ?? "") ?? 99;
  return leadFits(p)
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.score > 0)
    .sort((a, b) => b.f.score - a.f.score || best(a.f) - best(b.f) || a.i - b.i)
    .slice(0, max)
    .map(({ f }) => f);
}

export interface PartyPractice {
  practice: Practice;
  carriers: { person: Person; themes: string[] }[];
}

/** For each practice, the crawlers who carry it naturally, strongest first. */
export function partyPractices(people: Person[]): PartyPractice[] {
  const fits = people.map((person) => ({ person, fits: practiceFits(person) }));
  return PRACTICES.map((pr, i) => ({
    practice: pr,
    carriers: fits
      .map(({ person, fits: f }) => ({ person, themes: f[i]!.themes, score: f[i]!.score }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name))
      .map(({ person, themes }) => ({ person, themes })),
  }));
}

/** "Synthesize the complex (Analytical, Input)". */
export function practiceWithThemes(f: { practice: { label: string }; themes: string[] }, max = 2): string {
  const t = f.themes.slice(0, max);
  return t.length ? `${f.practice.label} (${t.join(", ")})` : f.practice.label;
}

/** A way to lead with the Crawler's Themes behind it: "Speak plainly (Command, Self-Assurance)". */
export const leadWithThemes = (f: LeadFit, max = 2) => practiceWithThemes({ practice: f, themes: f.themes }, max);
