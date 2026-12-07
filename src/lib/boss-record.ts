import { DOMAINS, THEME_DOMAIN, firstName, type Domain, type Person } from "@/lib/roster";
import { demandWindow, pathFit, points, roomLoadouts, shares, top5, topThree, vote1Window } from "@/lib/boss-engine";

export { pathFit };
import { EARLY_READ_SESSIONS, earlyRead } from "@/lib/party-stats";
import type { CountedLoadout, Outcome, Session } from "@/lib/boss-types";
import { labelWord, midWord } from "@/lib/skin";

// One Crawler's picture from Boss Rooms: how they read situations across
// Sessions. Pure functions over plain data; private to the Manager.

export const BRINGS_POINTS = 0.1;
export const RARELY_SHARE = 0.25;
export { EARLY_READ_SESSIONS };

export interface RecordSession {
  session: Session;
  vote2: CountedLoadout;
  vote1: CountedLoadout | null;
  roomTop: string[];
  /** Every strength tied for the room's #1. */
  roomFirst: string[];
}

export interface CrawlerRecord {
  sessions: RecordSession[];
  /** Strengths they pick, with their share of their own points and the Party's share in the same Sessions. */
  picks: { theme: string; mine: number; party: number }[];
  brings: string[];
  rarely: string[];
  changed: { count: number; of: number };
  ownTop5: { count: number; of: number };
  matchedRoom: { count: number; of: number };
  approaches: Record<Domain, number>;
  want: { date: string; title: string; want: number }[];
  earlyRead: boolean;
}

/** The Sessions where this Crawler cast a counted Vote 2 in the room's demand window, newest first. */
export function recordSessions(voter: string, sessions: Session[]): RecordSession[] {
  const v = voter.toLowerCase();
  if (!v) return [];
  const out: RecordSession[] = [];
  for (const s of sessions) {
    if (!s.revealedAt && s.status !== "closed") continue;
    const w2 = demandWindow(s);
    if (!w2) continue;
    const mine = s.loadouts.find((l) => l.window === w2 && l.voter === v && !l.flags.panel && !l.flags.guest && !l.flags.manager);
    if (!mine) continue;
    const w1 = vote1Window(s);
    const v1 = w1 ? (s.loadouts.find((l) => l.window === w1 && l.voter === v && !l.flags.panel) ?? null) : null;
    const room = roomLoadouts(s.loadouts, w2, s.settings.excludeManager);
    const top = topThree(points(room));
    out.push({ session: s, vote2: mine, vote1: v1, roomTop: top.map((r) => r.theme), roomFirst: top.filter((r) => r.place === 1).map((r) => r.theme) });
  }
  return out.sort((a, b) => b.session.date.localeCompare(a.session.date) || b.session.id.localeCompare(a.session.id));
}

const rate = (count: number, of: number) => ({ count, of });

