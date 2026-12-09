// Fused CliftonStrengths × Microsoft leadership checks, across every report shape.
import { THEME_DOMAIN, DOMAINS, firstName, type Person, type RankedTheme, type Pairing, type Domain } from "@/lib/roster";
import { STAGES, TEAMING, teamingPrompts, type TeamStage } from "@/lib/coaching";
import { exercises, KICKOFF, PATH_NEEDS, SAY_IT_STRAIGHT, STEP_IN, WORK_NEEDS, kickoffFor, onboardingPlan, recommendExercises, allianceNextMove } from "@/lib/playbook";
import {
  DECISION_STEPS, PLAYER_COACH, PRINCIPLES, READINESS, STANCE, TENSIONS, TRANSFER_JUDGMENT,
  bringsPrinciple, careAndClarity, connectPrep, leaderChecks, leaderProfile, lenses, pillars, mccForPerson, myTensions, ownLoad, principleScores, teamMcc, principleShares,
} from "@/lib/leadership";
import { PRACTICES, naturalPractices, partyPractices, practiceFits, practiceWithThemes } from "@/lib/practices";
import { circlesOfImpact } from "@/lib/company-model";
import { PATHS, PATH_NOTE, campaign, campaignQuest, isCampaignQuest, circleGap, circleName, circleTally, pathMoves, pathName, type CircleId, type PathId } from "@/lib/paths";
import { briefing, knowledgeOf } from "@/lib/knowledge";
import { weight } from "@/lib/playbook";
import { dominantDomains } from "@/lib/theme-parse";
import { RELEASES } from "@/lib/versions";
import type { PersonNotes, ReadinessLevel, Recognition } from "@/lib/manager-notes";
import { eachString } from "./lib/walk";

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const seenFail = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seenFail.has(k)) { seenFail.add(k); console.log("✗", what); } } };
let seed = 7331;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const rankOf = (p: Person, t: string) => p.themes.find((x) => x.theme === t)?.rank ?? 99;

