// Thinking map (ticket 06): Crawler and Party statements per Problem set, from session data.
// Runs under every Skin.
import { THEME_DOMAIN, DOMAIN_THEMES, DOMAINS, type Person, type RankedTheme } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import * as E from "@/lib/boss-engine";
import * as T from "@/lib/thinking-map";
import { withoutWhyText } from "@/lib/boss-why";
import type { CountedLoadout, Pressure, Room, RoomCategory, Session } from "@/lib/boss-types";
import { CATEGORY_IDS, formIntro } from "@/lib/boss-content";
import { skinLiteral, dungeonTexts } from "./lib/skins";

let fails = 0, checks = 0;
const seen = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seen.has(k)) { seen.add(k); console.log("✗", what); } } };
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const flags = (o: Partial<CountedLoadout["flags"]> = {}) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
const lo = (window: string, voter: string, picks: string[], extra: Partial<CountedLoadout> = {}): CountedLoadout => ({ window, voter, picks: picks as [string, string, string], want: null, most: null, least: null, ref: `${window}:${voter}`, submitted: "", flags: flags(), ...extra });
const APPROACHES: Room["approaches"] = [{ id: "A", text: "a", domain: "Executing" }, { id: "B", text: "b", domain: "Influencing" }, { id: "C", text: "c", domain: "Relationship Building" }, { id: "D", text: "d", domain: "Strategic Thinking" }];
function session(id: string, date: string, loadouts: CountedLoadout[], o: { category?: RoomCategory; pressures?: Pressure[]; raid?: boolean } = {}): Session {
  const w = [{ id: id + "-1", kind: "vote1" as const, move: o.raid ? "action" : "main", open: "", close: "" }, { id: id + "-2", kind: "vote2" as const, move: o.raid ? "action" : "main", open: "", close: "" }];
  if (o.raid) w.push({ id: id + "-c", kind: "vote2", move: "counter-1", open: "", close: "" });
  return {
    id, roomKey: "r" + id, room: { key: "r" + id, source: "starter", title: `Room ${id}`, category: o.category ?? "conflict-and-alignment", role: "general", pressures: o.pressures ?? ["conflict"], happening: "", involved: "", stakes: "", success: "", constraints: "", approaches: APPROACHES, type: o.raid ? "raid" : "single", referenceType: "none", updated: "" },
    group: { key: "", name: "Party", members: [] }, date, settings: { wantToLead: false, approachRound: true, managerVotes: false, excludeManager: true },
    windows: w, status: "closed", approachOrder: ["A", "B", "C", "D"], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: date + "T10:00:00Z",
    review: { planned: "", happened: "", why: "", sustain: "", improve: "" }, loadouts, held: [], decisions: [], outcomes: [], cursor: 0, startRef: 0,
    overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: "t" + id,
  } as Session;
}