export function crawlerRecord(voter: string, sessions: Session[], profile: Person | undefined): CrawlerRecord {
  const rs = recordSessions(voter, sessions);
  const mine = points(rs.map((r) => r.vote2));
  const party: Record<string, number> = {};
  for (const r of rs) {
    const room = roomLoadouts(r.session.loadouts, r.vote2.window, r.session.settings.excludeManager);
    for (const [t, v] of Object.entries(points(room))) party[t] = (party[t] ?? 0) + v;
  }
  const ms = shares(mine);
  const ps = shares(party);
  const picks = Object.keys(mine)
    .map((theme) => ({ theme, mine: ms[theme], party: ps[theme] }))
    .sort((a, b) => b.mine - a.mine || a.theme.localeCompare(b.theme));
  const brings = picks.filter((p) => p.mine - p.party >= BRINGS_POINTS - 1e-9).map((p) => p.theme);
  const partyTop = Object.entries(party)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([t]) => t);
  const rarely = rs.length ? partyTop.filter((t) => rs.filter((r) => r.vote2.picks.includes(t)).length / rs.length < RARELY_SHARE) : [];
  const both = rs.filter((r) => r.vote1);
  const changed = rate(both.filter((r) => r.vote1!.picks.join("|") !== r.vote2.picks.join("|")).length, both.length);
  const own = profile ? top5(profile) : [];
  const ownTop5 = profile ? rate(rs.filter((r) => own.includes(r.vote2.picks[0])).length, rs.length) : rate(0, 0);
  const matchedRoom = rate(rs.filter((r) => r.roomFirst.includes(r.vote2.picks[0])).length, rs.length);
  const approaches = Object.fromEntries(DOMAINS.map((d) => [d, 0])) as Record<Domain, number>;
  for (const r of rs) {
    const opt = r.vote2.most ? r.session.room.approaches.find((a) => a.id === r.vote2.most) : undefined;
    if (opt) approaches[opt.domain]++;
  }
  const want = rs
    .filter((r) => r.session.settings.wantToLead && r.vote2.want != null)
    .map((r) => ({ date: r.session.date, title: r.session.room.title, want: r.vote2.want! }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { sessions: rs, picks, brings, rarely, changed, ownTop5, matchedRoom, approaches, want, earlyRead: earlyRead(rs.length) };
}

export function pct(r: { count: number; of: number }): string {
  return r.of ? `${r.count} of ${r.of}` : "not yet";
}

/** One line for the record's closed summary. */
export function recordSummary(rec: CrawlerRecord): string {
  if (!rec.sessions.length) return `No ${midWord("bossRoom")} votes yet.`;
  const n = rec.sessions.length;
  const lens = rec.brings.length ? `Brings ${rec.brings.slice(0, 2).join(" and ")}` : `Picks ${rec.picks[0]?.theme ?? "a mix"} most`;
  return `${n} ${n === 1 ? "Session" : "Sessions"}${rec.earlyRead ? " (early read)" : ""}. ${lens}. Changed after discussion ${pct(rec.changed)}.`;
}

/** Up to three plain Duel questions from their newest Sessions. Names the room, never anyone else. */
export function duelQuestions(rec: CrawlerRecord): string[] {
  const out: string[] = [];
  for (const r of rec.sessions) {
    if (out.length >= 3) break;
    const title = r.session.room.title;
    const my1 = r.vote2.picks[0];
    let q = "";
    if (r.roomFirst.length && !r.roomFirst.includes(my1)) q = `The room picked ${r.roomFirst.join(" and ")} for "${title}"; you picked ${my1}. What did you see?`;
    else if (r.vote1 && r.vote1.picks.join("|") !== r.vote2.picks.join("|")) q = `You changed your ${midWord("loadout")} after the discussion on "${title}". What moved you?`;
    else if (r.session.settings.wantToLead && (r.vote2.want ?? 0) >= 4) q = `You said you'd like to lead work like "${title}". What would you want to own first?`;
    if (q && !out.includes(q)) out.push(q);
  }
  return out;
}

/* ---------- Adventure log ---------- */

export interface BossLogItem {
  date: string;
  title: string;
  detail: string;
}

const RESULT: Record<Outcome["result"], string> = { well: "went well", mixed: "mixed", poor: "poor" };

export function bossLogItems(name: string, sessions: Session[]): BossLogItem[] {
  const out: BossLogItem[] = [];
  for (const s of sessions) {
    const room = s.room.title;
    for (const d of s.decisions) {
      if (d.name === name) {
        if (d.role === "lead") out.push({ date: d.date, title: `Chosen as ${labelWord("lead")}`, detail: room });
        else if (d.role === "support") out.push({ date: d.date, title: labelWord("support"), detail: room });
        else out.push({ date: d.date, title: labelWord("stretch"), detail: `${room}${d.guide ? ` (Mentor: ${d.guide})` : ""}` });
      } else if (d.role === "stretch" && d.guide === name) {
        out.push({ date: d.date, title: `Mentoring ${firstName(d.name)}`, detail: room });
      }
    }
    for (const o of s.outcomes) if (o.name === name) out.push({ date: o.date, title: `Outcome: ${RESULT[o.result]}`, detail: `${room}${o.note ? ` · ${o.note}` : ""}` });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* ---------- Path fit and Readiness ---------- */

export const PATH_REFRESH = 180;

/** Crawlers whose latest outcome was poor, with no Readiness update since. */
export function readinessNudges(sessions: Session[], readinessDate: (name: string) => string): { name: string; date: string; room: string }[] {
  const latest = new Map<string, { date: string; result: Outcome["result"]; room: string }>();
  for (const s of sessions)
    for (const o of s.outcomes) {
      const cur = latest.get(o.name);
      if (!cur || o.date >= cur.date) latest.set(o.name, { date: o.date, result: o.result, room: s.room.title });
    }
  return [...latest.entries()]
    .filter(([n, o]) => o.result === "poor" && (readinessDate(n) || "") < o.date)
    .map(([name, o]) => ({ name, date: o.date, room: o.room }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function themeDomain(t: string): Domain | undefined {
  return THEME_DOMAIN[t];
}
