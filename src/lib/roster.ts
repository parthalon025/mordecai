import { readFile } from "@/lib/drive";
import { namesMatch } from "@/lib/names";
import { parseJsonPayload } from "@/lib/payload";

export { parseJsonPayload, payloadText } from "@/lib/payload";
import { cn } from "@/lib/utils";
import { isNatural } from "@/lib/ranks";
import { fromSkin, labelWord } from "@/lib/skin";

// Gestalt (the Copilot Studio agent) keeps the team roster in this OneDrive
// file, per its "persist-team-roster" skill. The app reads and writes the
// same file so the agent and the app always share one roster.
export const ROSTER_PATH = "/Team Strengths Tracker/roster.json";

export type Domain =
  | "Strategic Thinking"
  | "Relationship Building"
  | "Influencing"
  | "Executing";

export const DOMAINS: Domain[] = [
  "Strategic Thinking",
  "Executing",
  "Relationship Building",
  "Influencing",
];

// Gallup's 34 themes grouped by domain (same mapping the agent uses).
export const DOMAIN_THEMES: Record<Domain, string[]> = {
  "Strategic Thinking": ["Analytical", "Context", "Futuristic", "Ideation", "Input", "Intellection", "Learner", "Strategic"],
  Executing: ["Achiever", "Arranger", "Belief", "Consistency", "Deliberative", "Discipline", "Focus", "Responsibility", "Restorative"],
  "Relationship Building": ["Adaptability", "Connectedness", "Developer", "Empathy", "Harmony", "Includer", "Individualization", "Positivity", "Relator"],
  Influencing: ["Activator", "Command", "Communication", "Competition", "Maximizer", "Self-Assurance", "Significance", "Woo"],
};

export const THEME_DOMAIN: Record<string, Domain> = Object.fromEntries(
  DOMAINS.flatMap((d) => DOMAIN_THEMES[d].map((t) => [t, d] as const)),
);

// Complete literal class names per domain (Gallup's conventional domain colors).
export const DOMAIN_STYLE: Record<
  Domain,
  { solid: string; soft: string; dot: string; text: string; short: string }
> = {
  "Strategic Thinking": {
    solid: "bg-emerald-700 text-white",
    soft: "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100",
    dot: "bg-emerald-700 dark:bg-emerald-500",
    text: "text-emerald-800 dark:text-emerald-300",
    short: "Strategic",
  },
  Executing: {
    solid: "bg-purple-700 text-white",
    soft: "bg-purple-100 text-purple-950 dark:bg-purple-950 dark:text-purple-100",
    dot: "bg-purple-700 dark:bg-purple-500",
    text: "text-purple-800 dark:text-purple-300",
    short: "Executing",
  },
  "Relationship Building": {
    solid: "bg-sky-700 text-white",
    soft: "bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-100",
    dot: "bg-sky-700 dark:bg-sky-500",
    text: "text-sky-800 dark:text-sky-300",
    short: "Relationship",
  },
  Influencing: {
    solid: "bg-orange-700 text-white",
    soft: "bg-orange-100 text-orange-950 dark:bg-orange-950 dark:text-orange-100",
    dot: "bg-orange-700 dark:bg-orange-500",
    text: "text-orange-800 dark:text-orange-300",
    short: "Influencing",
  },
};

// Literal colors for SVG marks and email/PDF output, where CSS classes do not
// apply. `strong` = Tailwind -700 (white text passes), `bright` = -400 for
// marks on the dark stage.
export const DOMAIN_HEX: Record<Domain, { strong: string; bright: string }> = {
  "Strategic Thinking": { strong: "#047857", bright: "#34d399" },
  Executing: { strong: "#7e22ce", bright: "#c084fc" },
  "Relationship Building": { strong: "#0369a1", bright: "#38bdf8" },
  Influencing: { strong: "#c2410c", bright: "#fb923c" },
};

export interface RankedTheme {
  rank: number;
  theme: string;
  domain: Domain;
}

/**
 * Who a Crawler is, as the roster keeps it next to their name. Only Entra ID is a source today (ADR 0015); the stored shape names its
 * source, so another can be added later without changing Entra-sourced entries.
 * - `entra`: their Entra ID (the directory's ID for them) and sign-in address, stored as {"source": "entra-id", "id", "mail"}.
 * - `elsewhere`: an identity from a source this build doesn't know. It is kept exactly as written and never matched to Entra ID.
 */
export type Identity = { kind: "entra"; id: string; mail: string } | { kind: "elsewhere"; source: string };

