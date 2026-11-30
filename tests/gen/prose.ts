// Runs under every company file.
import { THEME_DOMAIN, DOMAINS, firstName, type Person, type RankedTheme, type Pairing, type Domain } from "@/lib/roster";
import { staffing, WORK_NEEDS, frictionBetween, newcomerFit, firstOneOnOneQuestions } from "@/lib/playbook";
import { connectPrep, keepRethink, coachingFlow, decisionCheck, leaderProfile, teamMcc, mccForPerson, COACHING_PURPOSES } from "@/lib/leadership";
import { dominantDomains } from "@/lib/theme-parse";
import { thisWeek } from "@/lib/this-week";
import type { PersonNotes } from "@/lib/manager-notes";
import type { DevelopmentPlan } from "@/lib/development";
import { CIRCLE_IDS, foreignWords, literal } from "./lib/company";
import { flexFor, pairPrinciples } from "@/lib/flex";
import { campaign } from "@/lib/paths";
import { GLOSSARY, LOOP } from "@/lib/handbook-content";

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const ok = (cond: boolean, what: string) => { checks++; if (!cond) { fails++; if (fails <= 30) console.log("✗", what); } };
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const FIRST = ["Zoë", "José", "Anna", "Siobhan", "Ama", "Priyanka", "Kim", "Ola", "Mary-Jane", "Nguyễn", "Lars", "Fatima"];
function mk(i: number): Person {
  const len = [5, 10, 34][Math.floor(rnd() * 3)]!;
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${FIRST[i % FIRST.length]} Test${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: "2026-01-01" };
}
const rank = (p: Person, t: string) => p.themes.find((x) => x.theme === t)?.rank ?? 99;
// Grammar rules for any generated sentence
const grammar = (s: string, where: string) => {
  ok(!/\b1 (crawlers|people|follow-ups|themes|days|quests|guilds)\b/.test(s), `plural "1 Xs" in ${where}: ${s}`);
  ok(!/\b([02-9]|\d{2,}) (crawler|follow-up|theme|day|quest|guild)\b(?![-\w])(?! check-ins)/.test(s), `missing plural in ${where}: ${s}`);
  ok(!/ {2,}| ,| \.|\.\.(?!\.)|\(\s*\)|undefined|NaN|\[object/.test(s), `punctuation/undefined in ${where}: ${s}`);
  ok(!foreignWords(s), `another company's model (${foreignWords(s)}) in ${where}: ${s}`);
};
const walk = (o: unknown, where: string) => {
  if (typeof o === "string") return grammar(o, where);
  if (Array.isArray(o)) o.forEach((x) => walk(x, where));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!["person", "fit", "a", "b"].includes(k)) walk(v, where);
};