/* ---------- Worked example: Ben keeps his first read in 3 conflict rooms ---------- */
const P = ["Restorative", "Communication", "Command"];
const Q = ["Analytical", "Strategic", "Input"];
const ex = ["a", "b", "c"].map((id, k) => session(id, `2026-${String(8 + k).padStart(2, "0")}-1${k}`, [
  lo(id + "-1", "ben@x", P, { next: "Influencing", sure: 4, seconds: 20 }), lo(id + "-2", "ben@x", P, { most: "D" }),
  lo(id + "-1", "kim@x", Q, { next: "Influencing", sure: 2, seconds: 80 }), lo(id + "-2", "kim@x", P, { most: "D" }),
  lo(id + "-1", "lu@x", Q, { next: "Executing", sure: 3, seconds: 60 }), lo(id + "-2", "lu@x", Q, { most: "A" }),
]));
ex[0].whyText = { [`a-2:ben@x`]: "The customer needs an answer today" };
ex[0].reasons = { [`a-2:ben@x`]: { tags: ["customer", "speed"], matches: true } };
{
  const m = T.crawlerMap("ben@x", "Ben", ex);
  ok(m.map((g) => g.label).join("|") === "rooms|conflict rooms|conflict and alignment rooms", `levels all → pressure → category: ${m.map((g) => g.label)}`);
  const all = m[0];
  ok(dungeonTexts([m, T.partyMap(ex), T.duelPrep(m)], "thinking maps").length === 0, `no dungeon word in Plain: ${dungeonTexts([m, T.partyMap(ex), T.duelPrep(m)], "thinking maps").slice(0, 2)}`);
  ok(!all.earlyRead && all.sessions === 3, "3 Sessions: not an early read");
  ok(all.statements.some((s) => s.startsWith(skinLiteral({ dungeon: "In the last 3 rooms (Aug to Oct 2026), Ben kept their first read in 3 of 3", plain: "In the last 3 rooms (Aug to Oct 2026), Ben kept their first take in 3 of 3" }))), `kept first read: ${all.statements.join(" / ")}`);
  ok(all.statements.some((s) => /expected the situation to test Influencing next in 3 of 3/.test(s)), "expectations");
  ok(all.statements.some((s) => /median 4 of 5/.test(s)), "certainty");
  ok(all.statements.some((s) => /Strategic Thinking approach as most like them in 3 of 3/.test(s)), "instinct to act");
  ok(all.statements.some((s) => /quick pace in 3 of 3/.test(s)), "pace band");
  ok(all.statements.every((s) => !/\d+ ?s(ec|econds)?\b/.test(s)), "pace never shows times");
  ok(all.statements.some((s) => /reasons about customer and speed/.test(s)), "reason tags");
  ok(all.quotes.join() === "The customer needs an answer today", "quote while saved");
  const gone = T.crawlerMap("ben@x", "Ben", [withoutWhyText(ex[0]), ex[1], ex[2]])[0];
  ok(gone.quotes.length === 0 && gone.statements.some((s) => /customer/.test(s)), "after delete: tags kept, quotes removed");
  ok(T.crawlerMap("ben@x", "Ben", ex.slice(0, 2))[0].earlyRead, "2 Sessions: early read");
  const kim = T.crawlerMap("kim@x", "Kim", ex)[0];
  ok(kim.statements.some((s) => /changed picks after the discussion in 3 of 3/.test(s)), `openness: ${kim.statements.join(" / ")}`);
  ok(kim.statements.some((s) => /slow pace/.test(s)), "slow band");
  const party = T.partyMap(ex)[0];
  ok(party.statements.some((s) => /most expected Influencing next/.test(s) && /3 of 9 answers expected something else/.test(s)), `shared expectations: ${party.statements.join(" / ")}`);
  ok(!party.statements.some((s) => /blind spot|no one picked/i.test(s)), "blind spots hidden under 5 voters");
  const deb = ex.map((s) => ({ ...s, debrief: [{ voter: "ben@x", useful: "Empathy", change: "", ref: "d1", submitted: "" }, { voter: "kim@x", useful: "Empathy", change: "", ref: "d2", submitted: "" }] }));
  const cred = T.partyMap(deb)[0].statements.join(" / ");
  ok(skinLiteral({ dungeon: /the debrief credited Empathy most \(6 answers\); vote 2 picked Restorative most \(3 with a debrief\)/, plain: /the debrief credited Empathy most \(6 answers\); second vote picked Restorative most \(3 with a debrief\)/ }).test(cred), `credited vs picked from the debrief: ${cred}`);
  ok(/reasons spread across customer \(1\) and speed \(1\)/.test(party.statements.join(" ")), `reason spread from vote 2 tags: ${party.statements.join(" / ")}`);
}