function mk(i: number, len: number): Person {
  const order = shuffle(THEMES);
  const themes: RankedTheme[] = order.slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  const names = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Anna van der Berg", "Ama Mensah"];
  return { name: `${names[i % names.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: i % 2 ? "2026-03-01" : "" };
}

const TEAMWORD = /\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/;
const agreement = /(^|\. )[A-Z][\w-]+ (often show up|tend to )|\b(\w+) and (\w+) (often shows up|tends to )/;
const bad = /undefined|NaN|null|\[object|\s{2,}| ,| \.(?!\.)|\(\s*\)|#99\b|#0\b|\b1 (crawlers|people|themes|days|quests|follow-ups)\b|^\s*$|\.\.(?!\.)|: :|\?\./;
const doubled = /\b(\w+) \1\b/i;
function scan(o: unknown, where: string): void {
  eachString(o, (s, at) => {
    ok(!bad.test(s), `${at}: "${s}"`);
    ok(!agreement.test(s), `agreement ${at}: "${s}"`);
    ok(!TEAMWORD.test(s), `team wording ${at}: "${s}"`);
    ok(!doubled.test(s.replace(/\b(that|had) \1\b/gi, "")), `doubled word ${at}: "${s}"`);
  }, where, ["person", "practice", "id", "principle", "phase", "themes", "pull", "stages", "gap"]);
}

/* ---------- Static content ---------- */
scan(PRACTICES.map((p) => [p.label, p.how, p.ask, p.habit]), "practices");
scan(pillars(), "pillars");
scan(PATHS.map((p) => [p.game, p.label, p.detail, p.moves.map((m) => m.text), p.reflect, pathName(p)]), "paths");
scan(circlesOfImpact().map((c) => [c.game, c.label, c.hint, circleName(c.id)]), "circles");
scan([PATH_NOTE, TRANSFER_JUDGMENT, ...PLAYER_COACH, ...DECISION_STEPS, ...STEP_IN, ...SAY_IT_STRAIGHT], "lists");
scan(lenses(), "lenses"); scan(leaderChecks(), "checks"); scan(STANCE, "stance"); scan(KICKOFF, "kickoff");
scan(TENSIONS.map((t) => [t.label, t.risk, t.move]), "tensions");
scan(TEAMING, "teaming"); scan(exercises().map((e) => [e.title, e.why, e.steps]), "exercises");
for (const r of RELEASES) scan([r.name, r.summary, ...r.items.map((w) => [w.title, w.text])], `release ${r.version}`);
for (const t of THEMES) ok(PRACTICES.some((p) => p.themes.includes(t)), `every theme carries a practice: ${t}`);
for (const p of PRACTICES) ok(p.themes.every((t) => THEMES.includes(t)), `practice themes are real: ${p.label}`);
for (const pr of PRINCIPLES) ok(PRACTICES.filter((p) => p.principle === pr.id).length === 3, `three practices per principle: ${pr.label}`);
for (const t of TENSIONS) ok(t.pull.every((x) => THEMES.includes(x)), `tension themes are real: ${t.label}`);
ok(exercises().every((e) => TEAMING.some((t) => t.id === e.phase)), "every exercise has a teaming phase");
for (const ph of TEAMING) ok(exercises().some((e) => e.phase === ph.id), `exercises exist for ${ph.label}`);
for (const [pid, ids] of Object.entries(PATH_NEEDS)) ok(ids.every((id) => WORK_NEEDS.some((n) => n.id === id)), `path needs are real work needs: ${pid}`);
ok(PATHS.every((p) => p.id in PATH_NEEDS), "every path maps to work that moves it forward");
// Named aspiration nudges read naturally for any number of crawlers.
const NAMES = ["Zoë", "José", "李", "Ola", "Mary-Jane", "Siobhan"];
for (let n = 1; n <= NAMES.length; n++) {
  const line = teamMcc({ people: [], stage: "", overdueQuests: 0, noQuest: 0, needOneOnOne: 0, needRecognition: 0, openFollowUps: 0, needPath: n, needPathNames: NAMES.slice(0, n) }).care[0]!;
  const expect = n === 1 ? "Ask Zoë what" : n === 2 ? "Ask Zoë and José what" : n === 3 ? "Ask Zoë, José and 李 what" : `Ask Zoë, José, 李 and ${n - 3} more what`;
  ok(line.startsWith(expect), `named path nudge for ${n}: ${line}`);
  scan(line, `path nudge ${n}`);
}

/* ---------- Every report shape ---------- */
const READY: (ReadinessLevel | null)[] = [null, ...READINESS.map((r) => r.id)];
const PATH_IDS: (PathId | null)[] = [null, ...PATHS.map((p) => p.id)];
const SIZES = [1, 2, 3, 5, 8, 13, 30];
let people_n = 0;
for (let trial = 0; trial < 120; trial++) {
  const size = SIZES[trial % SIZES.length]!;
  const people = Array.from({ length: size }, (_, i) => mk(trial * 100 + i, 1 + ((trial * 7 + i * 11) % 34)));
  people_n += size;
  const pairings: Pairing[] = size > 1 ? [{ key: "a", names: [people[0]!.name, people[1]!.name], date: ["", "2026-10-15", "2026-08-01", "2026-03-01"][trial % 4]!, status: "active", checkIn: "", endedOn: "" }] : [];

  for (const p of people) {
    const n = p.themes.length;
    // Practices come only from themes on file in their top 10.
    const fits = practiceFits(p);
    for (const f of fits) {
      ok(f.themes.every((t) => rankOf(p, t) <= 10 && f.practice.themes.includes(t)), `practice themes known and relevant (${n})`);
      ok(f.score === f.themes.reduce((s, t) => s + weight(rankOf(p, t)), 0), `practice score is the weight of its themes (${n})`);
    }
    const nat = naturalPractices(p, 9);
    ok(nat.every((f, i) => f.score > 0 && (i === 0 || nat[i - 1]!.score >= f.score)), `natural practices ranked (${n})`);
    ok(nat.length === fits.filter((f) => f.score > 0).length, `natural practices include every carried practice (${n})`);
    scan(nat.map((f) => practiceWithThemes(f)), `natural[${n}]`);
    // Principles agree with practices.
    const sc = principleScores(p);
    for (const pr of PRINCIPLES) ok(sc[pr.id] === fits.filter((f) => f.practice.principle === pr.id).reduce((s, f) => s + f.score, 0), `principle score = its practices (${n})`);
    const b = bringsPrinciple(p);
    const lp = leaderProfile(p);
    ok(lp.practices.every((f) => f.practice.principle === b), `leader edge practices sit under the principle they bring (${n})`);
    scan(lp.practices.map((f) => practiceWithThemes(f)), `leader.practices[${n}]`);
    // Tensions cite only real top-10 themes, or fall back honestly.
    const tz = myTensions(p);
    ok(tz.length >= 2 && tz.length <= 3, `2–3 tensions (${n})`);
    for (const t of tz) {
      scan([t.label, t.text, t.move], `tension[${n}]`);
      if (t.mine) {
        const cited = t.text.replace(/^Your /, "").split(/ may | can /)[0]!.split(" and ");
        const def = TENSIONS.find((x) => x.label === t.label)!;
        ok(cited.every((c) => rankOf(p, c) <= 10 && def.pull.includes(c)), `tension cites their own top-10 theme (${n}): ${t.text}`);
      } else ok(t.text === "Common for every manager.", `fallback tension is labeled (${n})`);
    }
    const care = careAndClarity(p, "Sam");
    scan(care, `care&clarity[${n}]`);
    if (care.length === 3) ok(rankOf(p, care[2]!.split(" ")[1]!) <= 10, `care&clarity cites a known theme (${n})`);
    scan(ownLoad(p), `ownLoad[${n}]`);
    for (const party of ["party", "guild"]) for (const buddy of [undefined, "Ama"]) {
      const ob = onboardingPlan(p, party, buddy);
      scan(ob.map((x) => [x.when, x.steps]), `onboarding[${n}]`);
      ok(ob.map((x) => x.phase).join() === "align,act,adapt", `onboarding runs align, act, adapt (${n})`);
      ok(n >= 5 || ob[0]!.steps[1]!.startsWith(`Ask ${firstName(p.name)} how they like to start`), `onboarding stays generic when little is on file (${n})`);
      ok(ob[0]!.steps[0]!.includes(`the ${party}'s`), `onboarding uses the scope word (${n})`);
    }
    for (const r of READY) for (const pa of PATH_IDS) scan(kickoffFor(firstName(p.name), r, pa), `kickoff[${n}]`);
    for (const pa of PATH_IDS) {
      const cp = connectPrep(p, pairings, pa);
      scan(cp, `connect[${n}]`);
      ok(cp.questions.length === 6 && cp.circles.map((c) => c.id).join() === "solo,assist,combo", `connect: three circles, six questions (${n})`);
      ok(cp.circles[0]!.title.startsWith("Solo (") && cp.circles[1]!.title.startsWith("Assist (") && cp.circles[2]!.title.startsWith("Combo ("), `connect circles carry the original wording (${n})`);
      for (const r of [...READINESS.map((x) => x.id), ""] as const) {
        const m = mccForPerson(p, r, "Specific and about the work. Point to exactly what they delivered.", pa);
        scan(m, `mcc[${n}]`);
        ok(m.care[2]!.label === "Recharge" && m.care[m.care.length - 1]!.label === "What they want next", `mcc care keeps recharge third and ends with what they want next (${n})`);
      }
      const k = knowledgeOf(p, { plans: [], notes: { notes: [], recognitions: [], readiness: null, path: pa ? { id: pa, date: "2026-10-01" } : null }, insights: undefined, pairings });
      const bl = briefing(k, people[0]);
      scan(bl.lines, `briefing[${n}]`);
      ok(!!pa === bl.lines.some((l) => l.label === "Their path"), `briefing mentions the path only when set (${n})`);
    }
    for (const path of PATHS) {
      const mv = pathMoves(p, path.id, 3);
      ok(mv.length === Math.min(3, path.moves.length), `path moves count (${n})`);
      for (const m of mv) {
        const def = path.moves.find((x) => x.text === m.text)!;
        const allowed = PRACTICES.filter((pr) => def.practices.includes(pr.id)).flatMap((pr) => pr.themes);
        ok(m.because.every((t) => rankOf(p, t) <= 10 && allowed.includes(t)), `path move reasons are their own known themes (${n})`);
      }
      const fl = campaign(p, path.id);
      ok(fl.length === 3 && fl.every((f) => f.steps.length >= 3), `campaign has three full floors (${n})`);
      scan(fl.map((f) => [f.days, f.title, f.steps]), `campaign[${n}]`);
      const q = campaignQuest(p, path.id);
      scan([q.goal, ...q.approach.split("\n").filter(Boolean)], `quest[${n}]`);
      ok(isCampaignQuest(q.goal, q.approach) && isCampaignQuest("90-day expedition: A path a gone Skin renamed", q.approach), `a campaign's quest is known as one, by its approach too when a gone Skin renamed the path (#45) (${n})`);
      ok(new Set(fl.flatMap((f) => f.steps)).size === fl.flatMap((f) => f.steps).length, `campaign never repeats a step (${n})`);
      ok(q.goal.includes(path.game) && (q.leadTheme === "" || p.themes.some((t) => t.theme === q.leadTheme)), `campaign quest is real (${n})`);
    }
  }

  // Party level: carriers are exactly the crawlers whose top 10 holds a practice theme.
  const pp = partyPractices(people);
  for (const row of pp) {
    const expect = people.filter((x) => row.practice.themes.some((t) => rankOf(x, t) <= 10)).map((x) => x.name).sort();
    ok(JSON.stringify(row.carriers.map((c) => c.person.name).sort()) === JSON.stringify(expect), `carriers are exact (${size})`);
  }
  const tp = principleShares(people);
  ok(Math.abs(Object.values(tp.share).reduce((a, b) => a + b, 0) - 1) < 1e-9 || people.every((x) => Object.values(principleScores(x)).every((v) => v === 0)), `principle shares sum to 100% (${size})`);
  for (const pr of PRINCIPLES) ok(tp.champions[pr.id].every((c) => pp.some((row) => row.practice.principle === pr.id && row.carriers.some((x) => x.person.name === c.name))), `principle champions carry one of its practices (${size})`);

  for (const st of ["", ...STAGES.map((s) => s.id)] as (TeamStage | "")[]) {
    const ex = recommendExercises(people, st);
    ok(ex.length === 3 && new Set(ex).size === 3, `three distinct battle exercises (${size}, ${st})`);
    ok(new Set(ex.map((e) => e.phase)).size >= 2, `battle picks span at least two teaming phases (${size}, ${st})`);
    for (let r = 0; r < 4; r++) {
      const raw = DOMAINS.map(() => rnd());
      const sum = raw.reduce((a, b) => a + b, 0);
      const share = Object.fromEntries(DOMAINS.map((d, i) => [d, raw[i]! / sum])) as Record<Domain, number>;
      const tpz = teamingPrompts(share, st, size);
      scan(Object.values(tpz), `teaming[${size}]`);
      if (size < 2) ok(!/each crawler|Pair crawlers|ask someone/.test(tpz.act + tpz.align), `teaming fits a party of one (${st})`);
    }
  }
  for (const k of [0, 1, 2, 9]) {
    const tm = teamMcc({ people, stage: "norming", overdueQuests: k, noQuest: k, needOneOnOne: k, needRecognition: k, openFollowUps: k, needPath: k });
    scan(tm, `teamMcc(${k})`);
    ok(tm.care.length <= 4 && tm.care[tm.care.length - 1]!.includes("Microsoft CARES"), `care keeps the CARES line (${k})`);
    ok(k !== 1 || tm.care.some((c) => c.startsWith("Ask 1 crawler what")), "singular path nudge");
  }
  for (const h of pairings) scan(allianceNextMove(h, "2026-10-22") ?? "ended", "alliance");
}

/* ---------- Circles of impact ---------- */
for (let r = 0; r < 500; r++) {
  const log: Recognition[] = Array.from({ length: Math.floor(rnd() * 6) }, (_, i) => {
    const c = (["solo", "assist", "combo", undefined] as (CircleId | undefined)[])[Math.floor(rnd() * 4)];
    return { id: `r${i}`, date: "2026-10-01", how: "Thanks", ...(c ? { circle: c } : {}) };
  });
  const t = circleTally(log);
  ok(t.solo + t.assist + t.combo === log.filter((x) => x.circle).length, "tally counts tagged recognition");
  const g = circleGap(t);
  const total = t.solo + t.assist + t.combo;
  ok(total < 2 ? g === null : g === null ? t.solo > 0 && t.assist > 0 && t.combo > 0 : t[g] === 0, "gap is the first empty circle once two are tagged");
}
const emptyNotes: PersonNotes = { notes: [], recognitions: [], readiness: null, path: null };
ok(!!emptyNotes, "notes shape");

console.log(`people generated: ${people_n}; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
