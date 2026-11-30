// Depth and personalization checks across every report shape.
import { THEME_DOMAIN, DOMAINS, firstName, type Person, type RankedTheme, type Pairing } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import { weight, exercises, TENSIONS } from "@/lib/playbook";
import { synergyOf, synergies, CURATED_PAIRS } from "@/lib/synergy";
import { flexFor, flexMap, rapportOf, RAPPORT_LABEL } from "@/lib/flex";
import { lastTalked, recurringTopics, strainCues, pathHints } from "@/lib/note-signals";
import { matchDuels, cadencePhrase, type CalEvent } from "@/lib/duels";
import { campaignLog, connectReadiness, connectSeason, inPeriod, isoWeek, lastWeeks, logSummary, selfCheckStreak } from "@/lib/campaign-log";
import { coopRoles, exerciseRoles, pairsText } from "@/lib/roles";
import { practiceFits } from "@/lib/practices";
import { rulebookMarkdown } from "@/lib/rulebook";
import { glossary, loop, ruleStack } from "@/lib/handbook-content";
import { personEmailHtml } from "@/lib/email";
import { thisWeek, addDays } from "@/lib/this-week";
import { RELEASES } from "@/lib/versions";
import type { PersonNotes } from "@/lib/manager-notes";
import { TEST_COMPANY, underCompany, without } from "./lib/company";

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const seenFail = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seenFail.has(k)) { seenFail.add(k); console.log("✗", what); } } };
let seed = 4242;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const rankOf = (p: Person, t: string) => p.themes.find((x) => x.theme === t)?.rank ?? 99;
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Anna van der Berg", "Ama Mensah"];
function mk(i: number, len: number): Person {
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: i % 2 ? "2026-03-01" : "" };
}
const TEAMWORD = /\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/;
const bad = /undefined|NaN|null|\[object|\s{2,}| ,| \.(?!\.)|\(\s*\)|#99\b|#0\b|\b1 (crawlers|people|themes|days|quests|follow-ups|duels)\b|^\s*$|\.\.(?!\.)|\?\./;
const doubled = /\b(\w+) \1\b/i;
function scan(o: unknown, where: string): void {
  if (typeof o === "string") {
    ok(!bad.test(o), `${where}: "${o}"`);
    ok(!TEAMWORD.test(o), `team wording ${where}: "${o}"`);
    ok(!doubled.test(o.replace(/\b(that|had) \1\b/gi, "")), `doubled word ${where}: "${o}"`);
    return;
  }
  if (Array.isArray(o)) return o.forEach((x) => scan(x, where));
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!["person", "a", "b", "mine", "theirs", "common", "themes"].includes(k)) scan(v, `${where}.${k}`);
}

/* ---------- Signature weight ---------- */
ok(weight(1) === 4 && weight(2) === 3 && weight(5) === 3 && weight(6) === 2 && weight(11) === 1 && weight(18) === 0, "signature theme weighs most");
for (let i = 0; i < 3000; i++) {
  const p = mk(i, 1 + (i % 34));
  const dd = p.dominantDomains;
  if (dd.length > 1) {
    const best = (d: string) => p.themes.slice(0, 5).find((t) => t.domain === d)?.rank ?? 99;
    ok(dd.every((d, k) => k === 0 || best(dd[k - 1]!) < best(d)), "tied domains ordered by their best-ranked theme");
    ok(dd[0] === p.themes[0]!.domain || !dd.includes(p.themes[0]!.domain), "a tie containing the #1 theme's domain puts it first");
  }
}