/* ---------- Generated Parties: sizes 1–50, Top 5 and All 34, every domain mix, Unicode names ---------- */
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Ama Mensah", "D'Angelo", "Ğül Şahin", "Παύλος"];
// BAD: no trait wording, no "team", no right/wrong language, no undefined/NaN, no times.
const BAD = /undefined|NaN|Infinity|null|\[object|\bteams?\b|\bthinks?\b|(?<!Strategic )\bthinking\b|\balways\b|\bnever\b|\bright\b|\bwrong\b|\bcorrect|\baccura|\bbetter\b|\bworse\b|\bscore|\bpersonality\b|\bnatural(ly)?\b|\bis an? \w+ (person|thinker|type)\b|\b\d+(\.\d+)? ?(s|sec|seconds|minutes)\b/i;
const MIXES: string[][] = [];
for (let mask = 1; mask < 16; mask++) MIXES.push(DOMAINS.filter((_, i) => mask & (1 << i)).flatMap((d) => DOMAIN_THEMES[d]));
const PRESSURES: Pressure[] = ["time", "ambiguity", "conflict", "resources", "failure", "opportunity", "ethics", "change"];
let maps = 0;
for (let iter = 0; iter < 400; iter++) {
  const size = iter < 50 ? iter + 1 : 1 + Math.floor(rnd() * 50);
  const pool = MIXES[iter % MIXES.length];
  const people: Person[] = Array.from({ length: size }, (_, i) => {
    const themes: RankedTheme[] = shuffle(E.ALL_THEMES).slice(0, rnd() < 0.4 ? 5 : 34).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
    return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: "" };
  });
  const mail = people.map((_, i) => `p${i}.${iter}@x.com`);
    const sessions = Array.from({ length: Math.floor(rnd() * 7) }, (_, k) => {
    const id = `g${iter}-${k}`;
    const raid = rnd() < 0.4;
    const ls: CountedLoadout[] = [];
    for (const v of mail) {
      if (rnd() < 0.15) continue;
      const askNext = rnd() < 0.6, askSure = rnd() < 0.6;
      if (rnd() < 0.85) ls.push(lo(id + "-1", v, shuffle(pool).slice(0, 3), { ...(askNext ? { next: rnd() < 0.2 ? null : pick(DOMAINS) } : {}), ...(askSure ? { sure: rnd() < 0.2 ? null : 1 + Math.floor(rnd() * 5) } : {}), ...(rnd() < 0.7 ? { seconds: Math.floor(rnd() * 300) } : {}) }));
      ls.push(lo(id + "-2", v, shuffle(pool).slice(0, 3), { most: rnd() < 0.8 ? pick(["A", "B", "C", "D"] as const) : null }));
      if (raid && rnd() < 0.8) ls.push(lo(id + "-c", v, shuffle(pool).slice(0, 3)));
    }
    ls.push(lo(id + "-2", "boss@x.com", ["Woo", "Focus", "Input"], { flags: flags({ manager: true }) }), lo(id + "-2", "panel@x.com", ["Woo", "Focus", "Input"], { flags: flags({ panel: true }) }));
    const s = session(id, rnd() < 0.05 ? "" : `202${5 + Math.floor(rnd() * 2)}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-15`, ls, { raid, category: pick(CATEGORY_IDS), pressures: shuffle(PRESSURES).slice(0, Math.floor(rnd() * 3)) });
    if (rnd() < 0.5) {
      s.reasons = Object.fromEntries(ls.filter(() => rnd() < 0.5).map((l) => [l.ref, { tags: rnd() < 0.2 ? ["untagged"] : shuffle(["customer", "people", "risk", "speed", "evidence", "process", "long term"]).slice(0, 1 + Math.floor(rnd() * 2)), matches: null }]));
      s.whyText = Object.fromEntries(Object.keys(s.reasons).map((r) => [r, `Why ${NAMES[Math.floor(rnd() * NAMES.length)]} 🙂`]));
    }
    if (rnd() < 0.3) s.debrief = mail.filter(() => rnd() < 0.5).map((v, j) => ({ voter: v, useful: rnd() < 0.2 ? "" : pick(pool), change: "", ref: `d${j}`, submitted: "" }));
    return s;
  });
  const party = T.partyMap(sessions);
  ok(sessions.length > 0 || party.length === 0, "no Sessions: empty Party map");
  for (const g of party) {
    maps++;
    ok(g.statements.length > 0, "every level has a statement");
    ok(g.earlyRead === g.sessions < 3, "early read under 3 Sessions at the level");
    ok(g.quotes.length === 0, "Party map has no quotes");
    for (const st of g.statements) {
      ok(!BAD.test(st), `Party wording: ${st}`);
      ok(/^In the last (\d+ )?[a-z -]+ (\([A-Z][a-z]{2}( \d{4})?( to [A-Z][a-z]{2} \d{4})?\) )?|^In the last [a-z -]+, /.test(st + " "), `count and window: ${st}`);
      ok(!people.some((p) => st.includes(p.name)) && !/@/.test(st) && !/Why /.test(st), `Party statements name no one: ${st}`);
    }
    const voters = Math.max(0, ...sessions.map((s) => new Set(s.loadouts.filter((l) => l.window === s.id + "-2" && !l.flags.manager && !l.flags.panel).map((l) => l.voter)).size));
    if (voters < 5) ok(!g.statements.some((st) => /no one picked/.test(st)), "blind spots need 5 voters");
  }
  ok(JSON.stringify(T.partyMap(sessions)) === JSON.stringify(party), "deterministic");
  for (let i = 0; i < Math.min(size, 6); i++) {
    const m = T.crawlerMap(mail[i], people[i].name, sessions);
    ok(m.length === 0 || m[0].level === "all", "all rooms first");
    const kinds = m.map((g) => g.level).join(",");
    ok(/^(all(,pressure)*(,category)*)?$/.test(kinds), `levels all → pressure → category: ${kinds}`);
    for (const g of m) {
      ok(g.earlyRead === g.sessions < 3, "Crawler early read");
      for (const st of g.statements) {
        ok(!BAD.test(st), `Crawler wording: ${st}`);
        ok(st.startsWith("In the last ") && st.includes(people[i].name), `situational with count: ${st}`);
        ok(!people.some((p, j) => j !== i && st.includes(p.name + " ")) , `names only this Crawler: ${st}`);
      }
      for (const q of g.quotes) ok(typeof q === "string" && q.length > 0, "quotes are saved text");
    }
    const wiped = T.crawlerMap(mail[i], people[i].name, sessions.map(withoutWhyText));
    ok(wiped.every((g) => g.quotes.length === 0), "deleted why text: no quotes");
    ok(JSON.stringify(wiped.map((g) => g.statements)) === JSON.stringify(m.map((g) => g.statements)), "deleted why text: tag statements unchanged");
    for (const d of T.duelPrep(m)) ok(!BAD.test(d) && d.length > 0, `Duel prep wording: ${d}`);
    ok(T.duelPrep(m).length <= 3, "Duel prep: up to three");
  }
}
ok(maps > 500, `generated many maps: ${maps}`);
ok(T.crawlerMap("", "x", ex).length === 0 && T.crawlerMap("nobody@x", "", ex).length === 0, "no voter: empty map");
ok(T.timeWindow(["2025-12-01", "2026-01-30"]) === "Dec 2025 to Jan 2026" && T.timeWindow(["", "bad"]) === "", "time windows");

/* ---------- Privacy: the form says so (C7a); no file that leaves the app imports the map ---------- */
ok(formIntro().includes("private view of patterns"), "form tells Crawlers the manager has a private view of patterns");
{
  // Only the private screens import the map: no PDF, email, export or Gestalt file can carry it.
  const { readFileSync, readdirSync } = await import("node:fs");
  const SRC = "../../src";
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const importers = walk(SRC).filter((f) => /from "@\/(lib|components\/boss)\/thinking-map"/.test(readFileSync(f, "utf8"))).map((f) => f.slice(SRC.length + 1)).sort();
  ok(importers.join() === "components/boss/hub.tsx,components/boss/record.tsx,components/boss/thinking-map.tsx", `only private screens import the map: ${importers}`);
}
console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
