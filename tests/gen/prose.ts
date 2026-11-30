import { THEME_DOMAIN, DOMAINS, firstName, type Person, type RankedTheme, type Pairing, type Domain } from "@/lib/roster";
import { staffing, WORK_NEEDS, frictionBetween, newcomerFit, firstOneOnOneQuestions, allianceNextMove, exercises } from "@/lib/playbook";
import { campaign, pathMoves } from "@/lib/paths";
import { connectPrep, keepRethink, coachingFlow, decisionCheck, expectationsFrame, leadColumns, leaderProfile, myTensions, prepWords, teamMcc, mccForPerson, COACHING_PURPOSES } from "@/lib/leadership";
import { guidingImpact } from "@/lib/boss-integrations";
import { TEST_COMPANY, underCompany, without } from "./lib/company";
import { dominantDomains } from "@/lib/theme-parse";
import { thisWeek } from "@/lib/this-week";
import type { PersonNotes } from "@/lib/manager-notes";
import type { DevelopmentPlan } from "@/lib/development";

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
    const ind = cp.circles[0]!.prompts[1]!;
    ok(top3.every((t) => ind.includes(t)), `connect prep top themes for ${p.name}`);
    const partner = pairings.find((h) => h.names.includes(p.name))?.names.find((n) => n !== p.name);
    const others0 = people.filter((x) => x.name !== p.name).map((x) => x.name);
    ok(partner ? cp.circles[1]!.prompts[0]!.includes(partner) : !others0.some((n) => cp.circles[1]!.prompts[0]!.includes(n)), `connect prep alliance partner for ${p.name}`);
    ok(cp.circles[1]!.prompts[0]!.includes(firstName(p.name)), `connect prep uses ${p.name}'s first name`);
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
/* ---------- Optional parts: Microsoft's frame, and the test company's ---------- */
{
  const p = mk(9001);
  const x = { people: [p], stage: "", overdueQuests: 0, noQuest: 1, needOneOnOne: 1, needRecognition: 1, openFollowUps: 0 };
  ok(leadColumns(teamMcc(x)).map((c) => c.label).join("|") === "Model|Coach|Care", "Microsoft: Lead this week in Model · Coach · Care columns");
  ok(expectationsFrame() === "Model · Coach · Care", "Microsoft: the frame's name");
  const w = prepWords(p)!;
  ok(w.title === "Connect prep" && w.circles === "three circles of impact" && w.emailSubtitle === "Three circles of impact", `Microsoft: Connect prep words (${w.title} · ${w.circles})`);
  ok(w.footer === "Use alongside their own Connect. These prompts help you find evidence and ask good questions; they don't rate anyone. Recognition counts are private and stay out of the email.", "Microsoft: Connect prep footer unchanged");
  const plans = [{ person: "Ola Test1", partner: p.name, leadTheme: "Woo", goal: "Grow Woo" }] as DevelopmentPlan[];
  ok(guidingImpact(p.name, plans, ["Woo"])?.text === "Mentoring Ola in Woo, a critical gap for the Party (Assist).", "Microsoft: mentoring falls in Assist");
}
await underCompany(TEST_COMPANY, () => {
  const people = Array.from({ length: 4 }, (_, i) => mk(9100 + i));
  const x = { people, stage: "storming", overdueQuests: 1, noQuest: 2, needOneOnOne: 1, needRecognition: 2, openFollowUps: 3, needPath: 1 };
  const team = teamMcc(x);
  const cols = leadColumns<string>(team);
  ok(cols.length === 1 && cols[0]!.label === "This week" && cols[0]!.ask === "", `test company: Lead this week has one neutral column (${cols.map((c) => c.label)})`);
  ok(cols[0]!.lines.length === team.model.length + team.coach.length + team.care.length, "test company: the neutral column keeps every move");
  ok(cols[0]!.lines.includes(`Ask each crawler "How are you doing, really?", and point anyone who's struggling to Employee assistance program.`), "test company: Lead this week points to its program");
  ok(expectationsFrame() === "", "test company: no frame name");
  const person = leadColumns<{ text: string }>(mccForPerson(people[0]!, "capable", "Quietly"));
  ok(person.length === 1 && person[0]!.label === "This week", "test company: Lead on a crawler has one neutral column");
  const cp = connectPrep(people[0]!, []);
  ok(cp.circles.length === 0 && cp.questions.length === 6, "test company: prep has no circles, only questions");
  const w = prepWords(people[0]!)!;
  ok(w.title === "Growth review prep" && w.circles === "" && w.emailSubject === `Growth review prep: ${people[0]!.name}` && w.emailSubtitle === "Prompts and questions", `test company: Growth review prep words (${JSON.stringify(w)})`);
  ok(w.footer === "Use alongside their own Growth review. These prompts help you find evidence and ask good questions; they don't rate anyone.", `test company: prep footer (${w.footer})`);
  ok(guidingImpact(people[0]!.name, [{ person: people[1]!.name, partner: people[0]!.name, leadTheme: "Woo", goal: "Grow Woo" }] as DevelopmentPlan[], ["Woo"]) === null, "test company: no mentoring circle, so no impact line");
  const text = JSON.stringify([team, person, cp, w, leaderProfile(people[0]!)]);
  ok(!/Microsoft|CARES|\b(Connect (prep|season|period|dates)|(their|your|next|last|for|to|before) Connect)\b|\bSolo\b|\bAssist\b|\bCombo\b|Model · Coach/.test(text), `test company: no Microsoft optional part in leadership prose (${text.match(/Microsoft|CARES|\b(Connect (prep|season|period|dates)|(their|your|next|last|for|to|before) Connect)\b|\bSolo\b|\bAssist\b|\bCombo\b|Model · Coach/)?.[0]})`);
  walk([team, person, cp, w], "test company prose");

  // Paths, campaigns, tensions, Battle exercises and alliance moves name no circles of impact.
  const crossroads = pathMoves(people[0]!, "crossroads", 5).map((m) => m.text);
  ok(crossroads.length === 2 && !crossroads.some((t) => /weekly log/.test(t)), `test company: no circles log among the crossroads moves (${crossroads})`);
  ok(!campaign(people[0]!, "crossroads")[0]!.steps.some((t) => /weekly log/.test(t)), "test company: no circles log in a campaign's first floor");
  ok(!exercises().some((e) => e.id === "circles"), "test company: no circles round among the Battle exercises");
  const tension = myTensions({ ...people[0]!, themes: [{ rank: 1, theme: "Competition", domain: "Influencing" }] }).find((t) => t.label === "Your own impact vs. enabling others");
  ok(tension?.move === "Keep a credible personal contribution, and invest in reusable work, mentoring and others' success.", `test company: the impact tension names no circles (${tension?.move})`);
  const day = (n: number) => new Date(Date.UTC(2026, 9, 22 - n)).toISOString().slice(0, 10);
  const established = allianceNextMove({ key: "k", names: ["A", "B"], date: day(90), status: "active", checkIn: "", endedOn: "" }, "2026-10-22");
  const long = allianceNextMove({ key: "k", names: ["A", "B"], date: day(200), status: "active", checkIn: "", endedOn: "" }, "2026-10-22");
  ok(established?.move === "Take on something bigger together, or have each teach the other a skill.", `test company: established alliance move (${established?.move})`);
  ok(long?.move === "Celebrate what it achieved, credit how each helped the other succeed, and consider rotating partners.", `test company: long-running alliance move (${long?.move})`);
});
{
  // The same moves under Microsoft's file, as written before the circles came from the model.
  const p = mk(9300);
  const crossroads = pathMoves(p, "crossroads", 5).map((m) => m.text);
  ok(crossroads.includes("Keep a weekly log of Solo, Assist and Combo impact (all three circles of impact)."), "Microsoft: the circles log among the crossroads moves");
  ok(campaign(p, "lead")[0]!.steps[2] === "Keep a weekly log of Solo, Assist and Combo impact (all three circles of impact).", "Microsoft: the circles log on a campaign's first floor");
  const round = exercises().find((e) => e.id === "circles")!;
  ok(round.title === "Solo, Assist, Combo round" && round.why === "Makes all three circles of impact visible, not only individual output.", `Microsoft: the circles round (${round.title})`);
  ok(round.steps.join(" | ") === "Each crawler names one Solo result (individual impact). | Then one Assist (how they helped someone else succeed) and one Combo (work they built on). | Thank the people named, and note the examples for Connects.", `Microsoft: the circles round steps (${round.steps.join(" | ")})`);
  const tension = myTensions({ ...p, themes: [{ rank: 1, theme: "Competition", domain: "Influencing" }] }).find((t) => t.label === "Your own impact vs. enabling others");
  ok(tension?.move === "Keep a credible personal contribution, and invest in reusable work, mentoring and others' success. Solo, Assist and Combo all count.", `Microsoft: the impact tension (${tension?.move})`);
  const day = (n: number) => new Date(Date.UTC(2026, 9, 22 - n)).toISOString().slice(0, 10);
  ok(allianceNextMove({ key: "k", names: ["A", "B"], date: day(90), status: "active", checkIn: "", endedOn: "" }, "2026-10-22")?.move === "Take on something bigger together, or have each teach the other a skill. Note each Combo (building on the other's work) for Connect.", "Microsoft: established alliance move");
  ok(allianceNextMove({ key: "k", names: ["A", "B"], date: day(200), status: "active", checkIn: "", endedOn: "" }, "2026-10-22")?.move === "Celebrate what it achieved, credit the Assists both ways (how each helped the other succeed), and consider rotating partners.", "Microsoft: long-running alliance move");
}
await underCompany(without(TEST_COMPANY, "performanceConversation", "supportReferral"), () => {
  const p = mk(9200);
  ok(prepWords(p) === null, "no Performance conversation: no prep to show");
  const team = teamMcc({ people: [p], stage: "", overdueQuests: 0, noQuest: 0, needOneOnOne: 0, needRecognition: 0, openFollowUps: 0 });
  ok(team.care.includes(`Ask each crawler "How are you doing, really?", and listen before you fix.`), "no Support referral: Lead this week names no program");
});

console.log(`prose checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