/* ---------- Synergies: every pair reads naturally ---------- */
let pairs = 0;
for (let i = 0; i < THEMES.length; i++)
  for (let j = i + 1; j < THEMES.length; j++) {
    const a = THEMES[i]!, b = THEMES[j]!;
    const s1 = synergyOf(a, b), s2 = synergyOf(b, a);
    ok(s1.best === s2.best && s1.watch === s2.watch, "synergy is the same either way round");
    scan([s1.best, s1.watch], `synergy ${a}+${b}`);
    ok(/^[A-Z]/.test(s1.best) && /[.!]$/.test(s1.best) && /^[A-Z]/.test(s1.watch) && /[.!]$/.test(s1.watch), `synergy sentences ${a}+${b}`);
    pairs++;
  }
ok(pairs === 561, `all 561 pairs covered (${pairs})`);
for (const k of CURATED_PAIRS) ok(k.split("+").every((t) => THEMES.includes(t)), `curated pair uses real themes: ${k}`);
ok(TENSIONS.every((t) => THEMES.includes(t.a) && THEMES.includes(t.b)), "tension themes are real");

/* ---------- Per shape: synergies, flex, roles ---------- */
let people_n = 0;
for (let trial = 0; trial < 140; trial++) {
  const size = [1, 2, 3, 5, 8, 13, 30][trial % 7]!;
  const people = Array.from({ length: size }, (_, i) => mk(trial * 100 + i, 1 + ((trial * 5 + i * 7) % 34)));
  people_n += size;
  for (const p of people) {
    const sy = synergies(p);
    const known = p.themes.filter((t) => t.rank <= 10).length;
    ok(sy.length === (known >= 3 ? 3 : known === 2 ? 1 : 0), `synergy count for ${known} known themes`);
    ok(sy.every((s) => rankOf(p, s.a) <= 10 && rankOf(p, s.b) <= 10 && s.aRank < s.bRank), "synergies use their known top themes, in rank order");
    scan(sy.map((s) => [s.best, s.watch]), "synergies");
  }
  const me = people[0]!;
  for (const them of people.slice(1)) {
    for (const r of [null, "new", "struggling", "capable", "ready"] as const) {
      const f = flexFor(me, them, r);
      scan([f.lens, f.speak, f.delegate, f.recognize, f.principles, ...f.pulls.map((x) => [x.where, x.flex])], "flex");
      ok(f.rapport === rapportOf(me, them), "flex rapport agrees");
      ok(f.pulls.every((x) => rankOf(me, x.mine) <= 10 && rankOf(them, x.theirs) <= 10), "flex pulls cite both people's known top 10");
      ok(f.partial === (me.themes.length < 10 || them.themes.length < 10), "flex flags partial reports");
    }
  }
  const map = flexMap(me, people);
  ok(map.natural.length + map.complement.length + map.flex.length === people.length - 1, "flex map places everyone but you once");
  scan(Object.values(map).flat().map((x) => x.why), "flex map");
  const roles = coopRoles(people);
  for (const r of Object.values(roles)) {
    if (!r) continue;
    ok(people.includes(r.person), "co-op role goes to a crawler");
    ok(r.themes.every((t) => rankOf(r.person, t) <= 10), "co-op role cites known themes");
  }
  // A crawler gets a second role only when no one unused carries that phase's practices.
  const PHASE: Record<string, string[]> = { align: ["shared", "course", "synthesize"], act: ["environment", "optimism", "stronger"], adapt: ["stronger", "synthesize", "tenacious"] };
  const usedSoFar = new Set<string>();
  for (const ph of ["align", "act", "adapt"]) {
    const r = roles[ph as keyof typeof roles];
    if (!r) continue;
    if (usedSoFar.has(r.person.name)) {
      const free = people.filter((p) => !usedSoFar.has(p.name) && practiceFits(p).some((f) => PHASE[ph]!.includes(f.practice.id) && f.score > 0));
      ok(free.length === 0, `co-op roles spread when someone else carries ${ph}`);
    }
    usedSoFar.add(r.person.name);
  }
  const used: string[] = [];
  for (const e of exercises()) {
    const er = exerciseRoles(e, people, [], used);
    if (er.facilitator) used.push(er.facilitator.person.name);
    const flat = er.pairs.flat().map((p) => p.name);
    ok(new Set(flat).size === flat.length, "exercise pairs don't repeat anyone");
    ok(er.pairs.every(([a, b]) => a.name !== b.name), "no one pairs with themselves");
    if (er.pairs.length) scan(pairsText(er.pairs), "pairs");
  }
}

