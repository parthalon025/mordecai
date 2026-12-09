import { nameKey, namesMatch } from "@/lib/names";
import { mutateJson, readJson } from "@/lib/drive";
import { parseFocusSetting } from "@/lib/focus-mode";
import { parseBossSettings, type BossSettings } from "@/lib/boss-store";
import type { ThemeSections } from "@/lib/report-sections";
import type { TeamStage } from "@/lib/coaching";

// Personal report text lives apart from Gestalt's roster so the agent's roster
// stays lean. Only saved for people whose consent was recorded.
const INSIGHTS_PATH = "/Team Strengths Tracker/report-insights.json";
export const SETTINGS_PATH = "/Team Strengths Tracker/team-settings.json";

export interface PersonInsights {
  name: string;
  source: string;
  importedOn: string;
  themes: Record<string, ThemeSections>;
}

interface InsightsFile {
  version: 1;
  people: Record<string, PersonInsights>;
}

const EMPTY: InsightsFile = { version: 1, people: {} };
const key = nameKey;

/** Two saved entries for one person (their keys differed only in spacing or case): the newer import's fields win, and both keep their themes. */
const mergeInsights = (a: PersonInsights, b: PersonInsights): PersonInsights => {
  const [older, newer] = (b.importedOn ?? "") > (a.importedOn ?? "") ? [a, b] : [b, a];
  return { ...older, ...newer, themes: { ...older.themes, ...newer.themes } };
};

/** Reads a saved file whole: every entry is re-keyed through nameKey, so a file saved under an older key (a double inner space) still finds its person. */
export function normalizeInsights(raw: unknown): InsightsFile {
  const o = raw as Partial<InsightsFile> | null;
  if (!o || typeof o !== "object" || !o.people || typeof o.people !== "object") return EMPTY;
  const people: Record<string, PersonInsights> = {};
  for (const [k, v] of Object.entries(o.people)) {
    if (!v || typeof v !== "object") continue;
    const nk = key(k);
    people[nk] = nk in people ? mergeInsights(people[nk]!, v) : v;
  }
  return { version: 1, people };
}
const normalize = normalizeInsights;

export async function fetchInsights(): Promise<Record<string, PersonInsights>> {
  return normalize(await readJson<unknown>(INSIGHTS_PATH, EMPTY)).people;
}

export function insightsFor(all: Record<string, PersonInsights> | undefined, name: string): PersonInsights | undefined {
  return all?.[key(name)];
}

export function saveInsights(p: PersonInsights): Promise<void> {
  return mutateJson<unknown>(INSIGHTS_PATH, EMPTY, (cur) => {
    const f = normalize(cur);
    return { ...f, people: { ...f.people, [key(p.name)]: p } };
  });
}

/** Remove (ADR 0013): how many report text entries name these people, under their key or in their name field. What removeInsights takes. */
export async function insightsNaming(names: readonly string[]): Promise<number> {
  const is = (n: unknown) => names.some((x) => namesMatch(x, n));
  return Object.entries(await fetchInsights()).filter(([k, p]) => is(k) || is(p.name)).length;
}

/** Their report text goes: the entry kept under their name, and any other entry whose name field is theirs. */
export function removeInsights(name: string): Promise<void> {
  return mutateJson<unknown>(INSIGHTS_PATH, EMPTY, (cur) => {
    const f = normalize(cur);
    const people = Object.fromEntries(Object.entries(f.people).filter(([k, p]) => !namesMatch(k, name) && !namesMatch(p.name, name)));
    return { ...f, people };
  });
}

/* ---------- Party settings ---------- */

export interface TeamSettings {
  stage: TeamStage | "";
  /** Date the manager finished or skipped the first-time walkthrough, or "". */
  introCompleted: string;
  /** Whose people count as the party: direct reports only, or everyone under you. */
  reach: "reports" | "org";
  /** Before version numbers: the last release name whose "What's new" was seen. Read only. */
  seenRelease: string;
  /** The last app version whose "What's new" the manager has seen (MAJOR.MINOR.PATCH), or "". */
  seenVersion: string;
  /** The version they had before their latest update, and the day they saw it, for "New" tags. */
  updatedFrom: string;
  updatedOn: string;
  /** Your next Connect date (yyyy-MM-dd), or "". */
  connectDate: string;
  /** Your last Connect date (yyyy-MM-dd), or "": the start of this Connect period. */
  lastConnectDate: string;
  /** Your weekly self-check: ISO week ("2026-W43") → the checks you ticked. */
  selfChecks: Record<string, string[]>;
  /** Boss Rooms: vote source, template link, role pack, shared Bestiary list and thresholds. */
  boss: BossSettings;
  /** Focus mode: other sections fade while one is open. On unless turned off. */
  focusMode: boolean;
}

export async function fetchTeamSettings(): Promise<TeamSettings> {
  const raw = await readJson<Partial<TeamSettings>>(SETTINGS_PATH, {});
  const stage = ["forming", "storming", "norming", "performing"].includes(String(raw.stage)) ? (raw.stage as TeamStage) : "";
  const introCompleted = typeof raw.introCompleted === "string" ? raw.introCompleted : "";
  const reach = raw.reach === "org" ? "org" : "reports";
  const seenRelease = typeof raw.seenRelease === "string" ? raw.seenRelease : "";
  const ver = (v: unknown) => (typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v) ? v : "");
  const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const selfChecks: Record<string, string[]> = {};
  if (raw.selfChecks && typeof raw.selfChecks === "object")
    for (const [week, v] of Object.entries(raw.selfChecks as Record<string, unknown>))
      if (/^\d{4}-W\d{2}$/.test(week) && Array.isArray(v)) selfChecks[week] = v.filter((x): x is string => typeof x === "string");
  return {
    stage,
    introCompleted,
    reach,
    seenRelease,
    seenVersion: ver(raw.seenVersion),
    updatedFrom: ver(raw.updatedFrom),
    updatedOn: day(raw.updatedOn),
    connectDate: day(raw.connectDate),
    lastConnectDate: day(raw.lastConnectDate),
    selfChecks,
    boss: parseBossSettings((raw as Record<string, unknown>).boss),
    focusMode: parseFocusSetting(raw.focusMode),
  };
}

export function saveTeamSettings(patch: Partial<TeamSettings>): Promise<void> {
  return mutateJson<Record<string, unknown>>(SETTINGS_PATH, {}, (cur) => ({ ...cur, ...patch }));
}
