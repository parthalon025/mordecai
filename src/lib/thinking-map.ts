import { DOMAINS, THEME_DOMAIN, type Domain } from "@/lib/roster";
import { counterWindows, demandWindow, domainShares, points, ranked, roomLoadouts, shift, themeFrom, vote1Window } from "@/lib/boss-engine";
import { readableBands, BLIND_SPOT_MIN_VOTERS, certaintyMedian, DEFAULT_THRESHOLDS, EARLY_READ_SESSIONS, earlyRead, paceBand, QUICK_RATIO, SLOW_RATIO, SURE_MAX, validSure, type Pace } from "@/lib/party-stats";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { REASON_TAGS, savedWhy } from "@/lib/boss-why";
import type { CountedLoadout, Pressure, RoomCategory, Session } from "@/lib/boss-types";
import { lowerWord, midWord, termCount } from "@/lib/skin";

// The thinking map: how a Crawler, or the Party, reads situations per Problem set.
// Plain statements with a count and a time window, never traits or scores.
// Private to the manager: hidden in Presenting mode, never in PDFs, emails or Gestalt files.

export const EARLY_READ_AT = EARLY_READ_SESSIONS;
export const BLIND_SPOT_VOTERS = BLIND_SPOT_MIN_VOTERS;
export const FEW_VOTES = DEFAULT_THRESHOLDS.minVoters;
export { QUICK_RATIO, SLOW_RATIO, type Pace };

export type PatternLevel = { kind: "all" } | { kind: "pressure"; pressure: Pressure } | { kind: "category"; category: RoomCategory };

export interface ProblemSetMap {
  key: string;
  level: PatternLevel["kind"];
  /** Plural room phrase used in statements, such as "conflict rooms". */
  label: string;
  sessions: number;
  /** Fewer than three Sessions at this level. */
  earlyRead: boolean;
  statements: string[];
  /** Saved why text (Crawler map only); empty once the manager deletes it. */
  quotes: string[];
}