/* ---------- Notes read back ---------- */
const note = (date: string, talked: string) => ({ id: date + talked.length, date, talked, quest: "", followUps: [] });
const NOTES: PersonNotes = {
  notes: [note("2026-10-20", "Quite a busy sprint. Felt overwhelmed by the workload. Roadmap review; wants to mentor the new hires."), note("2026-10-06", "Roadmap planning; managed the release well. Interested in a deep dive on architecture."), note("2026-09-01", "Release retro.")],
  recognitions: [], readiness: null, path: null, log: [],
};
const sc = strainCues(NOTES, "2026-10-23");
ok(sc.some((x) => x.cue === "overwhelmed") && sc.some((x) => x.cue === "workload") && !sc.some((x) => /quit/.test(x.cue)), "strain cues match whole words ('quite' isn't 'quit')");
const ph = pathHints(NOTES);
ok(ph.some((h) => h.path === "guide" && h.cues.some((c) => c.cue === "mentor")) && !ph.some((h) => h.path === "guide" && h.cues.some((c) => /managed/.test(c.cue))), "path hints: 'mentor' yes, 'managed the release' no");
const rt = recurringTopics(NOTES, "Roadmap Person");
ok(!rt.some((t) => t.word === "roadmap"), "recurring topics leave out the crawler's own name");
ok(recurringTopics(NOTES, "Priya Shah").some((t) => t.word === "roadmap" && t.notes === 2), "recurring topics count notes");
ok(lastTalked(NOTES)!.date === "2026-10-20", "last talked is the newest note");
ok(strainCues(NOTES, "2027-03-01").length === 0, "old strain cues expire");
for (let r = 0; r < 300; r++) {
  const words = shuffle("quite managed quietly sickle tiredness question release roadmap hiring stressed overwhelmed mentor research deep dive certified architect".split(" ")).slice(0, 6).join(" ");
  const pn: PersonNotes = { ...NOTES, notes: [note("2026-10-20", words)] };
  for (const s of strainCues(pn, "2026-10-23")) ok(new RegExp(`(^|[^\\p{L}])${s.cue}`, "iu").test(words), "strain cue appears as written");
  ok(!strainCues(pn, "2026-10-23").some((s) => s.cue === "quit" || s.cue === "sick" || s.cue === "tired"), "no stem false positives");
  scan(recurringTopics(pn, "Priya Shah").map((t) => t.word), "topics");
}

