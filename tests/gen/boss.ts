// Boss Rooms engine: the golden fixture plus generated checks across every shape.
// Runs under every Skin.
import { DOMAINS, THEME_DOMAIN, type Domain, type Person, type RankedTheme } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import * as E from "@/lib/boss-engine";
import type { CountedLoadout, RawResponse, Session, VoteWindow, Room, ApproachId } from "@/lib/boss-types";
import { dungeonTexts } from "./lib/skins";

const THEMES = E.ALL_THEMES;
let fails = 0, checks = 0;
const seen = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+(\.\d+)?/g, "#"); if (!seen.has(k)) { seen.add(k); console.log("✗", what); } } };
const near = (a: number | null | undefined, b: number, eps = 1e-3) => a !== null && a !== undefined && Math.abs(a - b) < eps;
let seed = 4242;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Anna van der Berg", "Ama Mensah", "D'Angelo", "Ng"];
function mk(i: number, len: number): Person {
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: "" };
}
const flags = (o: Partial<CountedLoadout["flags"]> = {}) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
const lo = (window: string, voter: string, picks: string[], extra: Partial<CountedLoadout> = {}): CountedLoadout => ({ window, voter, picks: picks as [string, string, string], want: null, most: null, least: null, ref: voter, submitted: "2026-10-27T10:00:00Z", flags: flags(), ...extra });

/* ---------- Golden fixture (the worked example) ---------- */
const V2 = [
  ["Restorative", "Communication", "Command"],
  ["Restorative", "Communication", "Deliberative"],
  ["Restorative", "Communication", "Deliberative"],
  ["Restorative", "Deliberative", "Communication"],
  ["Command", "Communication", "Restorative"],
  ["Command", "Communication", "Strategic"],
  ["Empathy", "Strategic", "Restorative"],
  ["Empathy", "Communication", "Strategic"],
];
const V1 = V2.map((b, i) => (i === 0 ? ["Restorative", "Communication", "Strategic"] : i === 4 ? ["Empathy", "Communication", "Restorative"] : b));
const MOST: ApproachId[] = ["A", "A", "A", "A", "B", "B", "C", "D"];
const v2 = V2.map((b, i) => lo("w2", `v${i}@x.com`, b, { most: MOST[i], want: i === 3 ? 4 : 2 }));
const v1 = V1.map((b, i) => lo("w1", `v${i}@x.com`, b));
const rv = E.reveal(v1, v2, { reference: { type: "judgment", label: "Judgment (panel)", points: { Restorative: 7, Communication: 6, Deliberative: 5 } } });
const P = rv.points;
ok(P.Restorative === 14 && P.Communication === 13 && P.Command === 7 && P.Empathy === 6 && P.Deliberative === 4 && P.Strategic === 4, "golden points");
ok(rv.total === 48, "golden total 48");
const p1 = rv.vote1Points;
ok(p1.Command === 3 && p1.Empathy === 9 && p1.Strategic === 5, "golden vote 1 points");
ok(rv.split.Influencing === 42 && rv.split.Executing === 38 && rv.split["Relationship Building"] === 12 && rv.split["Strategic Thinking"] === 8, `golden split ${JSON.stringify(rv.split)}`);
ok(near(rv.shift, 4 / 48), `golden shift ${rv.shift}`);
ok(near(rv.w, 0.5648, 5e-4), `golden W ${rv.w}`);
ok(rv.agreement === "Strong", "golden Strong");
ok(!!rv.contested && rv.contested[0] === "Restorative" && rv.contested[1] === "Communication", "golden contested");
ok(rv.top.map((t) => t.theme).join() === "Restorative,Communication,Command", "golden top 3");
ok(rv.reference !== null && near(rv.reference.r, 0.095, 5e-4), `golden R ${rv.reference?.r}`);
ok(rv.reference?.gaps[0].theme === "Deliberative" && rv.reference?.gaps[1].theme === "Command", "golden largest differences");
ok(rv.reference?.split.Executing === 67 && rv.reference?.split.Influencing === 33 && rv.reference?.split["Relationship Building"] === 0, "golden reference split");
ok(rv.approaches.leaders.join() === "A" && rv.approaches.counts.A.most === 4, "golden approach A 4 of 8");
const counter = { Relator: 12, Communication: 11, Empathy: 9, Restorative: 6, Command: 5, Strategic: 5 };
const cs = E.domainSplit(counter);
ok(cs["Relationship Building"] === 44 && cs.Influencing === 33 && cs.Executing === 13 && cs["Strategic Thinking"] === 10, `golden counter split ${JSON.stringify(cs)}`);
ok(JSON.stringify(E.contestedThemes(counter)) === JSON.stringify(["Relator", "Communication"]), "golden counter contested");
const rm = E.raidMetrics(P, counter, "Relationship Building");
ok(near(rm?.adaptation ?? null, 1 / 3), `golden adaptation ${rm?.adaptation}`);
ok(near(rm?.gapCover ?? null, 31.25), `golden gap cover ${rm?.gapCover}`);
ok(rm?.movedToward === "Relationship Building" && !("suggestEnd" in (rm ?? {})), `golden moved toward, no end suggestion: ${rm?.movedToward}`);
const ROOM_TEXT = "A top customer's production system has been down for three hours, and their renewal is four months out. Their CIO has emailed your executive sponsor directly, and the support case has bounced between two engineering groups. The customer's project lead calls you every 30 minutes, and the next customer call starts in 30 minutes. You own the relationship. What would you do in the next hour?";
ok(E.wordCount(ROOM_TEXT) === 66, `golden room words ${E.wordCount(ROOM_TEXT)}`);