/** The saved id of the Entra ID source in the roster file. */
export const ENTRA_SOURCE = "entra-id";

/** An Entra identity as the roster file stores it. */
export interface StoredIdentity {
  source: typeof ENTRA_SOURCE;
  id: string;
  mail: string;
}

export const storedIdentity = (person: { id: string; mail: string }): StoredIdentity => ({ source: ENTRA_SOURCE, id: person.id, mail: person.mail });

/** A saved entry's identity: none (absent, not an object, or an entra-id one missing its id or address), Entra, or another source's. */
export function readIdentity(raw: unknown): Identity | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  if (o.source === ENTRA_SOURCE) {
    const id = text(o.id);
    const mail = text(o.mail);
    return id && mail ? { kind: "entra", id, mail } : undefined;
  }
  const source = text(o.source);
  return source ? { kind: "elsewhere", source } : undefined;
}

/** A Crawler's stored Entra ID and sign-in address, when they are linked to Entra ID. */
export const entraOf = (p: { identity?: Identity }): { id: string; mail: string } | undefined =>
  p.identity?.kind === "entra" ? { id: p.identity.id, mail: p.identity.mail } : undefined;

export interface Person {
  name: string;
  /** Who they are in Entra ID (or elsewhere); absent while they aren't linked. */
  identity?: Identity;
  themes: RankedTheme[];
  dominantDomains: Domain[];
  /** Date the person agreed to share their results with the team, or "". */
  consentDate: string;
}

export type AllianceStatus = "active" | "ended";

export interface Pairing {
  key: string;
  names: string[];
  date?: string;
  note?: string;
  status: AllianceStatus;
  checkIn: string;
  endedOn: string;
}

export interface Roster {
  people: Person[];
  pairingHistory: Pairing[];
}

function isDomain(v: unknown): v is Domain {
  return typeof v === "string" && (DOMAINS as string[]).includes(v);
}

function normalizePerson(p: unknown): Person | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.name !== "string" || !Array.isArray(o.themes)) return null;
  const themes: RankedTheme[] = [];
  o.themes.forEach((t, i) => {
    if (typeof t === "string") {
      const d = THEME_DOMAIN[t];
      if (d) themes.push({ rank: i + 1, theme: t, domain: d });
      return;
    }
    if (!t || typeof t !== "object") return;
    const r = t as Record<string, unknown>;
    if (typeof r.theme !== "string") return;
    const domain = isDomain(r.domain) ? r.domain : THEME_DOMAIN[r.theme];
    if (!domain) return;
    themes.push({ rank: typeof r.rank === "number" ? r.rank : i + 1, theme: r.theme, domain });
  });
  themes.sort((a, b) => a.rank - b.rank);
  const best = (d: Domain) => themes.find((t) => t.domain === d)?.rank ?? 99;
  // Tied domains are ordered by their best-ranked theme, so the signature theme picks the lead.
  const dd = (
    Array.isArray(o.dominantDomains)
      ? o.dominantDomains.filter(isDomain)
      : isDomain(o.dominantDomain)
        ? [o.dominantDomain]
        : []
  ).sort((a, b) => best(a) - best(b));
  const identity = readIdentity(o.identity);
  return {
    name: o.name,
    ...(identity ? { identity } : {}),
    themes,
    dominantDomains: dd,
    // Gestalt may record consent as a date or as true.
    consentDate: typeof o.sharedWithConsent === "string" ? o.sharedWithConsent : o.sharedWithConsent === true ? "yes" : "",
  };
}

/** The names one saved Alliance entry holds, under any of the field names Gestalt has used for them. */
export function allianceNames(entry: unknown): string[] {
  if (!entry || typeof entry !== "object") return [];
  const o = entry as Record<string, unknown>;
  const names: string[] = [];
  for (const k of ["names", "pair", "people", "members"]) {
    const v = o[k];
    if (Array.isArray(v)) v.forEach((n) => typeof n === "string" && names.push(n));
  }
  for (const k of ["person1", "person2", "personA", "personB", "a", "b"]) {
    if (typeof o[k] === "string") names.push(o[k] as string);
  }
  return names;
}

function normalizePairing(p: unknown, i: number): Pairing | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  const names = allianceNames(o);
  if (names.length === 0) return null;
  const date = ["date", "suggestedOn", "suggestedDate", "createdOn"]
    .map((k) => o[k])
    .find((v): v is string => typeof v === "string");
  const note = ["reason", "why", "note", "notes"]
    .map((k) => o[k])
    .find((v): v is string => typeof v === "string");
  const status: AllianceStatus = o.status === "ended" ? "ended" : "active";
  const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  return { key: `${i}-${names.join("|")}`, names, date, note, status, checkIn: iso(o.checkIn), endedOn: iso(o.endedOn) };
}