/* ---------- Duels from the calendar ---------- */
const now = new Date("2026-10-23T15:00:00Z");
const crew = [{ name: "Priya Shah", mail: "priya.shah@contoso.com" }, { name: "Marcus Lee", mail: "marcus.lee@contoso.com" }, { name: "Elena Ruiz", mail: "" }];
const ev = (start: string, subject: string, people: string[], extra: Partial<CalEvent> = {}): CalEvent => ({ start, subject, people, allDay: false, cancelled: false, webLink: "", ...extra });
const events: CalEvent[] = [
  ev("2026-10-24T15:00:00Z", "Priya / Dana 1:1", ["dana@contoso.com", "priya.shah@contoso.com"]),
  ev("2026-10-10T15:00:00Z", "Priya / Dana 1:1", ["dana@contoso.com", "priya.shah@contoso.com"]),
  ev("2026-09-26T15:00:00Z", "Priya / Dana 1:1", ["dana@contoso.com", "priya.shah@contoso.com"]),
  ev("2026-10-20T15:00:00Z", "Marcus sync", ["dana@contoso.com", "marcus.lee@contoso.com"]),
  ev("2026-10-21T15:00:00Z", "Party battle", ["dana@contoso.com", "marcus.lee@contoso.com", "priya.shah@contoso.com"]),
  ev("2026-10-22T15:00:00Z", "Canceled: Marcus 1:1", ["dana@contoso.com", "marcus.lee@contoso.com"], { cancelled: true }),
  ev("2026-10-22T00:00:00Z", "Priya OOF", ["dana@contoso.com", "priya.shah@contoso.com"], { allDay: true }),
  ev("2026-10-19T15:00:00Z", "Elena 1:1", []),
  ev("2026-10-18T15:00:00Z", "Lunch with Elena and Ola", []),
  ev("2026-10-17T15:00:00Z", "Vendor call", ["dana@contoso.com", "someone@fabrikam.com"]),
];
const d = matchDuels(events, "Dana@Contoso.com", crew, now);
ok(d["Priya Shah"]?.next === "2026-10-24T15:00:00Z" && d["Priya Shah"]?.last === "2026-10-10T15:00:00Z" && d["Priya Shah"]?.count60 === 2, "Priya: next, last and count");
ok(d["Priya Shah"]?.cadenceDays === 14 && cadencePhrase(14) === "about every 2 weeks", "cadence from spacing");
ok(d["Marcus Lee"]?.last === "2026-10-20T15:00:00Z" && !d["Marcus Lee"]?.next, "group battles and cancelled 1:1s don't count");
ok(d["Elena Ruiz"]?.last === "2026-10-19T15:00:00Z", "a 1:1-style subject with their name counts when no one is listed");
ok(Object.keys(d).length === 3, "outside contacts and lunches aren't duels");

/* ---------- This week with the calendar and Connect ---------- */
const P = (n: string) => ({ name: n, themes: [{ rank: 1, theme: "Woo", domain: "Influencing" as const }], dominantDomains: ["Influencing" as const], consentDate: "" });
const crewP = [P("Priya Shah"), P("Marcus Lee")];
const notesMap: Record<string, PersonNotes> = { "marcus lee": { ...NOTES, notes: [note("2026-10-01", "Earlier chat")] } };
const wk = thisWeek(crewP, [], [], notesMap, "2026-10-23", { duels: { "Priya Shah": { next: "2026-10-24T15:00:00Z" }, "Marcus Lee": { last: "2026-10-20T15:00:00Z" } }, connect: { daysLeft: 20, needPrep: ["Priya Shah", "Marcus Lee"] } });
ok(wk.some((i) => i.kind === "duel-soon" && i.title === "Duel with Priya tomorrow" && i.priority === 0), "upcoming duel is tomorrow, do now");
ok(wk.some((i) => i.kind === "notes-due" && i.title === "Add notes from your duel with Marcus") && !wk.some((i) => i.kind === "one-on-one" && i.person === "Marcus Lee"), "after a calendar duel: add notes, don't nag");
ok(wk.some((i) => i.kind === "connect" && i.title === "Connect in 20 days: prep 2 crawlers" && i.to === "#connect-season"), "Connect season item");
scan(wk.map((i) => [i.title, i.detail]), "this week");
const wk1 = thisWeek([P("Priya Shah")], [], [], {}, "2026-10-23", { connect: { daysLeft: 1, needPrep: ["Priya Shah"] } });
ok(wk1.some((i) => i.title === "Connect in 1 day: prep 1 crawler" && i.priority === 0), "singular Connect item, urgent");