/* ---------- Window assignment ---------- */
const T = (m: number) => new Date(Date.UTC(2026, 9, 27, 15, m)).toISOString();
const wins: VoteWindow[] = [
  { id: "w1", kind: "vote1", move: "main", open: T(5), close: T(10) },
  { id: "w2", kind: "vote2", move: "main", open: T(20), close: T(25) },
];
const resp = (ref: number, voter: string, at: number, picks: string[], extra: Partial<RawResponse> = {}): RawResponse => ({ source: "forms", ref: String(ref), voter, submitted: T(at), picks, want: null, most: null, least: null, ...extra });
const a = E.assignResponses({ windows: wins, members: ["a@x.com", "b@x.com"], manager: "boss@x.com", revealedAt: T(30) }, [
  resp(1, "a@x.com", 6, ["Achiever", "Focus", "Woo"]),
  resp(2, "a@x.com", 7, ["Arranger", "Focus", "Woo"]),
  resp(3, "b@x.com", 8, ["Woo", "Woo", "Focus"]),
  resp(4, "c@x.com", 21, ["Woo", "Relator", "Focus"]),
  resp(5, "a@x.com", 15, ["Woo", "Relator", "Focus"]),
  resp(6, "boss@x.com", 22, ["Woo", "Relator", "Focus"]),
  resp(7, "a@x.com", 31, ["Woo", "Relator", "Focus"]),
]);
ok(a.counted.filter((c) => c.window === "w1").length === 1 && a.counted.find((c) => c.window === "w1")?.picks[0] === "Arranger", "latest per voter per window counts");
ok(a.flagged.some((f) => f.reason === "duplicate" && f.response.ref === "3"), "duplicate flagged");
ok(a.held.some((h) => h.ref === "5"), "out-of-window held");
ok(a.counted.find((c) => c.voter === "c@x.com")?.flags.guest === true, "guest flagged");
ok(a.counted.find((c) => c.voter === "boss@x.com")?.flags.manager === true && a.counted.find((c) => c.voter === "boss@x.com")?.flags.guest === false, "manager flagged, not guest");
ok(a.flagged.some((f) => f.reason === "late" && f.response.ref === "7"), "after reveal flagged late");
ok(!a.counted.some((c) => c.ref === "7" || c.ref === "3" || c.ref === "5"), "flagged and held never counted");

