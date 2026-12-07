// Boss Rooms record: per-Crawler record, Duel questions, log items, Path fit and Readiness nudges.
// Runs under every Skin.
import { THEME_DOMAIN, type Person, type RankedTheme } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import * as E from "@/lib/boss-engine";
import * as R from "@/lib/boss-record";
import type { CountedLoadout, Room, Session } from "@/lib/boss-types";
import { skinLiteral, dungeonTexts } from "./lib/skins";

const THEMES = E.ALL_THEMES;
let fails = 0, checks = 0;
const seen = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seen.has(k)) { seen.add(k); console.log("✗", what); } } };
let seed = 99;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Ama Mensah", "D'Angelo"];
function mk(i: number, len: number): Person {
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: "" };
}
const flags = (o: Partial<CountedLoadout["flags"]> = {}) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
const lo = (window: string, voter: string, picks: string[], extra: Partial<CountedLoadout> = {}): CountedLoadout => ({ window, voter, picks: picks as [string, string, string], want: null, most: null, least: null, ref: voter, submitted: "", flags: flags(), ...extra });
const APPROACHES: Room["approaches"] = [{ id: "A", text: "a", domain: "Executing" }, { id: "B", text: "b", domain: "Influencing" }, { id: "C", text: "c", domain: "Relationship Building" }, { id: "D", text: "d", domain: "Strategic Thinking" }];
function session(id: string, date: string, v1: CountedLoadout[], v2: CountedLoadout[]): Session {
  return {
    id, roomKey: "r", room: { key: "r", source: "starter", title: `Room ${id}`, category: "customer-escalation", role: "general", pressures: ["time"], happening: "", involved: "", stakes: "", success: "", constraints: "", approaches: APPROACHES, type: "single", referenceType: "none", updated: "" },
    group: { key: "", name: "Party", members: [] }, date, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true },
    windows: [{ id: id + "-1", kind: "vote1", move: "main", open: "2026-10-27T10:00:00Z", close: "2026-10-27T10:05:00Z" }, { id: id + "-2", kind: "vote2", move: "main", open: "2026-10-27T10:10:00Z", close: "2026-10-27T10:15:00Z" }],
    status: "closed", approachOrder: ["A", "B", "C", "D"], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: "2026-10-27T10:20:00Z",
    review: { planned: "", happened: "", why: "", sustain: "", improve: "" }, loadouts: [...v1, ...v2], held: [], decisions: [], outcomes: [], cursor: 0, startRef: 0,
    overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: "t" + id,
  };
}