/* ---------- Campaign log, Connect season, self-check ---------- */
const priya = mk(1, 34);
const pairings: Pairing[] = [{ key: "a", names: [priya.name, "Ola 9"], date: "2026-08-01", status: "ended", checkIn: "", endedOn: "2026-10-01" }];
const pn: PersonNotes = {
  notes: [note("2026-10-20", "Roadmap")], readiness: null, path: { id: "guide", date: "2026-10-05" },
  recognitions: [{ id: "r1", date: "2026-10-12", how: "Unblocked Marcus", circle: "assist" }, { id: "r2", date: "2026-04-02", how: "Old win" }],
  log: [{ date: "2026-10-05", kind: "path", text: "Guide (explore people management)" }, { date: "2026-10-06", kind: "quest", text: "Not started: 90-day campaign" }],
};
const log = campaignLog(priya, pn, pairings);
ok(log.length === 7 && log[0]!.date === "2026-10-20", "campaign log merges notes, recognition, changes and alliances, newest first");
scan(log.map((i) => [i.title, i.detail]), "campaign log");
const season = connectSeason("2026-11-12", "2026-05-01", "2026-10-23");
ok(season.inSeason && season.daysLeft === 20 && season.periodStart === "2026-05-01", "season and period");
ok(!connectSeason("2027-02-01", "", "2026-10-23").inSeason && connectSeason("", "", "2026-10-23").daysLeft === null, "out of season and unset");
const s1 = logSummary(inPeriod(log, season.periodStart));
ok(s1.recognitions === 1 && s1.circles.assist === 1 && s1.duels === 1, "period summary skips older entries");
const cr = connectReadiness(priya, pn, undefined, season.periodStart, pairings);
ok(cr.pathDiscussed && cr.gaps.includes("No quest") && cr.gaps.some((g) => /No Solo or Combo logged/.test(g)), `readiness gaps (${cr.gaps.join("; ")})`);
scan(cr.gaps, "gaps");
ok(isoWeek("2021-01-03") === "2020-W53" && isoWeek("2024-12-30") === "2025-W01" && lastWeeks("2026-10-23", 3).join() === "2026-W43,2026-W42,2026-W41", "ISO weeks");
ok(selfCheckStreak({ "2026-W43": ["Coach"], "2026-W42": ["Care"], "2026-W40": ["Model"] }, "2026-10-23") === 2, "streak stops at a gap");
ok(selfCheckStreak({ "2026-W42": ["Care"], "2026-W41": ["Care"] }, "2026-10-23") === 2, "streak can end last week");

/* ---------- Performance season follows the Company model ---------- */
// Microsoft: Connect, six weeks (42 days). The test company: Growth review, four weeks (28 days).
ok(connectSeason("2026-12-04", "", "2026-10-23").inSeason && !connectSeason("2026-12-05", "", "2026-10-23").inSeason, "Microsoft: Connect season is six weeks");
await underCompany(TEST_COMPANY, () => {
  ok(connectSeason("2026-11-20", "", "2026-10-23").inSeason, "test company: 28 days out is in Review prep");
  ok(!connectSeason("2026-11-21", "", "2026-10-23").inSeason, "test company: 29 days out is not");
  const w = thisWeek([P("Priya Shah"), P("Sam Lee")], [], [], {}, "2026-10-23", { connect: { daysLeft: 20, needPrep: ["Priya Shah", "Sam Lee"] } });
  const item = w.find((i) => i.kind === "connect");
  ok(item?.title === "Growth review in 20 days: prep 2 crawlers", `test company: This week names its Growth review (${item?.title})`);
  const r = connectReadiness(priya, pn, undefined, "2026-05-01", pairings);
  ok(r.gaps.join("; ") === "No quest", `test company: readiness gaps name no circles (${r.gaps.join("; ")})`);
  ok(campaignLog(priya, pn, pairings).every((i) => !/Solo|Assist|Combo/.test(i.title)), "test company: the adventure log names no circles");
});
await underCompany(without(TEST_COMPANY, "performanceConversation"), () => {
  ok(!connectSeason("2026-10-23", "", "2026-10-23").inSeason && !connectSeason("2026-10-24", "", "2026-10-23").inSeason, "no Performance conversation: never in season");
  ok(!thisWeek([P("Priya Shah")], [], [], {}, "2026-10-23", { connect: { daysLeft: 1, needPrep: ["Priya Shah"] } }).some((i) => i.kind === "connect"), "no Performance conversation: no This week item");
});