/* ---------- Generated checks ---------- */
for (let iter = 0; iter < 4000; iter++) {
  const m = 1 + Math.floor(rnd() * 14);
  const ballots = Array.from({ length: m }, () => shuffle(THEMES).slice(0, 3));
  const ls = ballots.map((b, i) => lo("w2", `v${i}@x`, b, { most: pick(["A", "B", "C", "D"] as ApproachId[]) }));
  const pts = E.points(ls);
  ok(E.total(pts) === 6 * m, `each vote is worth 6 (${m})`);
  const sp = E.domainSplit(pts);
  ok(DOMAINS.reduce((s, d) => s + sp[d], 0) === 100, `split totals 100 ${JSON.stringify(sp)}`);
  ok(JSON.stringify(E.domainSplit(pts)) === JSON.stringify(sp), "split deterministic");
  const w = E.kendallW(ls);
  if (m >= 2) ok(w !== null && w >= 0 && w <= 1, `W in range ${w}`);
  const same = Array.from({ length: Math.max(2, m) }, (_, i) => lo("w2", `s${i}`, ballots[0]));
  ok(near(E.kendallW(same), 1, 1e-9), `identical ballots W=1 ${E.kendallW(same)}`);
  const b1 = Array.from({ length: m }, () => shuffle(THEMES).slice(0, 3));
  const sh = E.shift(E.points(b1.map((b) => ({ picks: b }))), pts);
  ok(sh !== null && sh >= -1e-12 && sh <= 1 + 1e-12, "shift in range");
  const c = E.contestedThemes(pts);
  const r = E.ranked(pts);
  ok(!!c === (r.length >= 2 && r[0].points - r[1].points <= 0.05 * E.total(pts) + 1e-9), "contested follows threshold");
  const ar = E.approachResult(ls);
  ok(ar.votes === m && ar.leaders.length >= 1, "approach leaders");
  if (ar.leaders.length > 1) ok(E.chosenApproach(ar, null).id === null && E.chosenApproach(ar, ar.leaders[1]).id === ar.leaders[1], "manager breaks ties");
  const tops = E.topThree(pts);
  ok(tops.every((t) => t.place <= 3) && tops.length >= Math.min(3, r.length), "top three with ties");
  for (let i = 1; i < tops.length; i++) ok(tops[i].points <= tops[i - 1].points && (tops[i].points === tops[i - 1].points) === (tops[i].place === tops[i - 1].place), "ties share a place");
  // Raid metrics
  const counterPts = E.points(Array.from({ length: m }, () => ({ picks: shuffle(THEMES).slice(0, 3) })));
  const d = pick(DOMAINS);
  const rmx = E.raidMetrics(pts, counterPts, d)!;
  ok(rmx.adaptation >= -1e-12 && rmx.adaptation <= 1 + 1e-12, "adaptation in range");
  ok(!("suggestEnd" in rmx) && (rmx.movedToward === null || DOMAINS.includes(rmx.movedToward)), "no +20 end suggestion; moved toward is a domain or none");
}
// Calibration: random ballots of 8 have a median W well under 0.3.
const ws: number[] = [];
for (let i = 0; i < 2000; i++) ws.push(E.kendallW(Array.from({ length: 8 }, () => ({ picks: shuffle(THEMES).slice(0, 3) })))!);
ws.sort((x, y) => x - y);
ok(ws[1000] < 0.3 && near(ws[1000], 0.12, 0.03), `random median W ${ws[1000].toFixed(3)}`);
console.log("random W median", ws[1000].toFixed(3), "p95", ws[1900].toFixed(3));

// Window assignment fuzz
for (let iter = 0; iter < 3000; iter++) {
  const ww: VoteWindow[] = [
    { id: "a", kind: "vote1", move: "main", open: T(0), close: T(10) },
    { id: "b", kind: "vote2", move: "main", open: T(20), close: T(30) },
  ];
  const voters = Array.from({ length: 1 + Math.floor(rnd() * 8) }, (_, i) => `p${i}@x`);
  const rs = Array.from({ length: Math.floor(rnd() * 30) }, (_, i) => resp(i + 1, pick(voters), Math.floor(rnd() * 45), rnd() < 0.1 ? [pick(THEMES), "Woo", "Woo"] : shuffle(THEMES).slice(0, 3)));
  const reveal = rnd() < 0.5 ? T(32) : T(25);
  const out = E.assignResponses({ windows: ww, members: voters.slice(0, 3), manager: "", revealedAt: reveal }, rs);
  const seenKey = new Set<string>();
  for (const cl of out.counted) {
    const k = cl.window + cl.voter;
    ok(!seenKey.has(k), "one counted vote per voter per window");
    seenKey.add(k);
    ok(E.validPicks(cl.picks), "counted picks are valid");
    ok(Date.parse(cl.submitted) < Date.parse(reveal), "nothing after reveal counts");
    const w = E.windowAt(ww, cl.submitted)!;
    ok(w.id === cl.window, "assigned to the open window");
    const later = rs.filter((x) => x.voter === cl.voter && E.windowAt(ww, x.submitted)?.id === cl.window && Date.parse(x.submitted) < Date.parse(reveal) && (Date.parse(x.submitted) > Date.parse(cl.submitted) || (x.submitted === cl.submitted && Number(x.ref) > Number(cl.ref))));
    ok(later.length === 0, "latest counts");
  }
  ok(out.counted.length + out.flagged.length + out.held.length <= rs.length, "no response invented");
  for (const h of out.held) ok(!E.windowAt(ww, h.submitted), "held only outside windows");
}

