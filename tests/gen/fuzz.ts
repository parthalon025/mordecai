import { THEME_DOMAIN, DOMAINS, type Person, type RankedTheme, type Pairing } from "@/lib/roster";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { THEME_COACHING, DOMAIN_NEEDS, PRESSURE_SIGNS, lensTip } from "@/lib/coaching";
import { FEEDBACK_TIPS, fitForWork, staffing, WORK_NEEDS, frictionBetween, changeGroups, newcomerFit, recognitionStyle, recommendExercises, firstOneOnOneQuestions, allianceNextMove } from "@/lib/playbook";
import { mccForPerson, connectPrep, keepRethink, coachingFlow, decisionCheck, leaderProfile, principleShares, bringsPrinciple, teamMcc, READINESS, COACHING_PURPOSES } from "@/lib/leadership";
import { dominantDomains } from "@/lib/theme-parse";
import { pairInsights } from "@/lib/partners";
import { thisWeek } from "@/lib/this-week";
import { DOMAIN_CLASS } from "@/lib/fun";

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0;
const bad = (what: string) => { fails++; if (fails <= 25) console.log("✗", what); };

// 1) Every theme has every kind of guidance
for (const t of THEMES) {
  if (!THEME_GUIDE[t]?.best || !THEME_GUIDE[t]?.watch || !THEME_GUIDE[t]?.ask) bad(`THEME_GUIDE missing ${t}`);
  if (!THEME_COACHING[t]?.recognize || !THEME_COACHING[t]?.drains || !THEME_COACHING[t]?.quest) bad(`THEME_COACHING missing ${t}`);
  if (!FEEDBACK_TIPS[t]) bad(`FEEDBACK_TIPS missing ${t}`);
}
for (const d of DOMAINS) {
  if (!DOMAIN_NEEDS[d]?.length || !PRESSURE_SIGNS[d] || !DOMAIN_CLASS[d]) bad(`domain guidance missing ${d}`);
  for (const e of DOMAINS) if (!lensTip(d, e)) bad(`lensTip ${d}/${e}`);
}
console.log("theme coverage checked:", THEMES.length, "themes x 4 domains");

// 2) Random profiles: any order, Top 5 / Top 10 / All 34, any names
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const NAMES = ["Zoë Nguyễn", "José García", "Anna van der Berg", "O'Brien Siobhan", "李 华", "Ama Mensah", "Priyanka Rao-Smith", "Kim Lee", "Ola", "Mary-Jane Watson Parker"];
function person(i: number, forceDomain?: string): Person {
  let order = shuffle(THEMES);
  if (forceDomain) order = [...order.filter((t) => THEME_DOMAIN[t] === forceDomain), ...order.filter((t) => THEME_DOMAIN[t] !== forceDomain)];
  const len = [5, 10, 34][Math.floor(rnd() * 3)]!;
  const themes: RankedTheme[] = order.slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: rnd() > 0.3 ? "2026-01-01" : "" };
}
const isText = (v: unknown) => typeof v === "string" && v.trim().length > 0 && !/undefined|NaN|\[object/.test(v);
function deepText(o: unknown, path: string) {
  if (typeof o === "string") { if (!isText(o)) bad(`empty/undefined text at ${path}: "${o}"`); return; }
  if (Array.isArray(o)) o.forEach((x, i) => deepText(x, `${path}[${i}]`));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k !== "person" && k !== "fit" && k !== "a" && k !== "b") deepText(v, `${path}.${k}`);
}

let teams = 0;
for (let trial = 0; trial < 400; trial++) {
  const size = 1 + Math.floor(rnd() * 40);
  const skew = rnd() < 0.3 ? DOMAINS[Math.floor(rnd() * 4)] : undefined; // all-one-domain teams too
  const people = Array.from({ length: size }, (_, i) => person(trial * 50 + i, skew));
  const pairings: Pairing[] = size > 1 ? [{ key: "p0", names: [people[0]!.name, people[1]!.name], date: "2026-06-01", status: "active", checkIn: "", endedOn: "" }] : [];
  try {
    for (const p of people) {
      for (const r of [...READINESS.map((x) => x.id), ""] as const) deepText(mccForPerson(p, r, "Specific praise."), `mcc(${p.name},${r})`);
      deepText(connectPrep(p, pairings), "connectPrep");
      deepText(keepRethink(p), "keepRethink");
      for (const c of COACHING_PURPOSES) deepText(coachingFlow(p, c.id), `coaching.${c.id}`);
      deepText(recognitionStyle(p), "recognition");
      deepText(firstOneOnOneQuestions(p), "firstQs");
      deepText(leaderProfile(p), "leader");
      bringsPrinciple(p);
      deepText(newcomerFit(p, people), "newcomer");
      if (p.dominantDomains.length === 0) bad(`no dominant domain for ${p.themes.length} themes`);
    }
    deepText(decisionCheck(people), "decision");
    deepText(principleShares(people).share, "principles");
    const groups = changeGroups(people);
    if (groups.reduce((s, g) => s + g.people.length, 0) !== people.length) bad("changeGroups loses people");
    for (const n of WORK_NEEDS) { fitForWork(people, [n.id]); deepText(staffing(people, [n.id, WORK_NEEDS[(WORK_NEEDS.indexOf(n) + 3) % WORK_NEEDS.length]!.id]).natural.map((f) => f.natural.map((x) => x.theme).join(",") || "ok"), "staffing"); }
    if (size > 1) deepText(frictionBetween(people[0]!, people[1]!).tensions.map((t) => t.where), "friction");
    deepText(recommendExercises(people, ["", "forming", "storming", "norming", "performing"][trial % 5] as never).map((e) => e.title), "exercises");
    deepText(teamMcc({ people, stage: "storming", overdueQuests: 1, noQuest: 2, needOneOnOne: 1, needRecognition: 3, openFollowUps: 1 }), "teamMcc");
    pairInsights(people, pairings);
    thisWeek(people, pairings, [], {}, "2026-10-22");
    if (pairings[0]) deepText(allianceNextMove(pairings[0], "2026-10-22"), "alliance");
    teams++;
  } catch (e) {
    bad(`crash on team of ${size}: ${(e as Error).message}`);
  }
}
console.log(`random teams run: ${teams}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