/* ---------- Character sheet email and the rulebook ---------- */
const html = personEmailHtml(priya, undefined, "Hi", false, { practices: ["Synthesize the complex (Analytical)"], synergies: [{ pair: "A + B", text: "Works well." }], alliances: ["Ola"], path: { label: "Explore people management", detail: "Try it." } });
ok(/How you tend to lead/.test(html) && /How your top themes work together/.test(html) && /Your partnerships/.test(html) && /What you want next/.test(html), "sheet sections present");
ok(!/What you want next/.test(personEmailHtml(priya, undefined, "Hi", false, { practices: [], synergies: [], alliances: [] })), "path only when included");
ok(!/\b(Crawler|Duel|Battle|Guild|Party)\b/.test(html.replace(/<[^>]+>/g, " ")), "the email to them uses plain wording");
const rb = rulebookMarkdown();
for (const t of ["Synthesize the complex", "Session zero (Align)", "Solo (individual impact)", "Guide (explore people management)", "Wizard", "Privacy", "Synergy", "Flex"]) ok(rb.includes(t), `rulebook covers ${t}`);
// The handbook and rulebook name only the parts the Company model has, under its names.
{
  const terms = glossary().map((g) => g.term);
  ok(terms.includes("Solo, Assist, Combo") && terms.includes("Connect season"), "Microsoft: the handbook names its circles and Connect season");
  ok(glossary().find((g) => g.term === "Connect season")!.means === "The six weeks before your next Connect, when prep shows up on the Party page and in This week.", "Microsoft: Connect season meaning unchanged");
  ok(ruleStack()[0]!.items.join(", ") === "Growth mindset, Customer obsessed, Diverse and inclusive, One Microsoft", "Microsoft: culture in the rule stack unchanged");
}
await underCompany(TEST_COMPANY, () => {
  const g = glossary();
  const season = g.find((x) => x.term === "Review prep");
  ok(season?.means === "The four weeks before your next Growth review, when prep shows up on the Party page and in This week.", `test company: Review prep in the handbook (${season?.means})`);
  ok(!g.some((x) => /Solo|Assist|Combo|circles of impact/.test(`${x.term} ${x.means}`)), "test company: no circles of impact in the handbook");
  const text = JSON.stringify([g, loop(), ruleStack()]);
  for (const w of ["Connect", "One Microsoft", "CARES", "Model · Coach · Care", "Solo", "Assist", "circles of impact", "six weeks"])
    ok(!text.includes(w), `test company: the handbook never says "${w}"`);
  ok(ruleStack().map((r) => r.items.join(", ")).join(" | ") === "Customers first, Say it straight, Leave it better | Candor, Care, Craft", `test company: the rule stack holds its own culture (${ruleStack().map((r) => r.items.join(", ")).join(" | ")})`);
  const rb = rulebookMarkdown();
  ok(!/## (Model · Coach · Care|Three circles of impact)|One Microsoft|Solo \(/.test(rb), "test company: the rulebook has no Manager expectations or circles of impact");
});

// Markdown indentation, JSON format examples and OneDrive folder and file names are allowed in the rulebook.
scan(
  rb
    .split("\n")
    .filter((l) => l.trim() && !/Never say team/.test(l) && !/\{"/.test(l))
    .map((l) => l.trimStart().replace(/Team Strengths Tracker/g, "Folder").replace(/team-settings\.json/g, "settings.json")),
  "rulebook",
);
for (const r of RELEASES) scan([r.name, r.summary, ...r.items.map((w) => [w.title, w.text])], `release ${r.version}`);
ok(RAPPORT_LABEL.flex.game.length > 0, "rapport labels");
ok(addDays("2026-10-23", 20) === "2026-11-12", "dates");
ok(firstName("Mary-Jane Watson Parker") === "Mary-Jane", "names");

console.log(`people generated: ${people_n}; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
