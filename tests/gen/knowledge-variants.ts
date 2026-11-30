import { THEME_DOMAIN, DOMAINS, firstName, isPartialProfile, type Person, type RankedTheme, type Pairing } from "@/lib/roster";
import { suggestStyle, lensTip, safetyPrompts, STAGES } from "@/lib/coaching";
import { staffing, WORK_NEEDS, frictionBetween, changeGroups, newcomerFit, recognitionStyle, recommendExercises, firstOneOnOneQuestions, allianceNextMove, fitForWork } from "@/lib/playbook";
import { mccForPerson, connectPrep, keepRethink, coachingFlow, decisionCheck, leaderProfile, principleShares, bringsPrinciple, teamMcc, READINESS, COACHING_PURPOSES, principleScores } from "@/lib/leadership";
import { dominantDomains } from "@/lib/theme-parse";
import { pairInsights } from "@/lib/partners";
import { thisWeek } from "@/lib/this-week";
import type { DevelopmentPlan } from "@/lib/development";
import type { PersonNotes } from "@/lib/manager-notes";
import { briefing, coverage, depthLabel, depthNote, knowledgeOf, lesserDomain, lesserThemes, mirrorThemes, reportActions, reportLine, strainSigns } from "@/lib/knowledge";
import { drainingFor, placeForChange } from "@/lib/playbook";
import type { PersonInsights } from "@/lib/insights-store";

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const seenFail = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seenFail.has(k)) { seenFail.add(k); console.log("✗", what); } } };
let seed = 2026;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const rank = (p: Person, t: string) => p.themes.find((x) => x.theme === t)?.rank ?? 99;

function mk(i: number, len: number, tie: boolean): Person {
  let order = shuffle(THEMES);
  if (tie && len >= 4) {
    // force a 2-2(-1) domain tie in the top 5
    const [d1, d2] = shuffle(DOMAINS);
    const a = order.filter((t) => THEME_DOMAIN[t] === d1).slice(0, 2), b = order.filter((t) => THEME_DOMAIN[t] === d2).slice(0, 2);
    const rest = order.filter((t) => !a.includes(t) && !b.includes(t) && THEME_DOMAIN[t] !== d1 && THEME_DOMAIN[t] !== d2);
    order = [...a, ...b, ...rest, ...order.filter((t) => !a.includes(t) && !b.includes(t) && !rest.includes(t))];
  }
  const themes: RankedTheme[] = order.slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  const consent = [ "2026-03-01", "yes", "" ][i % 3]!;
  return { name: `P${i} Ñame-${len}`, themes, dominantDomains: dominantDomains(themes), consentDate: consent };
}
const agreement = /(^|\. )[A-Z][\w-]+ (often show up|tend to )|\b(\w+) and (\w+) (often shows up|tends to )|^Model: Model\b|Recharge: [A-Z]/;
const bad = /undefined|NaN|null|\[object|\s{2,}| ,| \.(?!\.)|\(\s*\)|#99\b|#0\b|\b1 (crawlers|people|themes|days|quests|follow-ups)\b|\bthemes? 6–[1-5]\b|^\s*$/;
const TEAMWORD = /\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/;
function scan(o: unknown, where: string) {
  if (typeof o === "string") { ok(!TEAMWORD.test(o), `team wording ${where}: "${o}"`); ok(!agreement.test(o), `agreement ${where}: "${o}"`); return ok(!bad.test(o), `${where}: "${o}"`); }
  if (Array.isArray(o)) return o.forEach((x) => scan(x, where));
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!["person", "fit", "a", "b", "group"].includes(k)) scan(v, `${where}.${k}`);
}

