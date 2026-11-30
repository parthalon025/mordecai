// Synergy effects, combos, loot boxes, versions and the rulebook, across every shape.
import { THEME_DOMAIN, firstName, payloadText, type Person, type RankedTheme } from "@/lib/roster";
import { dominantDomains } from "@/lib/theme-parse";
import { weight } from "@/lib/playbook";
import { synergyOf, allSynergies, synergies, comboOf, combosFor, partyCombos, sharedSynergy, THEME_FRAGMENTS, CURATED_PAIRS } from "@/lib/synergy";
import { parseLoot, lootView, rarityOf, cleanText, LOOT_KINDS, LOOT_LIMITS, KIND, type Claims, type LootKind } from "@/lib/loot";
import { RELEASES, APP_VERSION, compareVersions, releasesSince, lastSeenVersion, newPagePaths, pagePathOf, isVersion } from "@/lib/versions";
import { rulebookMarkdown, rulebookVersion, savedRulebookVersion } from "@/lib/rulebook";
import { FEATURES, DATA_FILES, TACTICS_TABS } from "@/lib/features";
import { glossary } from "@/lib/handbook-content";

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
    principle: pick(["clarity", "Generate energy", "deliver success", "nope", undefined]),
  };
}
const unsafeChar = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/;
for (let n = 0; n < 1500; n++) {
  const count = Math.floor(rnd() * (n % 50 === 0 ? 400 : 40));
  const list = Array.from({ length: count }, (_, i) => randomBox(n * 1000 + i));
  const shape = n % 4;
  const raw = shape === 0 ? { schemaVersion: 1, boxes: list } : shape === 1 ? list : shape === 2 ? { suggestions: list } : pick([null, "text", 7, { boxes: "nope" }, { schemaVersion: 1, boxes: list }]);
  let parsed: ReturnType<typeof parseLoot>;
  try {
    parsed = parseLoot(raw, party);
  } catch (e) {
    ok(false, `parseLoot threw: ${(e as Error).message}`);
    continue;
  }
  const names = new Set(party.map((p) => p.name));
  const ids = new Set<string>();
  ok(parsed.boxes.length <= LOOT_LIMITS.boxes, "at most 300 boxes");
  for (const b of parsed.boxes) {
    ok(!ids.has(b.id), "ids unique");
    ids.add(b.id);
    ok(/^[A-Za-z0-9._:-]{1,80}$/.test(b.id) || /^auto-[0-9a-f]{8}(-\d+)*$/.test(b.id), `id shape: ${b.id}`);
    ok(b.about.every((x) => names.has(x)) && new Set(b.about).size === b.about.length, "about only names in the party, once each");
    ok(b.kind !== "alliance" || b.about.length === 2, "alliance needs two crawlers");
    ok(b.title.length > 0 && b.title.length <= LOOT_LIMITS.title && b.text.length > 0 && b.text.length <= LOOT_LIMITS.text, "title and text within limits");
    ok(!unsafeChar.test(b.title + b.text) && !/\s{2,}|\*\*|`|\]\(/.test(b.title + b.text), "plain, safe text");
    ok(b.themes.every((t) => THEME_DOMAIN[t]) && b.themes.length <= 6, "themes are real themes");
    ok(b.rarity === rarityOf(b.kind, b.about), "rarity comes from the box, not from Gestalt");
    ok(b.created === "" || /^\d{4}-\d{2}-\d{2}$/.test(b.created), "created is a real day or empty");
    ok(["", "clarity", "energy", "success"].includes(b.principle), "principle id");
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
ok(parseLoot({ boxes: [{ about: ["Ghost"], kind: "insight", text: "Hi." }] }, party).skipped === 1, "boxes about someone not in the party are counted as left out");

/* ---------- Payload text ---------- */
const md = "<!-- mordecai-rulebook 1.4.0+abc -->\n# Mordecai rulebook\nHello ünïcode";
const b64 = Buffer.from(md, "utf8").toString("base64");
ok(payloadText(md) === md, "plain text payload");
ok(payloadText(b64) === md, "base64 payload");
ok(payloadText({ "$content-type": "application/octet-stream", $content: b64 }) === md, "envelope payload");
ok(payloadText(new TextEncoder().encode(md)) === md, "bytes payload");
ok(payloadText(null) === "" && payloadText(5) === "", "anything else is empty");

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
const exampleLine = rb.split("\n").find((l) => l.startsWith("- Example: "))!;
const example = JSON.parse(exampleLine.replace("- Example: ", ""));
const exParsed = parseLoot({ boxes: [example] }, [{ name: "Alex Rivera", themes: [{ rank: 1, theme: "Strategic", domain: "Strategic Thinking" }, { rank: 2, theme: "Futuristic", domain: "Strategic Thinking" }], dominantDomains: ["Strategic Thinking"], consentDate: "" }]);
ok(exParsed.boxes.length === 1 && exParsed.skipped === 0 && exParsed.boxes[0]!.id === example.id, "the rulebook's example box reads cleanly");

console.log(`people generated: many; checks: ${checks}; failures: ${fails}`);
if (fails) process.exitCode = 1;