/** The roster file's entries as saved, every one: the app's reader skips a Profile Gestalt wrote without themes yet. Throws when it can't be read. */
export async function readRosterFile(): Promise<{ people: unknown[]; pairingHistory: unknown[] }> {
  const result = await readFile(ROSTER_PATH);
  if (!result.success) {
    const status = result.error && typeof result.error === "object" ? (result.error as { status?: unknown }).status : undefined;
    // A new manager has no roster file yet: that's an empty party, not an error.
    if (status === 404) return { people: [], pairingHistory: [] };
    console.warn("roster read failed", result.error);
    throw result.error;
  }
  let obj: Record<string, unknown>;
  try {
    obj = parseJsonPayload(result.data) as Record<string, unknown>;
  } catch (err) {
    console.error("roster parse failed", (err as Error).message);
    throw new Error("The roster file could not be read.");
  }
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.people)) {
    console.error("roster has no people array", typeof result.data);
    throw new Error("The roster file is not in the expected format.");
  }
  return { people: obj.people, pairingHistory: Array.isArray(obj.pairingHistory) ? obj.pairingHistory : [] };
}

const nameOf = (entry: unknown): unknown => (entry && typeof entry === "object" ? (entry as Record<string, unknown>).name : undefined);

/** Who the roster file names, every entry read: each Profile's name, themes or not (everyone still on the roster), and the names in its Alliances. */
export async function rosterNames(): Promise<{ people: string[]; alliances: string[] }> {
  const file = await readRosterFile();
  return { people: file.people.map(nameOf).filter((n): n is string => typeof n === "string" && !!n.trim()), alliances: file.pairingHistory.flatMap(allianceNames) };
}

/** Remove (ADR 0013): how many Profiles and Alliances (ended ones too) in the roster file name these people, every entry read: what removeFromRoster takes. */
export async function rosterNaming(names: readonly string[]): Promise<{ profiles: number; alliances: number }> {
  const file = await readRosterFile();
  const leaving = (n: unknown) => names.some((x) => namesMatch(x, n));
  return { profiles: file.people.filter((p) => leaving(nameOf(p))).length, alliances: file.pairingHistory.filter((a) => allianceNames(a).some(leaving)).length };
}

export async function fetchRoster(): Promise<Roster> {
  const file = await readRosterFile();
  return {
    people: file.people.map(normalizePerson).filter((p): p is Person => p !== null),
    pairingHistory: file.pairingHistory.map(normalizePairing).filter((p): p is Pairing => p !== null),
  };
}

export function domainCounts(themes: RankedTheme[], topN: number): Record<Domain, number> {
  const c: Record<Domain, number> = {
    "Strategic Thinking": 0,
    Executing: 0,
    "Relationship Building": 0,
    Influencing: 0,
  };
  themes.filter((t) => t.rank <= topN).forEach((t) => (c[t.domain] += 1));
  return c;
}

export type Band = "top5" | "top10" | "middle" | "lesser" | "none";

export function bandOf(rank: number | undefined): Band {
  if (rank === undefined) return "none";
  if (isNatural(rank)) return "top5";
  if (rank <= 10) return "top10";
  if (rank <= 24) return "middle";
  return "lesser";
}

// Cell styling per rank band; top bands carry the domain color.
export function cellClass(band: Band, domain: Domain): string {
  switch (band) {
    case "top5":
      return cn(DOMAIN_STYLE[domain].solid, "font-semibold");
    case "top10":
      return cn(DOMAIN_STYLE[domain].soft, "font-semibold");
    case "middle":
      return "bg-muted text-foreground";
    case "lesser":
      return "bg-background text-foreground border border-dashed border-border";
    default:
      return "bg-background text-foreground border border-border";
  }
}

/** Each rank band's label; the Top 5 band says the Skin's Top 5 word. */
export const BAND_LABEL: Record<Band, string> = fromSkin(() => ({
  top5: labelWord("top5"),
  top10: "6–10",
  middle: "11–24",
  lesser: "25–34",
  none: "Not reported",
}));

/** True when the profile has fewer than all 34 themes (for example, a Top 5 report). */
export function isPartialProfile(p: Person): boolean {
  return p.themes.length < 34;
}

export function personHref(name: string): string {
  return `/people/${encodeURIComponent(name)}`;
}

export function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