const LENGTHS = Array.from({ length: 34 }, (_, i) => i + 1);
let people_n = 0;
for (let trial = 0; trial < 160; trial++) {
  const size = [1, 2, 3, 5, 8, 16, 40][trial % 7]!;
  const people = Array.from({ length: size }, (_, i) => mk(trial * 100 + i, LENGTHS[(trial * 7 + i * 13) % 34]!, (trial + i) % 4 === 0));
  people_n += size;
  const pairings: Pairing[] = size > 1 ? [
    { key: "a", names: [people[0]!.name, people[1]!.name], date: "2026-05-01", status: "active", checkIn: ["", "2026-10-20", "2026-11-30"][trial % 3]!, endedOn: "" },
    { key: "b", names: [people[0]!.name, people[size - 1]!.name], date: "", status: "ended", checkIn: "", endedOn: "2026-09-01" },
  ] : [];
  const statuses = ["none", "not-started", "in-progress", "overdue", "done"] as const;
  const plans: DevelopmentPlan[] = people.flatMap((p, i) => {
    const st = statuses[(trial + i) % 5]!;
    if (st === "none") return [];
    return [{ person: p.name, goal: "Lead the review", leadTheme: p.themes[0]!.theme, approach: "", partner: "", email: "", keyResult: i % 2 ? "KR1" : "", calendarEventId: "", calendarFor: "", calendarLink: "", checkIn: st === "overdue" ? "2026-10-01" : st === "done" ? "" : "2026-10-25", status: st === "overdue" ? "in-progress" : st, updatedAt: "" }];
  });
  const notes: Record<string, PersonNotes> = {};
  people.forEach((p, i) => { if (i % 2) notes[p.name.toLowerCase()] = { notes: i % 4 === 1 ? [{ id: "n", date: "2026-09-01", talked: "x", quest: "", followUps: [{ id: "f", text: "Send deck", done: false }] }] : [], recognitions: i % 3 ? [{ id: "r", date: "2026-10-10", how: "Thanks" }] : [], readiness: i % 5 ? { level: READINESS[i % 4]!.id, date: "2026-10-01" } : null }; });

  for (const p of people) {
    const n = p.themes.length;
    ok(p.dominantDomains.length >= 1, `dominant domain exists for ${n} themes`);
    ok(isPartialProfile(p) === (n < 34), `partial flag for ${n} themes`);
    for (const r of [...READINESS.map((x) => x.id), ""] as const) scan(mccForPerson(p, r, `${recognitionStyle(p).label}. ${recognitionStyle(p).how}`), `mcc[${n}]`);
    const cp = connectPrep(p, pairings); scan(cp, `connect[${n}]`);
    const top3 = p.themes.filter((t) => t.rank <= 3).map((t) => t.theme);
    ok(top3.every((t) => cp.circles[0]!.prompts[1]!.includes(t)), `connect cites real top ${Math.min(3, n)} for ${n}-theme profile`);
    const kr = keepRethink(p); scan(kr, `keepRethink[${n}]`);
    ok(kr.keep.length === Math.min(2, n) && kr.keep.every((k) => rank(p, k.theme) <= 5), `keep/rethink count for ${n} themes`);
    for (const c of COACHING_PURPOSES) { const f = coachingFlow(p, c.id); scan(f, `coach.${c.id}[${n}]`); ok(f.steps[2]!.lines[0]!.includes(p.themes[0]!.theme), `coach cites #1 (${n})`); }
    scan(firstOneOnOneQuestions(p), `firstQs[${n}]`);
    ok(firstOneOnOneQuestions(p)[0]!.includes(firstName(p.name)), `first question names them (${n})`);
    const lp = leaderProfile(p); scan(lp, `leader[${n}]`);
    ok(lp.pillars.every((pl) => pl.natural.every((t) => rank(p, t) <= 10)), `leader naturals in top 10 (${n})`);
    scan(newcomerFit(p, people), `newcomer[${n}]`);
    scan(recognitionStyle(p), `recognize[${n}]`);
    const pr = bringsPrinciple(p); const sc = principleScores(p);
    ok(pr === null ? Object.values(sc).every((v) => v === 0) : sc[pr] === Math.max(...Object.values(sc)), `principle choice matches scores (${n})`);
    const plan = plans.find((x) => x.person === p.name);
    scan(suggestStyle(plan, false), `style[${n}]`);
    for (const d of DOMAINS) scan(lensTip(d, p.dominantDomains[0]!), `lens[${n}]`);
  }
  // ---- knowledge layer ----
  const insights: Record<string, PersonInsights> = {};
  people.forEach((p, i) => {
    if (i % 3 === 0) insights[p.name] = { name: p.name, source: "x.pdf", importedOn: "2026-10-01", themes: Object.fromEntries(p.themes.slice(0, Math.min(10, p.themes.length)).filter((_, j) => j % 2 === 0).map((t) => [t.theme, { thrive: "", unique: `You ${t.theme.toLowerCase()} well. More text.`, succeed: `Your ${t.theme} helps the team. Also more.`, actions: [`Use ${t.theme} weekly. Extra.`], blindSpots: [`Watch ${t.theme} overuse. Extra.`] }])) };
  });
  const me = people[size - 1]!;
  for (const p of people) {
    const n = p.themes.length;
    const k = knowledgeOf(p, { plans, notes: notes[p.name.toLowerCase()] ?? { notes: [], recognitions: [], readiness: null }, insights: insights[p.name], pairings });
    for (const self of [false, true]) {
      const dn = depthNote(p, self); scan(dn, `depthNote[${n},${self}]`);
      ok(n >= 34 ? /full ranking/.test(dn) : !/full ranking/.test(dn), `depthNote claims match depth (${n})`);
      ok(n < 34 ? dn.includes(String(n)) : true, `depthNote states the real count (${n})`);
      ok(self ? !/\btheir\b|\bthem\b|P\d+/.test(dn) : !/\byour\b/i.test(dn), `depthNote person (${n}, self=${self}): ${dn}`);
    }
    scan(depthLabel(p), "depthLabel");
    ok(n >= 34 ? lesserThemes(p).length === 10 : lesserThemes(p).length === 0, `lesser themes only for full (${n})`);
    ok(n >= 34 || lesserDomain(p) === null, `lesser domain only for full (${n})`);
    const b = briefing(k, me); scan(b.lines, `briefing[${n}]`);
    ok(n >= 34 || !b.lines.some((l) => l.label === "Lower on their list"), `no 'lowest' claims for partial (${n})`);
    ok(b.lines[b.lines.length - 1]!.label === "What's on file", "briefing ends with what's on file");
    ok(!k.plan || b.lines.some((l) => l.label === "Their quest" && l.text.includes(k.plan!.goal)), "briefing cites the real quest");
    ok(k.followUps.length === 0 || b.lines.some((l) => l.label === "Close the loop"), "briefing carries follow-ups");
    ok(p.name === me.name || b.lines.some((l) => l.label === "You and them") === !!(me.dominantDomains[0] && p.dominantDomains[0]), "lens only with both profiles");
    const acts = reportActions(k, 3); scan(acts, "reportActions");
    ok(insights[p.name] ? true : acts.length === 0, "no report quotes without a report");
    ok(acts.every((a) => rank(p, a.theme) <= 10 && !!insights[p.name]?.themes[a.theme]), "report actions from their own top-10 sections");
    for (const t of p.themes.slice(0, 5)) { const l = reportLine(k, t.theme, "blindSpot"); ok(!l || !!insights[p.name]?.themes[t.theme], "report line only from their report"); scan(l || "none", "reportLine"); }
    scan(strainSigns(k), `strain[${n}]`);
    for (const q of people) {
      if (q === p) continue;
      const ms = mirrorThemes(p, q);
      ok(ms.length === 0 || (p.themes.length >= 34 && q.themes.length >= 34), "mirrors only for two full rankings");
      ok(ms.every((m) => m.highRank <= 5 && m.lowRank >= 30 && rank(m.high, m.theme) === m.highRank && rank(m.low, m.theme) === m.lowRank), "mirror ranks are real");
      break;
    }
  }
  const pf = placeForChange(people);
  ok(pf.groups.reduce((x, g) => x + g.people.length, 0) + pf.askFirst.length === size, `change placement covers everyone (${size})`);
  ok(pf.askFirst.every((p) => p.themes.length < 34), "ask-first only for partial profiles");
  for (const nd of WORK_NEEDS) {
    const dr = drainingFor(people, [nd.id]);
    ok(dr.every((d) => d.person.themes.length >= 34 && d.low.every((l) => l.rank >= 25 && rank(d.person, l.theme) === l.rank)), `draining only from real lowest ranks (${nd.id})`);
  }
  const cv = coverage(people); scan(cv.note, "coverage");
  ok(cv.full === people.filter((p) => p.themes.length >= 34).length, "coverage counts full rankings");
  scan(decisionCheck(people), `decision[${size}]`);
  scan(principleShares(people).champions && Object.values(principleShares(people).share).map(String), `principles[${size}]`);
  ok(Math.abs(Object.values(principleShares(people).share).reduce((a, b) => a + b, 0) - 1) < 1e-9 || people.every((p) => Object.values(principleScores(p)).every((v) => v === 0)), `principle shares sum to 100% (${size})`);
  const groups = changeGroups(people);
  ok(groups.reduce((s, g) => s + g.people.length, 0) === size, `change groups cover everyone (${size})`);
  for (const nd of WORK_NEEDS) { const st = staffing(people, [nd.id]); scan(st.natural.map((f) => f.natural.map((t) => `${t.theme} #${t.rank}`).join(", ") || "none"), `staffing[${size}]`); ok(st.stretch.every((f) => f.growth.every((t) => t.rank >= 6 && t.rank <= 17)), "stretch range (growth zone 6-17, ADR)"); fitForWork(people, [nd.id]); }
  if (size > 1) { const fr = frictionBetween(people[0]!, people[1]!); scan(fr.tensions.map((t) => t.where + t.bridge), "friction"); }
  for (const s of ["", ...STAGES.map((x) => x.id)] as const) scan(recommendExercises(people, s).map((e) => e.title), "exercises");
  for (const k of [0, 1, 2, 9]) scan(teamMcc({ people, stage: "norming", overdueQuests: k, noQuest: k, needOneOnOne: k, needRecognition: k, openFollowUps: k }), `teamMcc(${k})`);
  scan(safetyPrompts({ "Strategic Thinking": 0.4, Executing: 0.1, Influencing: 0.4, "Relationship Building": 0.1 }), "safety");
  pairInsights(people, pairings);
  for (const h of pairings) scan(allianceNextMove(h, "2026-10-22") ?? "ended", "alliance");
  const wk = thisWeek(people, pairings, plans, notes, "2026-10-22");
  for (const it of wk) { scan(it.title, "week.title"); scan(it.detail, "week.detail"); if (it.person) ok(it.title.includes(firstName(it.person)), "week names person"); }
}
console.log(`people generated: ${people_n}; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
