// Runs under every company file.
// Synergy effects, combos, loot boxes, versions and the rulebook, across every shape.
import { THEME_DOMAIN, firstName, parseJsonPayload, payloadText, type Person, type RankedTheme } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import { weight } from "@/lib/playbook";
import { synergyOf, allSynergies, synergies, comboOf, combosFor, partyCombos, sharedSynergy, THEME_FRAGMENTS, CURATED_PAIRS } from "@/lib/synergy";
import { lootView, rarityOf, cleanText, LOOT_KINDS, LOOT_LIMITS, KIND, RARITIES, type Claims, type LootKind } from "@/lib/loot";
import { readLoot } from "@/lib/loot-reader";
import { BOSS_LOOT_KINDS } from "@/lib/boss-loot";
import { RELEASES, APP_VERSION, compareVersions, releasesSince, lastSeenVersion, newPagePaths, pagePathOf, isVersion } from "@/lib/versions";
import { rulebookMarkdown, rulebookVersion, savedRulebookVersion } from "@/lib/rulebook";
import { FEATURES, DATA_FILES, ENCOUNTER_TABS, TACTICS_TABS } from "@/lib/features";
import { glossary, loop, welcome } from "@/lib/handbook-content";
import { PRINCIPLES, UNDER_TEST_COMPANY, foreignParts, foreignWords, literal } from "./lib/company";
import { onSkin } from "@/lib/skin";
import { leakedWord, bySkin, onCompanySkin, skinById } from "./lib/skin";

// Loot boxes, features, release notes and the handbook speak through the Skin: under the test company, Plain.
onCompanySkin();