for (let trial = 0; trial < 250; trial++) {
  const size = 1 + Math.floor(rnd() * 25);
  const people = Array.from({ length: size }, (_, i) => mk(trial * 40 + i));
  const pairings: Pairing[] = size > 2 ? [{ key: "k", names: [people[0]!.name, people[2]!.name], date: "2026-09-01", status: "active", checkIn: "", endedOn: "" }] : [];
  for (const p of people) {
    const top3 = p.themes.filter((t) => t.rank <= 3).map((t) => t.theme);
    // Connect prep names the person's real top 3 and real alliance partners
    const cp = connectPrep(p, pairings);
    walk(cp, "connectPrep");
    ok(cp.circles.map((c) => c.id).join() === CIRCLE_IDS.join(), `connect prep has the company file's circles for ${p.name}`);
    if (CIRCLE_IDS.length) {
      const ind = cp.circles[0]!.prompts[1]!;
      ok(top3.every((t) => ind.includes(t)), `connect prep top themes for ${p.name}`);
      const partner = pairings.find((h) => h.names.includes(p.name))?.names.find((n) => n !== p.name);
      const others0 = people.filter((x) => x.name !== p.name).map((x) => x.name);
      ok(partner ? cp.circles[1]!.prompts[0]!.includes(partner) : !others0.some((n) => cp.circles[1]!.prompts[0]!.includes(n)), `connect prep alliance partner for ${p.name}`);
      ok(cp.circles[1]!.prompts[0]!.includes(firstName(p.name)), `connect prep uses ${p.name}'s first name`);
    }
    // Keep/rethink cites only top-5 themes
    const kr = keepRethink(p);
    ok([...kr.keep, ...kr.rethink].every((k) => rank(p, k.theme) <= 5), `keep/rethink outside top 5 for ${p.name}`);
    // Coaching flow cites their #1 theme
    for (const c of COACHING_PURPOSES) {
      const f = coachingFlow(p, c.id);
      walk(f, "coaching");
      const s = f.steps.find((x) => x.title === "Use their strengths")!.lines[0]!;
      ok(s.includes(p.themes[0]!.theme), `coaching cites #1 theme for ${p.name}`);
    }
    // First duel questions cite rank-1 theme
    ok(firstOneOnOneQuestions(p).some((q) => q.includes(p.themes[0]!.theme)) && firstOneOnOneQuestions(p)[0]!.includes(firstName(p.name)), `first questions personalised for ${p.name}`);
    // Leader profile "comes naturally" themes are in their top 10
    const lp = leaderProfile(p);
    walk(lp, "leader");
    ok(lp.pillars.every((pl) => pl.natural.every((t) => rank(p, t) <= 10)), `leader natural themes top10 for ${p.name}`);
    ok(lp.overuse.every((o) => rank(p, o.theme) <= 3), `overuse themes top3 for ${p.name}`);
    // MCC "Aim <theme>" is their #1
    const m = mccForPerson(p, "capable", "x.");
    const aim = m.coach.find((l) => l.label?.startsWith("Aim "));
    ok(!aim || aim.label === `Aim ${p.themes[0]!.theme}`, `aim theme for ${p.name}`);
    walk(m, "mcc");
    // Newcomer facts
    const nf = newcomerFit(p, people);
    const others = people.filter((x) => x.name !== p.name);
    ok(nf.unique.every((u) => rank(p, u.theme) <= 10 && others.every((o) => rank(o, u.theme) > 10)), `newcomer unique themes for ${p.name}`);
    ok(nf.common.every((c) => others.filter((o) => rank(o, c.theme) <= 10).length === c.count), `newcomer shared counts for ${p.name}`);
    ok(nf.buddies.every((b) => b.why.every((w) => { const m2 = /^(\S+) \(#(\d+)\)$/.exec(w); return !m2 || rank(b.person, m2[1]!) === Number(m2[2]); })), `buddy ranks for ${p.name}`);
    walk(nf, "newcomer");
  }
  // Staffing: natural = Top 5, growth zone = 6-17
  for (const n of WORK_NEEDS.slice(0, 6)) {
    const st = staffing(people, [n.id]);
    ok(st.natural.every((f) => f.natural.every((t) => t.rank <= 5 && rank(f.person, t.theme) === t.rank && n.themes.includes(t.theme))), `staffing natural facts`);
    ok(st.stretch.every((f) => f.natural.length === 0 && f.growth.every((t) => t.rank >= 6 && t.rank <= 17)), `staffing stretch facts`);
  }
  // Friction cites each side's own themes
  if (size > 1) {
    const fr = frictionBetween(people[0]!, people[1]!);
    ok(fr.tensions.every((t) => rank(people[0]!, t.aTheme) <= 10 && rank(people[1]!, t.bTheme) <= 10), "friction sides");
    ok(fr.shared.every((t) => rank(people[0]!, t) <= 10 && rank(people[1]!, t) <= 10), "friction shared");
  }
  // Decision check: "team leads with" = the two most common lead domains
  const dc = decisionCheck(people);
  const counts = Object.fromEntries(DOMAINS.map((d) => [d, people.filter((p) => (p.dominantDomains[0] ?? p.themes[0]!.domain) === d).length])) as Record<Domain, number>;
  const maxc = Math.max(...Object.values(counts));
  ok(counts[dc.heavy[0]!] === maxc, "decision heavy domain is the most common");
  ok(dc.roles.every((r) => !r.person || r.themes.some((t) => rank(r.person!, t) <= 34)), "decision roles grounded in themes");
  // Team MCC counts read correctly at 0, 1 and many
  for (const n of [0, 1, 2, 7]) walk(teamMcc({ people, stage: "", overdueQuests: n, noQuest: n, needOneOnOne: n, needRecognition: n, openFollowUps: n }), `teamMcc(${n})`);
  // This week: counts, names and due phrasing
  const notes: Record<string, PersonNotes> = {};
  const plans: DevelopmentPlan[] = people.slice(0, 3).map((p, i) => ({ person: p.name, goal: "Ship the thing", leadTheme: p.themes[0]!.theme, approach: "", partner: "", email: "", keyResult: "", calendarEventId: "", calendarFor: "", calendarLink: "", checkIn: ["2026-10-22", "2026-10-23", "2026-10-25"][i]!, status: "in-progress", updatedAt: "" }));
  if (people[0]) notes[people[0].name.toLowerCase()] = { notes: [{ id: "a", date: "2026-10-01", talked: "", quest: "", followUps: [{ id: "f", text: "Do X", done: false }] }], recognitions: [], readiness: null };
  const wk = thisWeek(people, pairings, plans, notes, "2026-10-22");
  for (const it of wk) {
    grammar(it.title + " " + it.detail, "thisWeek");
    if (it.person) ok(it.title.includes(firstName(it.person)), `this-week title names ${it.person}`);
  }
  if (size >= 3) {
    const good = wk.some((i) => i.detail === "Due today.") && wk.some((i) => i.detail === "Due tomorrow.") && wk.some((i) => i.detail === "Due in 3 days.");
    if (!good && fails < 3) console.log("WK", JSON.stringify(wk.filter((i) => i.kind.startsWith("quest")).map((i) => i.detail)));
    ok(good, "due phrasing today/tomorrow/in N days");
  }
  ok(!wk.some((i) => /1 open follow-ups/.test(i.title)), "1 open follow-up singular");
}
/* ---------- Worked examples: Principle prose follows the company file ---------- */
// Strongest principles worked by hand from each company file (weights #1 = 4, #2–5 = 3):
// Ana and Cara: Deliver success at Microsoft, Get results at the test company. Ben: Create clarity, Set direction.
{
  const crawler = (name: string, themes: string[]): Person => ({ name, themes: themes.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })), dominantDomains: [], consentDate: "" });
  const ana = crawler("Ana Reyes", ["Focus", "Achiever", "Discipline"]);
  const ben = crawler("Ben Okafor", ["Strategic"]);
  const cara = crawler("Cara Lind", ["Achiever", "Discipline", "Focus"]);
  const same = flexFor(ana, cara).principles;
  ok(same === literal({
    microsoft: "You share a strongest principle: deliver success. Lean on others in the party for the other two.",
    "test-company": "You share a strongest principle: get results. Lean on others in the party for the other four.",
  }), `flex: a shared strongest principle counts the others (${same})`);
  const differ = flexFor(ana, ben).principles;
  ok(differ === literal({
    microsoft: "Your strongest principle is deliver success; Ben's is create clarity. Let them lead when that's what's needed.",
    "test-company": "Your strongest principle is get results; Ben's is set direction. Let them lead when that's what's needed.",
  }), `flex: two strongest principles (${differ})`);
  const pairSame = pairPrinciples(ana, cara);
  ok(pairSame === literal({
    microsoft: "Both have the same strongest principle, deliver success. Bring in someone who covers the other two.",
    "test-company": "Both have the same strongest principle, get results. Bring in someone who covers the other four.",
  }), `alliance: a shared strongest principle counts the others (${pairSame})`);
  const pairDiffer = pairPrinciples(ana, ben);
  ok(pairDiffer === literal({
    microsoft: "Ana's strongest principle is deliver success; Ben's is create clarity. Two of the three in one alliance.",
    "test-company": "Ana's strongest principle is get results; Ben's is set direction. Two of the five in one alliance.",
  }), `alliance: two strongest principles out of the model's count (${pairDiffer})`);
  const floor1 = campaign(ana, "lead")[0]!.steps[0]!;
  ok(floor1 === literal({
    microsoft: "Pick one important live outcome, and map it to create clarity, generate energy and deliver success.",
    "test-company": "Pick one important live outcome, and map it to set direction, grow people, get results, speak plainly and serve customers.",
  }), `campaign: floor 1 maps to every Principle (${floor1})`);
  const strongest = GLOSSARY.find((g) => g.term === "Strongest principle")!.means;
  ok(strongest === literal({
    microsoft: "Create clarity, generate energy or deliver success: the one their practices add up to most.",
    "test-company": "Set direction, grow people, get results, speak plainly or serve customers: the one their practices add up to most.",
  }), `handbook: Strongest principle names every Principle (${strongest})`);
  const lead = LOOP.find((l) => l.title === "See how they lead")!.text;
  ok(lead === literal({
    microsoft: "Leadership proficiencies: which of the nine leadership practices each crawler's strengths carry, no title needed.",
    "test-company": "Leadership proficiencies: which of the ten leadership practices each crawler's strengths carry, no title needed.",
  }), `handbook: the count of practices (${lead})`);
  walk([same, differ, pairSame, pairDiffer, floor1, strongest, lead], "worked examples");
}

console.log(`prose checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