const PRESSURE_ROOMS: Record<Pressure, string> = {
  time: "time-pressure rooms",
  ambiguity: "ambiguous rooms",
  conflict: "conflict rooms",
  resources: "tight-resource rooms",
  failure: "setback rooms",
  opportunity: "opportunity rooms",
  ethics: "ethics rooms",
  change: "change rooms",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const month = (d: string): { m: string; y: string } | null => {
  const x = /^(\d{4})-(\d{2})/.exec(d ?? "");
  const i = x ? Number(x[2]) - 1 : -1;
  return x && i >= 0 && i < 12 ? { m: MONTHS[i], y: x[1] } : null;
};

/** "Oct 2026", "Aug to Oct 2026" or "Dec 2025 to Jan 2026"; "" when dates are missing. */
export function timeWindow(dates: string[]): string {
  const ds = dates.filter((d) => month(d)).sort();
  if (!ds.length) return "";
  const a = month(ds[0])!;
  const b = month(ds[ds.length - 1])!;
  if (a.m === b.m && a.y === b.y) return `${a.m} ${a.y}`;
  return a.y === b.y ? `${a.m} to ${b.m} ${b.y}` : `${a.m} ${a.y} to ${b.m} ${b.y}`;
}

const lead = (n: number, label: string, dates: string[]) => {
  const w = timeWindow(dates);
  return `In the last ${n === 1 ? "" : `${n} `}${n === 1 ? label.replace(/rooms$/, "room") : label}${w ? ` (${w})` : ""}`;
};

const done = (s: Session) => !!s.revealedAt || s.status === "closed";
const counted = (l: CountedLoadout) => !l.flags.panel && !l.flags.guest && !l.flags.manager;

/** Pattern levels with Sessions, in order: all rooms, then each pressure, then each category (C6). */
export function patternLevels(sessions: Session[]): { key: string; level: PatternLevel; label: string; sessions: Session[] }[] {
  const out: { key: string; level: PatternLevel; label: string; sessions: Session[] }[] = [];
  if (!sessions.length) return out;
  out.push({ key: "all", level: { kind: "all" }, label: "rooms", sessions });
  const pressures = Object.keys(PRESSURE_ROOMS) as Pressure[];
  for (const p of pressures) {
    const list = sessions.filter((s) => (s.room.pressures ?? []).includes(p));
    if (list.length) out.push({ key: `pressure:${p}`, level: { kind: "pressure", pressure: p }, label: PRESSURE_ROOMS[p], sessions: list });
  }
  for (const c of Object.keys(CATEGORY_LABEL) as RoomCategory[]) {
    const list = sessions.filter((s) => s.room.category === c);
    if (list.length) out.push({ key: `category:${c}`, level: { kind: "category", category: c }, label: `${CATEGORY_LABEL[c].toLowerCase()} rooms`, sessions: list });
  }
  return out;
}

const tally = <K extends string>(items: K[]): [K, number][] => {
  const m = new Map<K, number>();
  for (const k of items) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
const firstDomain = (l: { picks: string[] }) => THEME_DOMAIN[l.picks[0]];
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const sameSet = (a: string[], b: string[]) => a.join("|") === b.join("|");

/** The Domain whose share rose most from one set of picks to another, or null when none rose. */
function movedToward(from: { picks: string[] }[], to: { picks: string[] }[]): Domain | null {
  if (!from.length || !to.length) return null;
  const a = domainShares(points(from));
  const b = domainShares(points(to));
  let best: Domain | null = null;
  let rise = 0.0001;
  for (const d of DOMAINS) {
    const r = (b[d] ?? 0) - (a[d] ?? 0);
    if (Number.isFinite(r) && r > rise) [best, rise] = [d, r];
  }
  return best;
}

const tagList = (s: Session, refs: string[]) => refs.flatMap((r) => (s.reasons?.[r]?.tags ?? []).filter((t) => t !== "untagged" && (REASON_TAGS as readonly string[]).includes(t)));

interface Mine {
  s: Session;
  v1: CountedLoadout | null;
  v2: CountedLoadout;
  counters: CountedLoadout[];
  party1: CountedLoadout[];
}

function mineIn(voter: string, s: Session): Mine | null {
  const w2 = demandWindow(s);
  if (!w2 || !done(s)) return null;
  const v2 = s.loadouts.find((l) => l.window === w2 && l.voter === voter && counted(l));
  if (!v2) return null;
  const w1 = vote1Window(s);
  const v1 = (w1 && s.loadouts.find((l) => l.window === w1 && l.voter === voter && counted(l))) || null;
  const cw = counterWindows(s);
  return { s, v1, v2, counters: s.loadouts.filter((l) => cw.includes(l.window) && l.voter === voter && counted(l)), party1: w1 ? s.loadouts.filter((l) => l.window === w1 && counted(l)) : [] };
}

function crawlerStatements(name: string, ms: Mine[], label: string): string[] {
  const n = ms.length;
  const head = lead(n, label, ms.map((m) => m.s.date));
  const out: string[] = [];
  const both = ms.filter((m) => m.v1);
  if (both.length) {
    const kept = both.filter((m) => sameSet(m.v1!.picks, m.v2.picks)).length;
    const d1 = tally(both.map((m) => firstDomain(m.v1!)).filter(Boolean) as Domain[])[0]?.[0];
    const d2 = tally(both.map((m) => firstDomain(m.v2)).filter(Boolean) as Domain[])[0]?.[0];
    if (kept * 2 >= both.length) out.push(`${head}, ${name} kept their ${midWord("firstRead")} in ${kept} of ${both.length}.`);
    if (d1 && d2) out.push(d1 === d2 ? `${head}, ${name}'s ${midWord("firstRead")} and ${midWord("settledView")} both led with ${d1}.` : `${head}, ${name}'s ${midWord("firstRead")} led with ${d1}; the ${midWord("settledView")} led with ${d2}.`);
    const changed = both.length - kept;
    if (changed > 0) out.push(`${head}, ${name} changed picks after the discussion in ${changed} of ${both.length}.`);
  }
  const asked = ms.filter((m) => m.v1 && m.v1.next !== undefined);
  const next = asked.map((m) => m.v1!.next).filter((d): d is Domain => !!d && DOMAINS.includes(d));
  if (next.length) {
    const [d, k] = tally(next)[0];
    out.push(`${head}, ${name} expected the situation to test ${d} next in ${k} of ${asked.length}.`);
  }
  const sure = validSure(ms.map((m) => m.v1?.sure));
  if (sure.length) out.push(`${head}, ${name} said how sure they were ${sure.length} ${sure.length === 1 ? "time" : "times"}: median ${certaintyMedian(sure)} of ${SURE_MAX}.`);
  const act = ms.map((m) => (m.v2.most ? m.s.room.approaches.find((a) => a.id === m.v2.most)?.domain : undefined)).filter((d): d is Domain => !!d);
  if (act.length) {
    const [d, k] = tally(act)[0];
    out.push(`${head}, ${name} chose a ${d} approach as most like them in ${k} of ${act.length}.`);
  }
  const raids = ms.filter((m) => m.counters.length);
  if (raids.length) {
    const d = movedToward(raids.map((m) => m.v2), raids.flatMap((m) => m.counters));
    out.push(d ? `${head}, under pressure ${name} reached for ${d} more than in their first picks (${termCount(raids.length, "raid")}).` : `${head}, under pressure ${name} kept a similar mix of picks (${termCount(raids.length, "raid")}).`);
  }
  const paces = ms.map((m) => (m.v1 && typeof m.v1.seconds === "number" ? paceBand(m.v1.seconds, m.party1.map((l) => l.seconds ?? NaN)) : null)).filter((p): p is Pace => !!p);
  if (paces.length) {
    const [p, k] = tally(paces)[0];
    out.push(`${head}, ${name} voted at a ${p} pace in ${k} of ${paces.length}, compared with the ${midWord("party")}.`);
  }
  const lines = ms.map((m) => tagList(m.s, [m.v1?.ref, m.v2.ref, ...m.counters.map((c) => c.ref)].filter((r): r is string => !!r)));
  const withTags = lines.filter((t) => t.length).length;
  if (withTags) {
    const top = tally(lines.flatMap((t) => [...new Set(t)])).slice(0, 2).map(([t]) => t);
    out.push(`${head}, ${name} gave reasons about ${and(top)} (${withTags} of ${n} with tagged why lines).`);
  }
  return out;
}

/** One Crawler's thinking map, per pattern level. `voter` is their sign-in address; `name` is how statements name them. */
export function crawlerMap(voter: string, name: string, sessions: Session[]): ProblemSetMap[] {
  const v = (voter ?? "").toLowerCase();
  const who = (name ?? "").trim() || `This ${midWord("crawler")}`;
  if (!v) return [];
  const mine = new Map<string, Mine>();
  for (const s of sessions) {
    const m = mineIn(v, s);
    if (m) mine.set(s.id, m);
  }
  const sorted = (list: Session[]) => list.map((s) => mine.get(s.id)!).sort((a, b) => b.s.date.localeCompare(a.s.date));
  return patternLevels(sessions.filter((s) => mine.has(s.id))).map((g) => {
    const ms = sorted(g.sessions);
    const quotes = ms.flatMap((m) => [m.v1?.ref, m.v2.ref, ...m.counters.map((c) => c.ref)].map((r) => (r ? savedWhy(m.s, r) : undefined)).filter((q): q is string => !!q && !!q.trim()));
    return { key: g.key, level: g.level.kind, label: g.label, sessions: ms.length, earlyRead: earlyRead(ms.length), statements: crawlerStatements(who, ms, g.label), quotes: [...new Set(quotes)] };
  });
}

interface PartyRoom {
  s: Session;
  v1: CountedLoadout[];
  v2: CountedLoadout[];
  counters: CountedLoadout[];
}

function partyRoom(s: Session): PartyRoom | null {
  const w2 = demandWindow(s);
  if (!w2 || !done(s)) return null;
  const v2 = roomLoadouts(s.loadouts, w2, s.settings.excludeManager).filter(counted);
  if (!v2.length) return null;
  const w1 = vote1Window(s);
  const cw = counterWindows(s);
  return { s, v2, v1: w1 ? s.loadouts.filter((l) => l.window === w1 && counted(l)) : [], counters: s.loadouts.filter((l) => cw.includes(l.window) && counted(l)) };
}

function partyStatements(rs: PartyRoom[], label: string): string[] {
  const n = rs.length;
  const head = lead(n, label, rs.map((r) => r.s.date));
  const out: string[] = [];
  const spread = readableBands(rs.map((r) => r.v1));
  if (spread.length) {
    const [l, k] = tally(spread)[0];
    out.push(`${head}, ${midWord("firstRead", true)} were ${l.toLowerCase()} in ${k} of ${spread.length} with enough votes to read.`);
  } else out.push(`${head}, too few ${midWord("firstRead")} votes to describe the spread (fewer than ${FEW_VOTES} per room).`);
  const shifts = rs.filter((r) => r.v1.length).map((r) => shift(points(r.v1), points(r.v2))).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (shifts.length) {
    const moved = shifts.filter((x) => x >= 0.1).length;
    out.push(`${head}, picks moved after the discussion in ${moved} of ${shifts.length}${moved ? "" : `; the ${midWord("settledView")} stayed close to the ${midWord("firstRead")}`}.`);
  }
  const big = rs.filter((r) => new Set(r.v2.map((l) => l.voter)).size >= BLIND_SPOT_VOTERS);
  if (big.length) {
    const missing = tally(big.flatMap((r) => {
      const p = points(r.v2);
      return DOMAINS.filter((d) => !Object.keys(p).some((t) => THEME_DOMAIN[t] === d && p[t] > 0));
    }));
    if (missing.length) out.push(`${head}, no one picked a ${missing[0][0]} strength in ${missing[0][1]} of ${big.length} with ${BLIND_SPOT_VOTERS} or more voters.`);
  }
  const asked = rs.flatMap((r) => r.v1.filter((l) => l.next !== undefined));
  const next = asked.map((l) => l.next).filter((d): d is Domain => !!d && DOMAINS.includes(d));
  if (next.length) {
    const [d, k] = tally(next)[0];
    const other = next.length - k;
    out.push(`${head}, most expected ${d} next (${k} of ${next.length} answers)${other ? `; ${other} of ${next.length} answers expected something else` : ""}.`);
  }
  const raids = rs.filter((r) => r.counters.length && r.v1.length);
  if (raids.length) {
    const d = movedToward(raids.flatMap((r) => r.v1), raids.flatMap((r) => r.counters));
    out.push(d ? `${head}, where the ${midWord("party")} moved under pressure: toward ${d}, compared with ${midWord("firstRead", true)} (${termCount(raids.length, "raid")}).` : `${head}, under pressure the ${midWord("party")} kept a mix close to its ${midWord("firstRead", true)} (${termCount(raids.length, "raid")}).`);
  }
  const debriefed = rs.filter((r) => (r.s.debrief ?? []).some((d) => themeFrom(d.useful)));
  if (debriefed.length) {
    const credited = tally(debriefed.flatMap((r) => (r.s.debrief ?? []).map((d) => themeFrom(d.useful)).filter(Boolean)))[0];
    const picked = ranked(points(debriefed.flatMap((r) => r.v2)))[0]?.theme;
    if (credited && picked)
      out.push(credited[0] === picked
        ? `${head}, the debrief credited ${picked} most (${credited[1]} answers), the same strength ${lowerWord("vote2")} picked most (${debriefed.length} with a debrief).`
        : `${head}, the debrief credited ${credited[0]} most (${credited[1]} answers); ${lowerWord("vote2")} picked ${picked} most (${debriefed.length} with a debrief).`);
  }
  const tags = rs.flatMap((r) => tagList(r.s, r.v2.map((l) => l.ref)));
  if (tags.length) {
    const t = tally(tags).slice(0, 4).map(([x, k]) => `${x} (${k})`);
    out.push(`${head}, the ${midWord("party")}'s reasons spread across ${and(t)}.`);
  }
  return out;
}

/** The Party's thinking map, per pattern level. Statements never name anyone. */
export function partyMap(sessions: Session[]): ProblemSetMap[] {
  const rooms = new Map<string, PartyRoom>();
  for (const s of sessions) {
    const r = partyRoom(s);
    if (r) rooms.set(s.id, r);
  }
  return patternLevels(sessions.filter((s) => rooms.has(s.id))).map((g) => {
    const rs = g.sessions.map((s) => rooms.get(s.id)!).sort((a, b) => b.s.date.localeCompare(a.s.date));
    return { key: g.key, level: g.level.kind, label: g.label, sessions: rs.length, earlyRead: earlyRead(rs.length), statements: partyStatements(rs, g.label), quotes: [] };
  });
}

/** Up to three statements for Duel prep: the most specific settled levels first, then early reads. */
export function duelPrep(map: ProblemSetMap[]): string[] {
  const order = [...map].sort((a, b) => Number(a.earlyRead) - Number(b.earlyRead) || (a.level === "all" ? 1 : 0) - (b.level === "all" ? 1 : 0) || b.sessions - a.sessions);
  const out: string[] = [];
  for (const g of order) {
    const s = g.statements[0];
    if (s && !out.includes(s)) out.push(g.earlyRead ? `${s} (early read)` : s);
    if (out.length >= 3) break;
  }
  return out;
}