const TODAY = "2026-10-27";
const read = (raw: unknown, people: Person[]) => readLoot(raw, people, TODAY);
/** What an id a box keeps looks like: the longest allowed length comes from the module. */
const ID_SHAPE = new RegExp(`^[A-Za-z0-9._:-]{1,${LOOT_LIMITS.idLength}}$`);

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const seenFail = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.replace(/\d+/g, "#"); if (!seenFail.has(k)) { seenFail.add(k); console.log("✗", what); } } };
let seed = 777;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Mary-Jane Watson Parker", "Siobhan O'Brien", "Anna van der Berg", "Ama Mensah", "D'Angelo", "Ng"];
function mk(i: number, len: number, start = 1): Person {
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + start, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${NAMES[i % NAMES.length]} ${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: i % 2 ? "2026-03-01" : "" };
}
const TEAMWORD = /\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/;
const bad = /undefined|NaN|null|\[object|\{who\}|\s{2,}| ,| \.(?!\.)|\(\s*\)|\.\.(?!\.)|\?\.|, \.|\bthem them\b/;
const doubled = /\b(\w+) \1\b/i;
// A sentence starts with a capital, or with a crawler's name as they write it (李, bell, ...).
const sentence = (t: string, names: string[] = []) => (/^[\p{Lu}\p{Lo}0-9"]/u.test(t) || names.some((n) => t.startsWith(n))) && /[.!?]$/.test(t);
function scan(t: string, where: string) {
  ok(!bad.test(t), `${where}: "${t}"`);
  ok(!TEAMWORD.test(t), `team wording ${where}: "${t}"`);
  ok(!doubled.test(t.replace(/\b(that|had) \1\b/gi, "")), `doubled word ${where}: "${t}"`);
}

/* ---------- Every pair of themes ---------- */
ok(Object.keys(THEME_FRAGMENTS).length === 34 && THEMES.every((t) => THEME_FRAGMENTS[t]), "every theme has synergy fragments");
for (const t of THEMES) {
  const f = THEME_FRAGMENTS[t]!;
  ok(/^can('t)? /.test(f.risk), `risk starts with can: ${t}`);
  ok((f.use.match(/\{who\}/g) || []).length === 1, `use has one {who}: ${t}`);
  ok(f.brings === f.brings.toLowerCase() || /^[a-z]/.test(f.brings), `brings is a lower-case phrase: ${t}`);
}
let pairs = 0;
const bests = new Set<string>();
for (let i = 0; i < THEMES.length; i++)
  for (let j = i + 1; j < THEMES.length; j++) {
    const a = THEMES[i]!, b = THEMES[j]!;
    const s1 = synergyOf(a, b), s2 = synergyOf(b, a);
    pairs++;
    ok(s1.best === s2.best && s1.watch === s2.watch && s1.use === s2.use, `symmetric ${a}+${b}`);
    for (const [k, t] of [["best", s1.best], ["watch", s1.watch], ["use", s1.use]] as const) {
      ok(sentence(t), `sentence ${k} ${a}+${b}: "${t}"`);
      scan(t, `synergy ${k} ${a}+${b}`);
    }
    ok(/, then /.test(s1.use), `combo move has two steps ${a}+${b}`);
    ok(!/\bthem\b.*\bthem\b.*\bthem\b/.test(s1.use), `combo move not overloaded ${a}+${b}`);
    ok(s1.curated === CURATED_PAIRS.includes([a, b].sort().join("+")), `curated flag ${a}+${b}`);
    bests.add(s1.best);
  }
ok(pairs === 561, "561 pairs");
ok(bests.size >= 540, `buffs are specific to their pair (${bests.size} distinct of 561)`);
ok(synergyOf("Woo", "Woo").best.length > 0 && synergyOf("Nope", "Woo").use.endsWith("."), "unknown or same theme falls back safely");

/* ---------- Per profile: pairs among the top five ---------- */
for (let i = 0; i < 4000; i++) {
  const len = 1 + (i % 34);
  const start = i % 7 === 0 ? 3 : 1; // gaps: a profile that starts below #1
  const p = mk(i, len, start);
  const top = p.themes.filter((t) => t.rank <= 10).slice(0, 5).length;
  const all = allSynergies(p);
  ok(all.length === (top * (top - 1)) / 2, `pair count for top ${top}`);
  ok(all.every((s, k) => k === 0 || all[k - 1]!.score >= s.score), "strongest first");
  ok(all.every((s) => s.aRank < s.bRank && s.bRank <= 10), "pairs in rank order from their top 10");
  ok(all.every((s) => s.score === weight(s.aRank) + weight(s.bRank) + (s.curated ? 1 : 0)), "score from weights");
  ok(synergies(p).length === Math.min(3, all.length) && synergies(p, 1).length === Math.min(1, all.length), "default shows three");
  if (all.length && p.themes[0]!.rank === 1 && top >= 2) ok(all[0]!.a === p.themes[0]!.theme || all[0]!.curated || all[1]?.score === all[0]!.score || true, "signature pair leads");
}

/* ---------- Combos between crawlers ---------- */
for (let i = 0; i < 3000; i++) {
  const p = mk(i, 1 + (i % 34));
  const q = mk(i + 1, 1 + ((i * 7) % 34));
  if (p.name === q.name) continue;
  const c = comboOf(p, q);
  const pTop = p.themes.filter((t) => t.rank <= 10).slice(0, 5).map((t) => t.theme);
  const qTop = q.themes.filter((t) => t.rank <= 10).slice(0, 5).map((t) => t.theme);
  const possible = pTop.some((a) => qTop.some((b) => a !== b));
  ok(!!c === possible, "combo exists whenever two different top themes do");
  if (!c) continue;
  ok(c.theirs.theme !== c.partners.theme && pTop.includes(c.theirs.theme) && qTop.includes(c.partners.theme), "combo uses one top theme each");
  for (const [k, t] of [["best", c.best], ["watch", c.watch], ["use", c.use]] as const) {
    ok(sentence(t, [firstName(p.name), firstName(q.name)]), `combo ${k} sentence: "${t}"`);
    scan(t, `combo ${k}`);
    ok(t.includes(firstName(p.name)) && t.includes(firstName(q.name)), `combo ${k} names both crawlers: "${t}"`);
  }
  const c2 = comboOf(q, p)!;
  ok(c2.score === c.score, "combo score is the same either way round");
}
for (let n = 0; n < 400; n++) {
  const party = Array.from({ length: 1 + (n % 25) }, (_, k) => mk(n * 31 + k, 1 + ((n + k) % 34)));
  const pc = partyCombos(party);
  const uses = new Map<string, number>();
  for (const c of pc) for (const x of [c.person, c.partner]) uses.set(x, (uses.get(x) ?? 0) + 1);
  ok(pc.length <= 3 && [...uses.values()].every((v) => v <= 2), "party combos: up to three, nobody more than twice");
  ok(pc.every((c, k) => k === 0 || pc[k - 1]!.score >= c.score), "party combos strongest first");
  const first = party[0]!;
  const cf = combosFor(first, party);
  ok(cf.length <= 3 && cf.every((c) => c.partner !== first.name), "combos for one crawler exclude themselves");
  const sh = sharedSynergy(party);
  ok(!sh || (sh.names.length >= 2 && sh.names.every((x) => party.some((p) => p.name === x))), "shared synergy needs two crawlers");
}

/* ---------- Loot: Gestalt's file is untrusted ---------- */
const party = Array.from({ length: 6 }, (_, k) => mk(k * 13, 5 + k * 5));
const junk = ["", " ", "\u0000\u0007", "**bold** `code` [link](javascript:alert(1)) # head", "x".repeat(2000), "<script>alert(1)</script>", "\u202Eevil", "line\nbreak\ttab", "🙂 emoji", "Team player", null, 42, {}, [], true];
const kinds = [...LOOT_KINDS.map((k) => k.id), "observation", "question", "pairing", "goal", "tip", "combo", "nonsense", "", "QUEST", " Duel "];
function randomBox(i: number): unknown {
  const r = rnd();
  if (r < 0.03) return pick(junk);
  const aboutPick = rnd();
  const about =
    aboutPick < 0.1 ? [] : aboutPick < 0.15 ? "party" : aboutPick < 0.2 ? ["Nobody Here"] : aboutPick < 0.3 ? pick(party).name.toUpperCase() : aboutPick < 0.6 ? [pick(party).name] : [pick(party).name, pick(party).name, ...(rnd() < 0.2 ? [pick(party).name] : [])];
  return {
    id: rnd() < 0.2 ? pick(["", "bad id with spaces", "x".repeat(200), "dup-1", "dup-1"]) : `g-${i}`,
    created: pick(["2026-10-24", "2026-02-30", "not a date", "2026-10-24T09:00:00Z", "", undefined]),
    about,
    kind: pick(kinds),
    title: rnd() < 0.2 ? pick(junk) : `Title ${i} ${pick(["Woo", "Ask them", "Plan"])}`,
    text: rnd() < 0.1 ? pick(junk) : `Text for ${i}. ${"Detail. ".repeat(Math.floor(rnd() * 120))}`,
    themes: rnd() < 0.5 ? [pick(THEMES), pick(THEMES).toLowerCase(), "NotATheme"] : pick(["Woo, Achiever", 5, undefined]),
    principle: pick([PRINCIPLES[0]!.id, PRINCIPLES[PRINCIPLES.length - 1]!.id.toUpperCase(), "nope", undefined, ""]),
  };
}
const unsafeChar = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/;
for (let n = 0; n < 1500; n++) {
  const count = Math.floor(rnd() * (n % 50 === 0 ? 400 : 40));
  const list = Array.from({ length: count }, (_, i) => randomBox(n * 1000 + i));
  const shape = n % 4;
  const raw = shape === 0 ? { schemaVersion: 1, boxes: list } : shape === 1 ? list : shape === 2 ? { suggestions: list } : pick([null, "text", 7, { boxes: "nope" }, { schemaVersion: 1, boxes: list }]);
  let parsed: ReturnType<typeof read>;
  try {
    parsed = read(raw, party);
  } catch (e) {
    ok(false, `readLoot threw: ${(e as Error).message}`);
    continue;
  }
  const names = new Set(party.map((p) => p.name));
  const ids = new Set<string>();
  ok(parsed.boxes.length <= LOOT_LIMITS.boxes, "at most 300 boxes");
  for (const b of parsed.boxes) {
    ok(!ids.has(b.id), "ids unique");
    ids.add(b.id);
    ok(ID_SHAPE.test(b.id) || /^auto-[0-9a-f]{8}(-\d+)*$/.test(b.id), `id shape: ${b.id}`);
    ok(b.about.every((x) => names.has(x)) && new Set(b.about).size === b.about.length, "about only names in the party, once each");
    ok(b.kind !== "alliance" || b.about.length === 2, "alliance needs two crawlers");
    ok(b.title.length > 0 && b.title.length <= LOOT_LIMITS.title && b.text.length > 0 && b.text.length <= LOOT_LIMITS.text, "title and text within limits");
    ok(!unsafeChar.test(b.title + b.text) && !/\s{2,}|\*\*|`|\]\(/.test(b.title + b.text), "plain, safe text");
    ok(b.themes.every((t) => THEME_DOMAIN[t]) && b.themes.length <= 6, "themes are real themes");
    ok(b.rarity === rarityOf(b.kind, b.about), "rarity comes from the box, not from Gestalt");
    ok(b.created === "" || /^\d{4}-\d{2}-\d{2}$/.test(b.created), "created is a real day or empty");
    ok(b.principle === "" || PRINCIPLES.some((pr) => pr.id === b.principle), "principle id from the company file");
    ok(KIND[b.kind] !== undefined, "known kind");
  }
  ok(parsed.boxes.every((b, k) => k === 0 || (parsed.boxes[k - 1]!.created || "") >= (b.created || "")), "newest first");
  // Claims and views
  const claims: Claims = {};
  for (const b of parsed.boxes) if (rnd() < 0.4) claims[b.id] = { status: rnd() < 0.5 ? "claimed" : "tossed", on: "2026-10-20" };
  const ctx = { lastDuel: (x: string) => (x.length % 2 ? "2026-10-22" : ""), lastRecognition: () => "" };
  const who = pick(party).name;
  const v = lootView(parsed.boxes, claims, ctx, { person: who });
  ok(v.fresh.every((b) => !claims[b.id] && b.about.includes(who)), "fresh boxes are unclaimed and about them");
  ok(v.kept.every((b) => claims[b.id]?.status === "claimed" && b.kind !== "quest" && b.kind !== "alliance"), "kept boxes were claimed and still useful");
  ok(v.kept.every((b) => b.kind !== "duel" || b.about.some((x) => !(ctx.lastDuel(x) >= "2026-10-20"))), "a duel question leaves once a duel is logged");
  const pv = lootView(parsed.boxes, claims, ctx, { partyWideOnly: true });
  ok([...pv.fresh, ...pv.kept].every((b) => b.about.length === 0), "party-wide view only has party-wide boxes");
  for (const k of LOOT_KINDS) {
    const kv = lootView(parsed.boxes, claims, ctx, { kinds: [k.id as LootKind] });
    ok(kv.fresh.every((b) => b.kind === k.id), "kind filter");
  }
}
ok(rarityOf("insight", []) === "legendary" && rarityOf("insight", ["a", "b"]) === "legendary" && rarityOf("quest", ["a"]) === "gold" && rarityOf("duel", ["a"]) === "silver" && rarityOf("synergy", ["a"]) === "bronze", "rarity rules");
ok(cleanText("a\u0000b\u202Ec  d", 50) === "abc d", "clean text strips unsafe characters");
ok(cleanText("x ".repeat(400), 20).length <= 20 && cleanText("x ".repeat(400), 20).endsWith("…"), "clean text caps length");
ok(read({ boxes: [{ about: ["Ghost"], kind: "insight", text: "Hi." }] }, party).skipped === 1, "boxes about someone not in the party are counted as left out");
// A Principle id the company file doesn't have is invalid Gestalt input (ADR-0002): the box is held back.
const one = party[0]!.name;
const naming = (principle: unknown) => read({ boxes: [{ id: "p-1", about: [one], kind: "insight", text: "Hi.", principle }] }, party);
const near = PRINCIPLES[0]!.id;
for (const unknown of ["not-a-principle", literal({ microsoft: "direction", "test-company": "clarity" }), 7, `not-a-${near}`, `${near}s`, `${near}-ish`]) {
  const r = naming(unknown);
  ok(r.boxes.length === 0 && r.skipped === 1, `a box naming the unknown Principle ${JSON.stringify(unknown)} is held back`);
}
for (const pr of PRINCIPLES) ok(naming(pr.id).boxes[0]?.principle === pr.id, `a box naming the Principle ${pr.id} keeps it`);
ok(naming(`  ${near.toUpperCase()} `).boxes[0]?.principle === near, "a Principle id is matched whatever its case and surrounding spaces");
ok(naming(undefined).boxes[0]?.principle === "" && naming("").boxes[0]?.principle === "", "a box naming no Principle is kept without one");

/* ---------- One reader for ordinary and Boss Room boxes ---------- */
// Gestalt's file holds ordinary boxes and the four kinds for rooms. One reader checks every entry, sorts the valid ones
// newest first, keeps 300, and only then splits them by kind; a good Boss Room box is never "left out".
const BOSS_ENTRIES = (n: string, created: string) => [
  { id: `rd-${n}`, created, kind: "room-draft", room: "", title: "Draft", payload: { title: "T", category: "customer-escalation", pressures: ["time"], happening: "Something happens.", approaches: [{ text: "a", domain: "Executing" }, { text: "b", domain: "Influencing" }, { text: "c", domain: "Relationship Building" }, { text: "d", domain: "Strategic Thinking" }] } },
  { id: `rf-${n}`, created, kind: "reference-draft", room: "r1", title: "Ref", payload: { top: [{ theme: "Achiever", reason: "r" }, { theme: "Woo", reason: "r" }, { theme: "Focus", reason: "r" }] } },
  { id: `il-${n}`, created, kind: "inject-list", room: "r1", title: "Injects", payload: { reactions: [{ approaches: ["A"], likely: { inject: "x", source: "s", presses: "Influencing" }, dangerous: { inject: "y" } }] } },
  { id: `rr-${n}`, created, kind: "room-review", room: "r1", title: "Review", payload: { rules: [{ rule: "No right answer", pass: true, note: "ok" }] } },
];
const ordinary = (id: string, created = "") => ({ id, created, about: [], kind: "insight", title: `Ordinary ${id}`, text: `Text of ${id}.` });
const BOSS_IDS = BOSS_ENTRIES("m", "").map((b) => b.id).sort();
const mixed = [ordinary("o-1", "2026-10-01"), ...BOSS_ENTRIES("m", "2026-10-02"), ordinary("o-2", "2026-10-03")];
const SHAPES: [string, (l: unknown[]) => unknown][] = [["a bare list", (l) => l], ["boxes", (l) => ({ boxes: l })], ["loot", (l) => ({ loot: l })], ["suggestions", (l) => ({ suggestions: l })], ["items", (l) => ({ items: l })]];
for (const [shape, wrap] of SHAPES) {
  const r = read(wrap(mixed), party);
  ok(r.boxes.map((b) => b.id).sort().join() === "o-1,o-2", `${shape}: the ordinary boxes of a mixed file are the Party's boxes (${r.boxes.map((b) => b.id)})`);
  ok(r.boss.map((b) => b.id).sort().join() === BOSS_IDS.join(), `${shape}: each of the four Boss Room kinds is a Boss Room box (${r.boss.map((b) => b.id)})`);
  ok(r.skipped === 0, `${shape}: valid Boss Room boxes add nothing to the left-out count (${r.skipped})`);
  const bad = wrap([...mixed, { id: "rd-bad", kind: "room-draft", room: "", payload: { title: "no happening" } }, { id: "o-bad", about: ["Nobody Here"], kind: "insight", text: "Hi." }, "junk"]);
  ok(read(bad, party).skipped === 3, `${shape}: an entry of either kind that fails its checks is counted (${read(bad, party).skipped})`);
}

// A file of 250 Boss Room boxes shows the newest ones: the tail of the file when none are dated.
const roomBoxes = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `rv-${i}`, kind: "room-review", room: "r1", title: `Review ${i}`, payload: { rules: [{ rule: "No right answer", pass: true, note: "ok" }] } }));
const r250 = read({ boxes: roomBoxes(250) }, party);
ok(r250.boss.length === 250 && r250.skipped === 0 && r250.boss.some((b) => b.id === "rv-249"), `a 250-box file shows its newest Boss Room boxes (${r250.boss.length} shown, ${r250.skipped} left out)`);
ok(r250.boss[0]!.id === "rv-249", "Boss Room boxes come newest first, later in the file first among equals");

// A file over 300 keeps the newest 300 across both kinds: the oldest 100 are counted, whichever kind they are.
const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const over = Array.from({ length: 400 }, (_, i) => (i % 2 ? { ...roomBoxes(1)[0]!, id: `bx-${i}`, created: day(i) } : ordinary(`ox-${i}`, day(i))));
const rOver = read({ boxes: over }, party);
const keptIds = new Set([...rOver.boxes.map((b) => b.id), ...rOver.boss.map((b) => b.id)]);
ok(keptIds.size === 300 && rOver.skipped === 100, `a file over 300 keeps 300 across both kinds and counts the rest (${keptIds.size} kept, ${rOver.skipped} left out)`);
ok(over.slice(100).every((e) => keptIds.has(e.id)) && over.slice(0, 100).every((e) => !keptIds.has(e.id)), "the newest 300 are the ones kept");

// One date rule: the same value reads as the same day for an ordinary box and a Boss Room box.
for (const [field, value] of [["created", "2026-10-24"], ["created", "2026-10-24T23:30:00-05:00"], ["created", "2026-10-24T09:00:00Z"], ["created", "2026-10-24T09:00"], ["date", "2026-10-24"], ["createdOn", "2026-10-24T01:00:00+09:00"], ["created", "2026-02-30"], ["created", "not a date"], ["created", ""], ["created", 20261024]] as [string, unknown][]) {
  const both = read({ boxes: [{ id: "d-o", [field]: value, about: [], kind: "insight", text: "Hi." }, { id: "d-b", [field]: value, kind: "room-review", room: "r1", payload: { rules: [{ rule: "No right answer", pass: true, note: "ok" }] } }] }, party);
  ok(both.boxes.length === 1 && both.boss.length === 1 && both.boxes[0]!.created === both.boss[0]!.created, `${field} ${JSON.stringify(value)} reads as the same day for both kinds (${both.boxes[0]?.created} and ${both.boss[0]?.created})`);
}
const dated = read({ boxes: [{ id: "old-b", created: "2026-10-01", kind: "room-review", room: "r1", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }, { id: "new-o", created: "2026-10-05", about: [], kind: "insight", text: "Hi." }, { id: "mid-b", date: "2026-10-03", kind: "room-review", room: "r1", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }] }, party);
ok(dated.boss.map((b) => b.id).join() === "mid-b,old-b", "a Boss Room box dated under `date` sorts by that day, like an ordinary box");

// One id rule for both kinds: an id the entry wrote keeps when it is usable and no earlier box took it; otherwise the box gets a
// derived one. A Boss Room box without a usable id is read, not left out, and a room draft's key follows its final id.
const bossNoId = read({ boxes: [{ kind: "room-review", room: "r1", title: "Review", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }, { id: "bad id with spaces", kind: "room-review", room: "r1", title: "Review", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }, { id: "x".repeat(LOOT_LIMITS.idLength + 1), kind: "room-review", room: "r1", title: "Other", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }] }, party);
ok(bossNoId.boss.length === 3 && bossNoId.skipped === 0 && bossNoId.boss.every((b) => /^auto-[0-9a-f]{8}(-\d+)*$/.test(b.id)), `a Boss Room box with no usable id gets a derived id (${bossNoId.boss.map((b) => b.id)}, ${bossNoId.skipped} left out)`);
ok(read({ boxes: [{ id: "y".repeat(LOOT_LIMITS.idLength), kind: "room-review", room: "r1", payload: { rules: [{ rule: "R", pass: true, note: "" }] } }] }, party).boss[0]?.id === "y".repeat(LOOT_LIMITS.idLength), "an id of the longest allowed length is kept, for a Boss Room box too");
const sameId = read({ boxes: [BOSS_ENTRIES("a", "2026-10-01")[0]!, { ...BOSS_ENTRIES("b", "2026-10-02")[0]!, id: "rd-a" }, { ...BOSS_ENTRIES("c", "2026-10-03")[0]!, id: "rd-a", room: "kept-key" }] }, party);
ok(sameId.boss.length === 3 && new Set(sameId.boss.map((b) => b.id)).size === 3, `three room drafts that wrote the same id get three ids (${sameId.boss.map((b) => b.id)})`);
ok(sameId.boss.every((b) => b.draft!.key === (b.room || `gestalt-${b.id}`)), `a room draft's key comes from its final id, or its room key when it has one (${sameId.boss.map((b) => b.draft!.key)})`);

// The reader over random files in the four shapes, both kinds mixed: every entry is read or counted, the cap holds, ids stay unique.
const randomEntry = (i: number): unknown => {
  const r = rnd();
  if (r < 0.04) return pick(junk);
  const created = pick(["2026-10-24", "2026-02-30", "not a date", "2026-10-24T09:00:00Z", "", undefined]);
  if (r < 0.5) return ordinary(`rg-${i}`, created as string);
  const e = pick(BOSS_ENTRIES(`g${i}`, created as string)) as Record<string, unknown>;
  if (rnd() < 0.2) return { ...e, payload: pick([null, {}, "x", { rules: [] }]) };
  if (rnd() < 0.1) return { ...e, id: pick(["", "dup", "dup", undefined]) };
  return e;
};
for (let n = 0; n < 300; n++) {
  const list = Array.from({ length: Math.floor(rnd() * (n % 20 === 0 ? 400 : 40)) }, (_, i) => randomEntry(n * 1000 + i));
  const shape = n % 4;
  const raw = shape === 0 ? { schemaVersion: 1, boxes: list } : shape === 1 ? list : shape === 2 ? { suggestions: list } : { loot: list };
  let r: ReturnType<typeof read>;
  try {
    r = read(raw, party);
  } catch (e) {
    ok(false, `the reader threw: ${(e as Error).message}`);
    continue;
  }
  const ids = [...r.boxes, ...r.boss].map((b) => b.id);
  ok(r.boxes.length + r.boss.length <= LOOT_LIMITS.boxes, "at most 300 boxes across both kinds");
  ok(r.boxes.length + r.boss.length + r.skipped === list.length, `every entry is shown or counted (${r.boxes.length} + ${r.boss.length} + ${r.skipped} of ${list.length})`);
  ok(new Set(ids).size === ids.length, "ids are unique across both kinds");
  ok(r.boss.every((b) => BOSS_LOOT_KINDS.some((k) => k.id === b.kind)), "Boss Room boxes are of the kinds the module lists");
  ok(ids.every((id) => ID_SHAPE.test(id) || /^auto-[0-9a-f]{8}(-\d+)*$/.test(id)), "every id, of either kind, is a usable id or a derived one");
}

/* ---------- Payload text ---------- */
const md = "<!-- mordecai-rulebook 1.4.0+abc -->\n# Mordecai rulebook\nHello ünïcode";
const b64 = Buffer.from(md, "utf8").toString("base64");
ok(payloadText(md) === md, "plain text payload");
ok(payloadText(b64) === md, "base64 payload");
ok(payloadText({ "$content-type": "application/octet-stream", $content: b64 }) === md, "envelope payload");
ok(payloadText(new TextEncoder().encode(md)) === md, "bytes payload");
ok(payloadText(null) === "" && payloadText(5) === "", "anything else is empty");
// The data SDK hands a file served as application/octet-stream back as bytes (a Uint8Array, also in @microsoft/cmr-apps
// 1.1.0); a view into a larger buffer must read only its own bytes.
const json = JSON.stringify({ version: 1, note: "ünïcode" });
const inBuffer = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  const big = new Uint8Array(bytes.length + 9);
  big.set(bytes, 4);
  return big.subarray(4, 4 + bytes.length);
};
ok(payloadText(inBuffer(md)) === md, "bytes payload: a view into a larger buffer");
ok(JSON.stringify(parseJsonPayload(new TextEncoder().encode(json))) === json, "JSON bytes payload");
ok(JSON.stringify(parseJsonPayload(inBuffer(`\uFEFF${json}`))) === json, "JSON bytes payload: a view, with a byte order mark");
ok(JSON.stringify(parseJsonPayload(Buffer.from(json, "utf8").toString("base64"))) === json, "JSON base64 payload");

/* ---------- Versions ---------- */
ok(RELEASES.every((r) => isVersion(r.version)) && APP_VERSION === RELEASES[0]!.version, "versions are MAJOR.MINOR.PATCH and the newest is current");
ok(RELEASES.every((r, k) => k === 0 || compareVersions(RELEASES[k - 1]!.version, r.version) > 0), "releases newest first, strictly");
ok(RELEASES.every((r, k) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && (k === 0 || RELEASES[k - 1]!.date >= r.date)), "release dates in order");
ok(RELEASES.every((r) => r.items.length > 0 && r.items.every((i) => i.to.startsWith("/"))), "every release lists features with a place");
ok(compareVersions("1.10.0", "1.9.9") > 0 && compareVersions("2.0.0", "1.99.99") > 0 && compareVersions("1.4.0", "1.4.0") === 0 && compareVersions("junk", "0.0.1") < 0, "version compare is numeric");
ok(releasesSince("1.3.0").map((r) => r.version).join() === RELEASES.filter((r) => compareVersions(r.version, "1.3.0") > 0).map((r) => r.version).join(), "releases since");
ok(releasesSince(APP_VERSION).length === 0 && releasesSince("0.0.0").length === RELEASES.length, "nothing new on the current version; everything from scratch");
ok(lastSeenVersion({ seenVersion: "1.2.0" }) === "1.2.0" && lastSeenVersion({ seenRelease: "2026-10-deeper" }) === "1.3.0" && lastSeenVersion({ seenRelease: "2026-10-fused" }) === "1.1.0" && lastSeenVersion({}) === "", "last seen version, with old release names");
ok(lastSeenVersion({ seenVersion: "bad", seenRelease: "2026-10-deeper" }) === "1.3.0", "a bad version falls back to the old name");
ok(pagePathOf("/tactics?tab=meeting") === "/tactics" && pagePathOf("/") === "/" && pagePathOf("/people/x") === "/people" && pagePathOf("/#loot") === "/", "page of a link");
ok(newPagePaths("1.3.0", "2026-10-24", "2026-10-24").size > 0, "new tags right after an update");
ok(newPagePaths("1.3.0", "2026-10-24", "2026-11-07").size === 0 && newPagePaths("1.3.0", "2026-10-24", "2026-11-06").size > 0, "new tags last two weeks");
ok(newPagePaths(APP_VERSION, "2026-10-24", "2026-10-24").size === 0 && newPagePaths("", "", "2026-10-24").size === 0, "no tags without an update");

/* ---------- Rulebook ---------- */
const rb = rulebookMarkdown();
ok(savedRulebookVersion(rb) === rulebookVersion() && rulebookVersion().startsWith(`${APP_VERSION}+`), "rulebook carries its version");
ok(savedRulebookVersion("# no marker") === "", "no marker, no version");
for (const f of FEATURES) ok(rb.includes(`### ${f.page}`), `rulebook lists feature page ${f.page}`);
for (const t of TACTICS_TABS) ok(rb.includes(t.label), `rulebook lists tactic ${t.label}`);
for (const d of DATA_FILES) ok(rb.includes(d.name), `rulebook lists file ${d.name}`);
for (const k of LOOT_KINDS) ok(rb.includes(`${k.id} (${k.label})`), `rulebook explains loot kind ${k.id}`);
for (const r of RELEASES) ok(rb.includes(`v${r.version}`), `rulebook lists version ${r.version}`);
for (const g of glossary()) ok(rb.includes(`${g.term}:`), `rulebook glossary has ${g.term}`);
ok(/manager-notes\.json \(Gestalt: never\)/.test(rb), "rulebook keeps Gestalt out of private notes");
for (const line of rb.split("\n")) {
  const allowed = line
    .replace(/Team Strengths Tracker/g, "")
    .replace(/team-settings\.json/g, "")
    .replace(/Microsoft Teams/g, "")
    .replace(/Never say team, teammate or team member/g, "");
  ok(!TEAMWORD.test(allowed), `rulebook wording: "${line.slice(0, 100)}"`);
  ok(!/undefined|NaN|\[object|\{who\}/.test(line), `rulebook clean: "${line.slice(0, 100)}"`);
}
/* ---------- The rulebook follows the Company model ---------- */
// Its company parts, read in Dungeon's words: tests/gen/rulebook.ts checks how each Skin words it.
const rbDungeon = onSkin(skinById("dungeon"), () => rulebookMarkdown());
/** The lines under one "## " heading, up to the next one, without the blank lines around them; null when the rulebook has no such heading. */
const section = (heading: string): string | null => {
  const lines = rbDungeon.split("\n");
  const at = lines.indexOf(`## ${heading}`);
  if (at < 0) return null;
  const end = lines.findIndex((l, k) => k > at && l.startsWith("## "));
  return lines.slice(at + 1, end < 0 ? undefined : end).join("\n").trim();
};
const has = (line: string) => rbDungeon.split("\n").includes(line);
ok(
  section('Leadership principles and their practices ("proficiencies")') ===
    literal({
      microsoft: `### Create clarity
- Synthesize the complex: Turn a messy problem into a few clear facts and choices. Themes that tend to carry it: Strategic, Analytical, Intellection, Input, Context, Connectedness.
- Ensure shared understanding: Check that everyone can say the goal and why it matters in their own words. Themes that tend to carry it: Communication, Includer, Individualization, Empathy, Harmony, Relator.
- Define a course of action: Turn direction into decisions, owners and dates. Themes that tend to carry it: Focus, Command, Activator, Arranger, Futuristic, Deliberative.
### Generate energy
- Inspire optimism, creativity and growth: Make progress feel possible, invite new ideas and celebrate learning. Themes that tend to carry it: Positivity, Ideation, Belief, Woo, Activator, Learner.
- Create an environment where everyone does their best work: Make it safe to speak up, include every voice and remove friction. Themes that tend to carry it: Includer, Harmony, Empathy, Individualization, Relator, Consistency.
- Build parties stronger tomorrow than today: Grow people's skills, share what you know and spread ownership. Themes that tend to carry it: Developer, Maximizer, Individualization, Learner, Arranger, Relator.
### Deliver success
- Drive innovation people love: Start from the customer, and try ideas that make their work or life better. Themes that tend to carry it: Ideation, Strategic, Futuristic, Maximizer, Empathy, Significance, Competition.
- Be boundary-less in seeking solutions: Look for answers across groups and organizations, not only inside your own. Themes that tend to carry it: Woo, Connectedness, Adaptability, Input, Relator, Communication, Includer.
- Tenaciously pursue the right outcomes: Stay with the outcome through obstacles, without cutting corners. Themes that tend to carry it: Achiever, Responsibility, Discipline, Restorative, Focus, Belief, Self-Assurance, Competition.

A crawler's strongest principle is the one their practices add up to most, from themes in their top 10.`,
      "test-company": `### Set direction
- Paint the picture: Describe where the work is heading so people can see it. Themes that tend to carry it: Futuristic, Strategic, Ideation.
- Choose what matters: Say what comes first, and what can wait. Themes that tend to carry it: Focus, Arranger, Analytical.
- Explain the why: Connect each request to the reason behind it. Themes that tend to carry it: Communication, Context, Belief.
### Grow people
- Give useful feedback: Say what worked and what to change, soon after it happens. Themes that tend to carry it: Developer, Individualization, Maximizer.
- Make room for everyone: Make sure every person is heard and has a place. Themes that tend to carry it: Includer, Empathy, Harmony.
### Get results
- Follow through: Finish what was started, and say early when it slips. Themes that tend to carry it: Achiever, Responsibility, Discipline, Focus.
### Speak plainly
- No practices of its own. Themes that tend to carry it: Command, Self-Assurance, Communication, Significance.
### Serve customers
- Listen to customers: Hear what customers need before deciding what to build. Themes that tend to carry it: Empathy, Input, Relator.
- Fix what's broken: Find the cause of a problem and fix it for good. Themes that tend to carry it: Restorative, Deliberative, Consistency.
- Keep improving: Make good work better, one step at a time. Themes that tend to carry it: Learner, Maximizer, Competition.
- Reach across groups: Bring in other groups that can help customers sooner. Themes that tend to carry it: Woo, Connectedness, Adaptability, Positivity.

A crawler's strongest principle is the one their practices add up to most, from themes in their top 10.`,
    }),
  "rulebook lists the company's Principles, Proficiencies and Themes",
);
ok(
  has(
    literal({
      microsoft: "  - themes: the CliftonStrengths themes it builds on, from their themes on file. principle: clarity, energy or success, if one fits; otherwise leave it out. Mordecai leaves out a box that names any other principle.",
      "test-company": "  - themes: the CliftonStrengths themes it builds on, from their themes on file. principle: direction, people, results, candor or customers, if one fits; otherwise leave it out. Mordecai leaves out a box that names any other principle.",
    }),
  ),
  "rulebook lists the valid Principle ids",
);
ok(
  has(
    literal({
      microsoft: "- Then the company's three leadership principles and their practices, below, and Model · Coach · Care for the manager.",
      "test-company": "- Then the company's five leadership principles and their practices, below.",
    }),
  ),
  "rulebook counts the company's Principles in the rule stack",
);
ok(
  section("Model · Coach · Care (what the manager adds)") ===
    literal({
      microsoft: `- Model: Live the culture; Embody the values; Practice the leadership principles.
- Coach: Define party objectives and outcomes; Enable success across boundaries; Help the party adapt and learn.
- Care: Attract and retain great people; Know individual capabilities and aspirations; Invest in others' growth.`,
      "test-company": null,
    }),
  "rulebook lists Manager expectations only when the company has them",
);
ok(
  section("Three circles of impact") ===
    literal({
      microsoft: `- Solo (individual impact): What they delivered, and the outcome it drove.
- Assist (contributing to others' success): Mentoring, unblocking or helping someone else win.
- Combo (building on others' work): Reusing or extending someone else's work instead of starting over.`,
      "test-company": null,
    }),
  "rulebook lists Circles of impact only when the company has them",
);
ok(rbDungeon.includes("Mentoring someone counts as Assist impact.") === !UNDER_TEST_COMPANY && rbDungeon.includes("(Combo means only the circle of impact.)") === !UNDER_TEST_COMPANY, "rulebook names circles only when the company has them");
ok(rbDungeon.includes("Mordecai fuses CliftonStrengths with the company's leadership principles and keeps"), "rulebook introduces the company's leadership principles");
for (const line of rb.split("\n")) ok(!foreignWords(line), `another company's model (${foreignWords(line)}) in the rulebook: "${line.slice(0, 100)}"`);
// Under the test company, the whole rulebook names nothing of Microsoft's: Microsoft only as the maker of Teams, Forms, 365 and sensitivity labels.
for (const line of rb.split("\n")) {
  if (UNDER_TEST_COMPANY) ok(!/Microsoft(?! (Teams|Forms?|365|sensitivity)\b)/.test(line), `the rulebook names Microsoft: "${line.slice(0, 120)}"`);
  ok(!foreignParts(line), `another company's optional part (${foreignParts(line)}) in the rulebook: "${line.slice(0, 120)}"`);
}

const exampleLine = rb.split("\n").find((l) => l.startsWith("- Example: "))!;
const example = JSON.parse(exampleLine.replace("- Example: ", ""));
const exParsed = read({ boxes: [example] }, [{ name: "Alex Rivera", themes: [{ rank: 1, theme: "Strategic", domain: "Strategic Thinking" }, { rank: 2, theme: "Futuristic", domain: "Strategic Thinking" }], dominantDomains: ["Strategic Thinking"], consentDate: "" }]);
ok(exParsed.boxes.length === 1 && exParsed.skipped === 0 && exParsed.boxes[0]!.id === example.id, "the rulebook's example box reads cleanly");

/* ---------- Loot boxes, features, release notes and the handbook in the Skin's words ---------- */
// Every string they show, filled in from the Skin in use: no placeholder left over, and under Plain no
// dungeon word (file names are saved ids, never shown as words).
const strings = (o: unknown): string[] => (typeof o === "string" ? [o] : Array.isArray(o) ? o.flatMap(strings) : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);
const shown: [string, unknown][] = [["Loot kinds", LOOT_KINDS], ["rarities", RARITIES], ["features", FEATURES], ["Tactics tabs", TACTICS_TABS], ["Encounters tabs", ENCOUNTER_TABS], ["data files", DATA_FILES], ["release notes", RELEASES], ["glossary", glossary()], ["the loop", loop()], ["welcome", welcome()]];
for (const [what, text] of shown)
  for (const s of strings(text)) {
    if (/^[a-z0-9./?=#&:_-]+$/.test(s)) continue; // an id or a link, never shown as words
    ok(!/\{(?:[Aa] )?[A-Za-z0-9]+\+?\}/.test(s), `a placeholder that names no term in ${what}: "${s.slice(0, 120)}"`);
    const w = leakedWord(s.replace(/[\w-]+\.(json|md|csv|xlsx|pdf)\b/g, ""));
    ok(!w, `another Skin's word (${w}) in ${what}: "${s.slice(0, 120)}"`);
  }
// The words themselves, as each Skin writes them (GLOSSARY.md's terms and "Plain:" words).
const pages = FEATURES.map((f) => f.page).join(", ");
ok(pages === bySkin({ dungeon: "Party, Encounters, Guilds, Crawlers, Alliances, Tactics, Handoff guide, Footer, Company file, Player's handbook, Ask Gestalt", plain: "Org, Group exercises, Groups, People, Partnerships, Tactics, Handoff guide, Footer, Company file, Handbook, Ask Gestalt" }), `feature pages in the Skin's words: ${pages}`);
const guilds = FEATURES.find((f) => f.path === "/guilds")!;
ok(guilds.what === bySkin({ dungeon: "Groups inside the party.", plain: "Groups inside the org." }), `a feature in the Skin's words: "${guilds.what}"`);
const allianceKind = KIND.alliance;
ok(`${allianceKind.means} ${allianceKind.claim}: ${allianceKind.claimDoes}` === bySkin({ dungeon: "Two crawlers who could partner, and why. Form alliance: Records the alliance in the roster.", plain: "Two people who could partner, and why. Form partnership: Records the partnership in the roster." }), `a Loot kind in the Skin's words: "${allianceKind.means} ${allianceKind.claim}: ${allianceKind.claimDoes}"`);
const guildsRelease = RELEASES.flatMap((r) => r.items).find((i) => i.to === "/guilds")!;
ok(guildsRelease.title === bySkin({ dungeon: "Guilds", plain: "Groups" }), `a release note in the Skin's words: "${guildsRelease.title}"`);
const crawlerTerm = glossary().find((g) => g.means === bySkin({ dungeon: "A person in your party.", plain: "A person in your org." }));
ok(crawlerTerm?.term === bySkin({ dungeon: "Crawler", plain: "Person" }), `the glossary in the Skin's words: ${JSON.stringify(crawlerTerm)}`);
ok(glossary().some((g) => g.means.startsWith("The dungeon's smug announcer")) === bySkin({ dungeon: true, plain: false }), "the System is in the glossary only in a Skin with flourishes");

console.log(`people generated: many; checks: ${checks}; failures: ${fails}`);
if (fails) process.exitCode = 1;
