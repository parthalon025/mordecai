// Shared generators for the view-model suites: many profile shapes (1–34 themes, ties,
// odd names), party sizes 0/1/many, and what can be on file about each person.
import { THEME_DOMAIN, DOMAINS, type Person, type RankedTheme, type Pairing, type Roster } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import { READINESS } from "@/lib/leadership";
import type { Knowledge } from "@/lib/knowledge";
import type { DevelopmentPlan } from "@/lib/development";
import type { PathId } from "@/lib/paths";
import { foreignWords } from "./company";
import { dungeonWords } from "./skin";

export const THEMES = Object.keys(THEME_DOMAIN);
export const SIZES = [0, 1, 2, 3, 5, 8, 16, 40];
export const LENGTHS = [1, 3, 4, 5, 9, 10, 16, 17, 33, 34];
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Anna van der Berg", "D'Angelo", "Ng"];

let fails = 0, checks = 0;
const seenFail = new Set<string>();
export const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seenFail.has(k)) { seenFail.add(k); console.log("✗", what); } } };
export function done(label: string) { console.log(`${label}: checks: ${checks}; failures: ${fails}`); process.exit(fails ? 1 : 0); }

let seed = 2026;
export const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };

export function mk(i: number, len: number, tie = false): Person {
  let order = shuffle(THEMES);
  if (tie && len >= 4) {
    const [d1, d2] = shuffle(DOMAINS);
    const a = order.filter((t) => THEME_DOMAIN[t] === d1).slice(0, 2), b = order.filter((t) => THEME_DOMAIN[t] === d2).slice(0, 2);
    order = [...a, ...b, ...order.filter((t) => !a.includes(t) && !b.includes(t))];
  }
  const themes: RankedTheme[] = order.slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: ["2026-03-01", "yes", ""][i % 3]! };
}

/** A party of `size`, Top 5 only, All 34, or a mix of depths. */
export function party(trial: number, size: number, mix: "top5" | "all34" | "mixed"): Person[] {
  return Array.from({ length: size }, (_, i) => mk(trial * 100 + i, mix === "top5" ? 5 : mix === "all34" ? 34 : LENGTHS[(trial * 7 + i * 13) % LENGTHS.length]!, (trial + i) % 4 === 0));
}

export function pairingsFor(people: Person[], trial: number): Pairing[] {
  if (people.length < 2) return [];
  return [
    { key: "a", names: [people[0]!.name, people[1]!.name], date: ["", "2026-05-01"][trial % 2]!, status: "active", checkIn: "", endedOn: "" },
    { key: "b", names: [people[0]!.name, people[people.length - 1]!.name], date: "", status: "ended", checkIn: "", endedOn: "2026-09-01" },
  ];
}

export const roster = (people: Person[], trial: number): Roster => ({ people, pairingHistory: pairingsFor(people, trial) }) as Roster;

const PATHS: (PathId | null)[] = [null, "specialist", "lead", "guide", "crossroads"];
/** What's on file about someone: nothing, or readiness, path, quest and alliances in turn. */
export function knowledge(p: Person, i: number, pairings: Pairing[]): Knowledge {
  const others = (st: string) => pairings.filter((h) => h.status === st && h.names.includes(p.name)).flatMap((h) => h.names.filter((n) => n !== p.name));
  return {
    person: p,
    depth: p.themes.length >= 34 ? "full" : p.themes.length >= 10 ? "top10" : p.themes.length >= 5 ? "top5" : "partial",
    report: i % 3 === 1 ? { themes: Object.fromEntries(p.themes.slice(0, 5).map((t) => [t.theme, { succeed: `${t.theme} helps you succeed. More.`, blindSpots: [`${t.theme} can overreach. More.`], actions: [], unique: "", thrive: "" }])) } as unknown as Knowledge["report"] : undefined,
    plan: undefined,
    questOverdue: i % 5 === 2,
    readiness: i % 4 === 0 ? null : READINESS[i % READINESS.length]!.id,
    path: PATHS[i % PATHS.length]!,
    followUps: [],
    lastDuel: "",
    lastRecognized: "",
    allies: [...new Set(others("active"))],
    pastAllies: [...new Set(others("ended"))],
  };
}

export function plan(person: string, i: number, extra: Partial<DevelopmentPlan> = {}): DevelopmentPlan {
  const st = (["not-started", "in-progress", "done", "in-progress"] as const)[i % 4]!;
  return { person, goal: i % 5 === 4 ? "" : "Lead the review", leadTheme: i % 3 ? "Strategic" : "", approach: "", partner: "", email: i % 2 ? "a@contoso.com" : "", keyResult: ["", "KR1", "KR2", ""][i % 4]!, calendarEventId: "", calendarFor: "", calendarLink: "", checkIn: i % 4 === 3 ? "2020-01-01" : i % 3 ? "2099-10-25" : "", status: st, updatedAt: i % 2 ? "2026-10-01T00:00:00Z" : "", ...extra };
}

const agreement = /\b1 (crawlers|people|themes|profiles|loadouts|responses|votes|panel votes|others)\b|\b(0|[2-9]|\d\d+) (crawler|person|profile|panel vote) (has|is|was)\b/;
const bad = /undefined|NaN|null|\[object|\s{2,}| ,| \.(?!\.)|\(\s*\)|#99\b|#0\b|\bthemes? 6–[1-5]\b|^\s+$/;
const TEAMWORD = /\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/;
/** Every string in a view ("" means hidden, so it passes): no undefined/NaN/[object, no stray spaces, no "team", plurals agree, no dungeon word under Plain (unless `otherArea`: text another area writes, still to move to the Skin's words). */
export function scan(o: unknown, where: string, opts: { email?: boolean; skip?: string[]; otherArea?: boolean } = {}): void {
  if (typeof o === "string") {
    const s = opts.email ? o.replace(/\n+/g, " ") : o;
    if (!opts.email) ok(!TEAMWORD.test(s), `team wording ${where}: "${s}"`);
    ok(!agreement.test(s), `agreement ${where}: "${s}"`);
    ok(!bad.test(s), `${where}: "${s}"`);
    ok(!foreignWords(s), `another company's model (${foreignWords(s)}) in ${where}: "${s}"`);
    if (!opts.otherArea) ok(!dungeonWords(s, opts.email), `a dungeon word (${dungeonWords(s, opts.email)}) in ${where}: "${s}"`);
    return;
  }
  if (typeof o === "number") return ok(Number.isFinite(o), `${where}: number ${o}`);
  if (o === undefined) return ok(false, `${where}: undefined`);
  if (Array.isArray(o)) return o.forEach((x, i) => scan(x, `${where}[${i}]`, opts));
  if (o instanceof Map || o instanceof Set) return;
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (![...(opts.skip ?? []), "person", "fit", "a", "b", "group", "other", "pa", "pb", "read", "result", "guild", "e"].includes(k)) scan(v, `${where}.${k}`, opts);
}

/** A draft email: its button, title and description are on screen; its subject, note and any file name leave the app. */
export function scanDraft(d: { subject: string; note: string; fileName?: string } & Record<string, unknown>, where: string): void {
  const { subject, note, fileName, ...onScreen } = d;
  scan(onScreen, where);
  scan({ subject, note, ...(fileName === undefined ? {} : { fileName }) }, where, { email: true });
}