/* Worked example */
const V2 = [["Restorative", "Communication", "Command"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Deliberative", "Communication"], ["Command", "Communication", "Restorative"], ["Command", "Communication", "Strategic"], ["Empathy", "Strategic", "Restorative"], ["Empathy", "Communication", "Strategic"]];
const V1 = V2.map((b, i) => (i === 0 ? ["Restorative", "Communication", "Strategic"] : i === 4 ? ["Empathy", "Communication", "Restorative"] : b));
const g = session("g", "2026-10-27", V1.map((b, i) => lo("g-1", `v${i}@x`, b)), V2.map((b, i) => lo("g-2", `v${i}@x`, b, { want: i === 0 ? 5 : 2, most: "A" })));
const rec0 = R.crawlerRecord("v0@x", [g], undefined);
ok(rec0.sessions.length === 1 && rec0.earlyRead, "worked example: one Session, early read");
ok(rec0.changed.count === 1 && rec0.changed.of === 1, "worked example: one change after discussion");
ok(rec0.matchedRoom.count === 1, "worked example: #1 matched the room");
ok(rec0.brings.includes("Restorative"), `worked example: brings Restorative (${rec0.brings})`);
ok(rec0.approaches.Executing === 1, "approach domain from the hidden domain");
ok(rec0.want.length === 1 && rec0.want[0].want === 5, "want series");
ok(skinLiteral({ dungeon: /changed your loadout/, plain: /changed your top-3 vote/ }).test(R.duelQuestions(rec0)[0] ?? ""), "question for a change");
ok(/The room picked Restorative for "Room g"; you picked Command/.test(R.duelQuestions(R.crawlerRecord("v4@x", [g], undefined))[0] ?? ""), "question when #1 differs");
ok(R.recordSummary(rec0).startsWith("1 Session (early read)."), `summary (${R.recordSummary(rec0)})`);

/* Generated Parties */
for (let iter = 0; iter < 1500; iter++) {
  const n = 2 + Math.floor(rnd() * 10);
  const group = Array.from({ length: n }, (_, i) => mk(i, rnd() < 0.3 ? 5 : 34));
  const voters = group.map((p, i) => `p${i}@x`);
  const sessions = Array.from({ length: 1 + Math.floor(rnd() * 5) }, (_, k) => {
    const id = "s" + k;
    const v1 = voters.filter(() => rnd() < 0.8).map((v) => lo(id + "-1", v, shuffle(THEMES).slice(0, 3)));
    const v2 = voters.map((v) => lo(id + "-2", v, shuffle(THEMES).slice(0, 3), { want: rnd() < 0.7 ? 1 + Math.floor(rnd() * 5) : null, most: pick(["A", "B", "C", "D"] as const) }));
    v2.push(lo(id + "-2", "guest@x", ["Woo", "Focus", "Input"], { flags: flags({ guest: true }) }), lo(id + "-2", "boss@x", ["Woo", "Focus", "Input"], { flags: flags({ manager: true }) }));
    const s = session(id, `2026-10-${String(10 + k).padStart(2, "0")}`, v1, v2);
    s.decisions = [{ name: group[0].name, role: "lead", date: s.date }, ...(n > 2 ? [{ name: group[1].name, role: "stretch" as const, guide: group[2].name, date: s.date }] : [])];
    s.outcomes = [{ id: `${id}:o`, name: group[0].name, role: "lead", result: pick(["well", "mixed", "poor"] as const), date: s.date }];
    return s;
  });
  for (let i = 0; i < n; i++) {
    const rec = R.crawlerRecord(voters[i], sessions, group[i]);
    ok(rec.sessions.length === sessions.length, "every Session with a counted vote counts");
    for (const r of [rec.changed, rec.ownTop5, rec.matchedRoom]) ok(r.count >= 0 && r.count <= r.of && r.of <= rec.sessions.length, "rates within Sessions");
    ok(rec.picks.every((p) => p.mine >= 0 && p.mine <= 1 && p.party >= 0 && p.party <= 1), "shares in range");
    ok(Math.abs(rec.picks.reduce((a, p) => a + p.mine, 0) - 1) < 1e-9, "their shares add to 1");
    ok(rec.earlyRead === rec.sessions.length < 3, "early read below three Sessions");
    ok(rec.sessions.every((r) => !r.vote2.flags.guest && !r.vote2.flags.manager && !r.vote2.flags.panel), "no guest, manager or panel votes");
    const qs = R.duelQuestions(rec);
    ok(qs.length <= 3 && qs.every((x) => !group.some((p) => x.includes(p.name))), "duel questions name no crawler");
    const s = R.recordSummary(rec);
    ok(!/undefined|NaN|\bteam\b|score/i.test(s + qs.join(" ")), "copy is clean");
    const log = R.bossLogItems(group[i].name, sessions);
    ok(dungeonTexts({ qs, s, log }, "record").length === 0, `no dungeon word in Plain: ${dungeonTexts({ qs, s, log }, "record").slice(0, 2)}`);
    ok(log.every((l) => !THEMES.some((t) => l.title.includes(t) || l.detail.includes(t))), "log items carry no picks");
  }
  if (n > 2) {
    ok(R.bossLogItems(group[2].name, sessions).some((l) => l.title.startsWith("Mentoring ")), "mentor sees Mentoring");
    ok(R.bossLogItems(group[1].name, sessions).some((l) => l.title === skinLiteral({ dungeon: "Stretch", plain: "Stretch assignment" }) && /Mentor:/.test(l.detail)), "learner sees Stretch with Mentor");
  }
  ok(R.bossLogItems(group[0].name, sessions).some((l) => l.title === "Chosen as Lead") && R.bossLogItems(group[0].name, sessions).some((l) => l.title.startsWith("Outcome:")), "lead and outcome entries");
  ok(R.crawlerRecord("guest@x", sessions, undefined).sessions.length === 0, "guests have no record");
  ok(R.crawlerRecord("boss@x", sessions, undefined).sessions.length === 0, "the manager has no record");
  // Path fit and readiness never change who is listed
  const s0 = sessions[0];
  const rv0 = E.reveal([], E.roomLoadouts(s0.loadouts, "s0-2", true));
  const nameOf = (v: string) => group[voters.indexOf(v)]?.name;
  const base = E.matchup({ session: s0, reveal: rv0, people: group, nameOf, outcomes: [], categoryOf: () => s0.room.category });
  const withPath = E.matchup({ session: s0, reveal: rv0, people: group, nameOf, outcomes: [], categoryOf: () => s0.room.category, pathOf: () => ({ id: pick(["specialist", "lead", "guide", "crossroads"] as const), date: "2025-01-01" }), readinessOf: () => "struggling", today: "2026-10-28" });
  ok(JSON.stringify(base.lead.map((c) => c.name)) === JSON.stringify(withPath.lead.map((c) => c.name)), "path fit never changes the Lead list");
  ok(JSON.stringify(base.stretch.map((c) => c.name + c.theme)) === JSON.stringify(withPath.stretch.map((c) => c.name + c.theme)), "path fit never changes Stretch picks");
  ok(withPath.stretch.every((st) => !!st.readinessNote), "struggling readiness flags every stretch");
  ok(withPath.lead.every((c) => c.evidence.filter((e) => e.kind === "path").every((e) => /may be out of date/.test(e.text))), "old paths marked out of date");
  ok(!/\bscore\b|\bcan't\b/i.test(JSON.stringify(withPath)), "no score or can't");
  // Readiness nudges
  const last = sessions.flatMap((x) => x.outcomes).sort((a, b) => b.date.localeCompare(a.date))[0]!;
  ok((R.readinessNudges(sessions, () => "").length === 1) === (last.result === "poor"), "a poor latest outcome nudges exactly once");
  ok(R.readinessNudges(sessions, () => "2099-01-01").length === 0, "a newer readiness clears the nudge");
}
for (const p of ["specialist", "lead", "guide", "crossroads"] as const) for (const role of ["lead", "support", "stretch"] as const) {
  const t = R.pathFit(p, role, true);
  ok(!t || (skinLiteral({ dungeon: /^(Fits their path|At a crossroads)/, plain: /^(Fits their career direction|At a crossroads)/ }).test(t) && t.endsWith(".")), `path fit copy ${p}/${role}`);
}
const PATH_NAME = skinLiteral({ dungeon: { lead: "(Leader)", guide: "(Guide)" }, plain: { lead: "(Informal leader)", guide: "(People manager)" } });
ok(R.pathFit("lead", "lead", false).includes(PATH_NAME.lead) && R.pathFit("guide", "mentor", false).includes(PATH_NAME.guide) && R.pathFit("guide", "support", true).includes(PATH_NAME.guide), "path names");
ok(R.pathFit("guide", "stretch", false) === "" && R.pathFit("lead", "support", true) === "", "path notes land on the right role");
// A tie for the room's #1 counts as a match and asks no "differed" question.
{
  const t = session("t", "2026-10-28", [], [lo("t-2", "a@x", ["Command", "Woo", "Focus"]), lo("t-2", "b@x", ["Restorative", "Input", "Belief"])]);
  const r = R.crawlerRecord("b@x", [t], undefined);
  ok(r.matchedRoom.count === 1 && !R.duelQuestions(r).some((q) => /The room picked/.test(q)), "a tied #1 is a match");
  const dup = R.duelQuestions(R.crawlerRecord("a@x", [t, { ...t, id: "t2" }], undefined));
  ok(new Set(dup).size === dup.length, "no duplicate questions");
}
console.log(`${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