/* ---------- Gap map, Matchup and plan ---------- */
const mkSession = (id: string, ballots: string[][], voters: string[], extra: Partial<Session> = {}, room: Partial<Room> = {}): Session => ({
  id, roomKey: room.key ?? "r1", room: { key: "r1", source: "starter", title: "Room", category: "customer-escalation", role: "general", pressures: ["time"], happening: "", involved: "", stakes: "", success: "", constraints: "", approaches: [], type: "single", referenceType: "none", updated: "", ...room } as Room,
  group: { key: "", name: "Party", members: [] }, date: "2026-10-27", settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true },
  windows: [{ id: id + "-1", kind: "vote1", move: "main", open: T(0), close: T(5) }, { id: id + "-2", kind: "vote2", move: "main", open: T(10), close: T(15) }],
  status: "revealed", approachOrder: ["A", "B", "C", "D"], domainOrder: DOMAINS, chosen: "A", tieBreak: false, moves: [], endedEarly: false, revealedAt: T(20),
  review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
  loadouts: ballots.map((b, i) => lo(id + "-2", voters[i]!, b, { want: Math.floor(rnd() * 5) + 1, most: pick(["A", "B", "C", "D"] as ApproachId[]) })),
  held: [], decisions: [], outcomes: [], cursor: 0, totalsKey: "k" + id, ...extra,
});
for (let iter = 0; iter < 1500; iter++) {
  const n = 1 + Math.floor(rnd() * 12);
  const group = Array.from({ length: n }, (_, i) => mk(i, rnd() < 0.3 ? 5 : 34));
  const voters = group.map((p) => p.name.replace(/\W+/g, ".") + "@x");
  const sessions = Array.from({ length: 1 + Math.floor(rnd() * 5) }, (_, k) => mkSession("s" + k, voters.map(() => shuffle(THEMES).slice(0, 3)), voters, { date: rnd() < 0.3 ? "2025-01-01" : "2026-10-01" }, { category: pick(["customer-escalation", "planning-and-priorities", "change-and-adoption"]) as Room["category"] }));
  const profileOf = (v: string) => group[voters.indexOf(v)];
  const b = E.bestiary({ sessions, today: "2026-10-27", profileOf });
  ok(b.sessions === sessions.length && b.votes === sessions.length * n, "bestiary counts");
  ok(DOMAINS.reduce((s, d) => s + b.split[d], 0) === 100, "bestiary split 100");
  const developed: Record<string, string[]> = {};
  for (const t of shuffle(THEMES).slice(0, 5)) developed[t] = [group[0].name];
  const g = E.gapMap(b, group, developed);
  const g2 = E.gapMap(b, group, {});
  ok(g.rows.length === 34 && new Set(g.rows.map((r) => r.theme)).size === 34, "every theme in exactly one zone");
  ok(g.rows.every((r, i) => r.zone === g2.rows[i].zone), "developed cover never changes a zone");
  ok(g.rows.every((r) => r.zone === E.zoneOf(r.highDemand, r.highSupply)), "zone follows demand and supply");
  ok(g.domains.length === 4, "domain view");
  const s0 = sessions[0];
  const rv0 = E.reveal([], E.roomLoadouts(s0.loadouts, s0.id + "-2", true));
  const mu = E.matchup({ session: s0, reveal: rv0, people: group, nameOf: (v) => profileOf(v)?.name, outcomes: [], categoryOf: () => s0.room.category, lead: group[0].name });
  const txt = JSON.stringify(mu);
  ok(dungeonTexts({ mu, rv0 }, "matchup and reveal").length === 0, `no dungeon word in Plain: ${dungeonTexts({ mu, rv0 }, "matchup and reveal").slice(0, 2)}`);
  ok(!/\bcan't\b|\bscore\b|\bcannot\b/i.test(txt), "matchup never says can't or score");
  ok(mu.allowed === (rv0.votes >= 6 && rv0.agreement !== "Scattered"), "matchup minimums");
  for (const st of mu.stretch) ok(!!st.guide && st.guide !== st.name && group.find((p) => p.name === st.guide)!.themes.some((t) => t.theme === st.theme && t.rank <= 5), "stretch always has a mentor");
  ok(mu.lead.every((c) => c.evidence.length > 0) && mu.lead.every((c) => !("score" in c)), "lead has evidence, no score");
  const plan = E.developmentPlan(g.rows, group, () => null);
  for (const gp of plan) {
    ok(gp.mentors.every((n2) => E.top5(group.find((p) => p.name === n2)!).includes(gp.theme)), "mentors have it in Top 5");
    ok(gp.learners.every((l) => l.rank >= 6 && l.rank <= 17), "learners are ranks 6-17");
    for (let i = 1; i < gp.learners.length; i++) ok(gp.learners[i].rank >= gp.learners[i - 1].rank, "learners ordered by rank");
  }
  // Load risk
  const dec = sessions.map((s, k) => ({ ...s, room: { ...s.room, category: (["customer-escalation", "planning-and-priorities", "change-and-adoption", "ethics-and-trust"] as const)[k % 4] }, decisions: [{ name: group[0].name, role: "lead" as const, date: "2026-10-27" }] }));
  const lr = E.loadRisk(dec);
  ok(lr.some((x) => x.name === group[0].name) === (new Set(dec.map((s) => s.room.category)).size >= 3), "load risk at 3 categories");
  // Totals carry no names or addresses
  const row = E.totalsRow(s0, "rand", rv0);
  const rowTxt = JSON.stringify(row);
  ok(!voters.some((v) => rowTxt.includes(v)) && !group.some((p) => rowTxt.includes(p.name)), "totals have no names or addresses");
  ok(E.total(row.points) === rv0.total, "totals keep points");
}

/* ---------- Authoring checks ---------- */
const good = { title: "Outage", happening: ROOM_TEXT, involved: "", stakes: "", success: "", constraints: "", approaches: [
  { id: "A" as const, text: "Call the customer's project lead and agree on the next update.", domain: "Relationship Building" as Domain },
  { id: "B" as const, text: "Pull the two engineering groups into one call and set owners.", domain: "Executing" as Domain },
  { id: "C" as const, text: "Brief your executive sponsor before the CIO reaches them again.", domain: "Influencing" as Domain },
  { id: "D" as const, text: "Map what failed and the likely causes before the customer call.", domain: "Strategic Thinking" as Domain },
] };
ok(E.checkRoom(good, ["Priya Shah"]).filter((f) => f.level === "must fix").length === 0, `golden room passes ${JSON.stringify(E.checkRoom(good, []))}`);
ok(E.checkRoom({ ...good, happening: good.happening + " Ask Priya." }, ["Priya Shah"]).some((f) => /real name/.test(f.text)), "real name is must fix");
ok(E.checkRoom({ ...good, happening: good.happening.replace("What would you do in the next hour?", "Plan the next hour.") }, []).some((f) => /would/.test(f.text)), "ends on would");
ok(E.checkRoom({ ...good, happening: good.happening.replace("You own", "Use your Woo. You own") }, []).some((f) => f.level === "must fix" && /Woo/.test(f.text)), "theme name must fix");
ok(E.checkRoom({ ...good, happening: good.happening.replace("You own", "Focus on it. You own") }, []).some((f) => f.level === "check" && /Focus/.test(f.text)), "common word is check");
ok(E.checkRoom({ ...good, approaches: good.approaches.map((x, i) => (i === 0 ? { ...x, text: x.text + " Build the relationship." } : x)) }, []).some((f) => /cue word/.test(f.text)), "cue word in one option");
ok(E.checkRoom({ ...good, approaches: good.approaches.map((x, i) => (i === 0 ? { ...x, text: x.text + " ".repeat(1) + "word ".repeat(20) } : x)) }, []).some((f) => /15 words/.test(f.text)), "option lengths within 15 words");
ok(E.packPressures([{ pressures: ["time", "conflict"] }]).missing.length === 6, "pack pressures");

console.log(`${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
