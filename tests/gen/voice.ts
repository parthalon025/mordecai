// Announcer VOICE check: does every line sound like the smug dungeon announcer (the System),
// tuned to Microsoft, AI, office and remote-work banter? Rules from the voice prompt.
import { ALL_LINES, announceBox, claimLine, tossLine, shapeOf, whoOf } from "@/lib/loot-announcer";
import { rarityOf, LOOT_KINDS, type LootBox, type LootKind, type Rarity } from "@/lib/loot";
import { ownWordsOf, skinById } from "./lib/skin";
const { HOOK, REVEAL, QUIP, KICKER, SINCERE, APPLAUSE, COUNTDOWN, BREAKING, LETDOWN, LETDOWN_END, SIGNOFF, CLAIM, TOSS, UNDO, ALREADY_ALLIES, EMPTY, CHECK_NONE, CHECK_SOME } = ALL_LINES;
let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

// What the voice is made of
const OFFICE = /\b(Teams|Copilot|SharePoint|Excel|Outlook|OneDrive|Ctrl\+Z|Save button|Recycle Bin|version history|meeting|meetings|invite|calendar|calendars|inbox|email|emails|Reply All|reply|chat|thread|stand-up|all-hands|org chart|reorg|slide|slides|pre-read|doc|spreadsheet|backlog|tracker|ticket|IT|status updates?|out-of-office|conference room|whiteboard|budget code|quarter|leadership|channel|shared channel|cursor|cursors|intranet|tab|screen share|share your screen|mute|muted|unmute|on mute|camera|microphone|Wi-Fi|VPN|dongle|supply closet|call|calls|virtual hand|emoji|thumbs-up|AI|algorithm|cloud|buffering|summary|FINAL_v7|macro|recap|feature|offline|circle back|quick question|HIGH importance|follow-up emails|HDMI|3 o'clock|Friday|Tuesday|7 a\.m\.)\b/i;
// The Dungeon Skin's own words (from the Skin registry, through tests/gen/lib/skin.ts), plus the show's own words no Skin names.
const SHOW = /\b(sponsors|audience|inventory|skill tree|ALLIES)\b/i;
const dungeonWord = ownWordsOf(skinById("dungeon"));
const dungeonFlavour = (l: string) => !!dungeonWord(l) || SHOW.test(l);
// The Dungeon Skin's grades as the System shouts them, by saved rarity id.
const GRADE = (r: Rarity) => skinById("dungeon").labels.rarities[r].toUpperCase();
const CAPS = /\b[A-Z]{3,}\b/; // emphatic capitals (3+ letters)
const ACRONYM = /^(VPN|FINAL_v7)$/;
const emphatic = (t: string) => (t.match(/\b[A-Z][A-Z'-]{2,}\b/g) || []).some((w) => !ACRONYM.test(w)) || /!/.test(t);
const NEUTRAL = /\b(thank you for|please note|we apologi[sz]e|your request|has been successfully|kindly|click here|dear|for assistance|sorry for the inconvenience)\b/i;
const INSULT = /\b(lazy|incompetent|stupid|idiot|useless|failure|worthless|slacker|loser|dumb|weak|pathetic|underperform\w*|performance|rating|potential)\b/i;
// The books' characters, which the announcer never borrows (the System is the Dungeon Skin's own announcer: its name is allowed).
const BOOK_CAST = /\b(Carl|Donut|Borant|Syndicate|Odette|Katia|Mongo|Zev|Mordecai)\b/;
const fromTheBook = (l: string) => BOOK_CAST.exec(l)?.[0] || "";
const STAGE = /\(laughs|\(pause|\*[^*]+\*|\[[^\]]+\]|stage direction/i;
const IMPORTANT = /(HIGH importance|CONFIDENTIAL|reverence|Guard it|Breaking news|HOLD YOUR CALLS|STOP SCROLLING|Don't close that tab|Big energy|twice as useful|look how much|Attention)/i;
const INCONVENIENT = /(calendars?|alignment|meeting|thread|whiteboard|cursors|facilitator|inconvenient|snacks|slot)/i;
const PROFANE = /\b(damn|hell|crap|shit|fuck|bastard)\b/i;

const allLines = (o: Record<string, string[]>) => Object.values(o).flat();
const every = [...allLines(HOOK), ...allLines(REVEAL), ...allLines(QUIP), ...allLines(KICKER), ...SINCERE, ...APPLAUSE, ...COUNTDOWN, ...BREAKING, ...LETDOWN, ...LETDOWN_END, ...SIGNOFF, ...allLines(CLAIM), ...TOSS, ...UNDO, ...ALREADY_ALLIES, ...EMPTY, ...CHECK_NONE, ...CHECK_SOME];

// 1. Never neutral, never insulting a crawler, never borrowed, never stage directions
const AWKWARD = /\b(ask|asks|asked|asking|question|questions)\b/i;
for (const l of every) {
  ok(!AWKWARD.test(l), `says ask or question: ${l}`);
  ok(!NEUTRAL.test(l), `sounds like customer service: ${l}`);
  ok(!INSULT.test(l), `judges or insults a person: ${l}`);
  ok(!fromTheBook(l), `borrows from the books (${fromTheBook(l)}): ${l}`);
  ok(!STAGE.test(l), `has stage directions: ${l}`);
  ok(!PROFANE.test(l), `profanity: ${l}`);
}
// 2. Hooks: a dramatic setup that is short and loud
for (const [r, list] of Object.entries(HOOK)) for (const h of list) {
  ok(h.length <= 50, `hook too long to be a setup (${r}): ${h}`);
  ok(emphatic(h) || /\.$/.test(h) && /\b[A-Z]{3,}\b|\.\s/.test(h), `hook isn't theatrical (${r}): ${h}`);
}
// 2b. Format frames are theatrical, and the Bronze letdown is condescending, not cruel
for (const l of [...SINCERE, ...APPLAUSE, ...COUNTDOWN, ...BREAKING, ...LETDOWN, ...SIGNOFF]) ok(emphatic(l) || OFFICE.test(l), `frame line has no voice: ${l}`);
// The grade is the box's, filled in when the line is said ({RARITY}).
for (const l of LETDOWN) ok(l.includes("{RARITY}"), `letdown doesn't name the grade: ${l}`);
// 3. Reveals name the rarity, loudly
for (const [r, list] of Object.entries(REVEAL)) for (const l of list) ok(l.includes("{RARITY}"), `reveal doesn't shout the ${r} grade: ${l}`);
// 4. Quips: a sarcastic observation grounded in office, AI or remote-work life
for (const [k, list] of Object.entries(QUIP)) {
  for (const q of list) {
    ok(OFFICE.test(q), `quip has no Microsoft, AI, office or remote-work joke (${k}): ${q}`);
    ok(/\{who\}/.test(q), `quip doesn't say who it's for (${k}): ${q}`);
    ok(q.length <= 180, `quip runs on (${k}, ${q.length}): ${q}`);
  }
  ok(list.filter((q) => OFFICE.test(q)).length >= Math.ceil(list.length * 0.6), `too few office/AI/remote jokes for ${k}`);
}
// 5. Rarity framing: common loot suspiciously important, legendary dangerously inconvenient
for (const k of KICKER.bronze) ok(IMPORTANT.test(k) || OFFICE.test(k), `bronze kicker isn't mock-important: ${k}`);
ok(KICKER.bronze.filter((k) => IMPORTANT.test(k)).length >= 3, "bronze loot is oversold often enough");
for (const k of KICKER.legendary) ok(INCONVENIENT.test(k), `legendary kicker isn't inconvenient: ${k}`);
for (const k of allLines(KICKER)) ok(OFFICE.test(k) || dungeonFlavour(k) || /!/.test(k), `kicker has no bite: ${k}`);
// 6. Emotional range across the pools: fake sincerity, unearned excitement, condescension, delighted malice, mock applause, rhetorical questions
const range: [string, RegExp, number][] = [
  ["unearned excitement (CAPS + !)", /\b[A-Z]{4,}\b.*!|!.*\b[A-Z]{4,}\b/, 25],
  ["mock applause / audience", /\b(audience|sponsors|applause|clapped|confetti|drumroll|chanting|wild)\b/i, 8],
  ["rhetorical questions", /\?/, 8],
  ["condescension", /\b(Look at you|Sure you did|Low bar|Mildly|which I know is asking a lot|Not flashy|Modest|Unlike your)\b/i, 5],
  ["delighted malice / consequences", /\b(Side effects|Warning|costs everything|No take-backs|watching|burst into flames|backlog|hibernate|Good luck|wait 93 days|whole quarter)\b/i, 6],
  ["Microsoft products", /\b(Teams|Copilot|SharePoint|Excel|Outlook|OneDrive|Ctrl\+Z|Recycle Bin|version history)\b/, 8],
  ["AI banter", /\b(AI|Copilot|algorithm|buffering|Gestalt)\b/, 5],
  ["remote-work banter", /\b(mute|unmute|camera|microphone|Wi-Fi|VPN|screen|virtual hand|on a call|call)\b/i, 8],
  ["meeting and inbox banter", /\b(meeting|invite|calendar|inbox|email|Reply All|stand-up|all-hands|thread|chat)\b/i, 15],
];
for (const [name, re, min] of range) { const n = every.filter((l) => re.test(l)).length; ok(n >= min, `emotional range: ${name} appears ${n} times (want ${min}+)`); console.log(`  ${name}: ${n}`); }

// 7. Every built announcement: setup then announcement, emphatic, office-flavored, concise, in the System's voice
let built = 0;
const shapes = new Map<string, number>();
const ABOUTS = [["Priya Shah"], [], ["Priya Shah", "Marcus Lee"]];
for (const k of LOOT_KINDS.map((x) => x.id as LootKind))
  for (const about of ABOUTS) {
    if (k === "alliance" && about.length !== 2) continue;
    for (let i = 0; i < 120; i++) for (const day of ["2026-10-27", "2026-11-03", "2027-02-14"]) {
      const box: LootBox = { id: `v-${k}-${about.length}-${i}`, created: "", about, kind: k, title: "Ask where they want more scope", text: "", themes: [], principle: "", rarity: rarityOf(k, about) };
      const a = announceBox(box, day);
      built++;
      const shape = shapeOf(box, day);
      shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
      ok(shape !== "letdown" || box.rarity === "bronze", `letdown used on ${box.rarity}: ${a}`);
      ok(a.includes(whoOf(about)), `doesn't say who it's for: ${a}`);
      // Score the System's words, not the box title Gestalt wrote.
      const body = a.replace(`“${box.title}”`, "");
      const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
      ok(emphatic(body) && CAPS.test(body), `not theatrical: ${a}`);
      ok(OFFICE.test(body), `no office/AI/remote flavor: ${a}`);
      ok(sentences.length <= 16 && body.length <= 520, `runs on past a single announcement (${sentences.length} sentences, ${body.length} chars): ${a}`);
      ok(/[!?.…]$/.test(sentences[0]!) && (sentences[0]!.length <= 90 || /^Loot discovered/.test(sentences[0]!)), `doesn't open with a dramatic setup: ${a}`);
      ok(!AWKWARD.test(body), `says ask or question: ${a}`);
      ok(a.includes(GRADE(box.rarity)) && !a.includes("{RARITY}"), `rarity not announced as ${GRADE(box.rarity)}: ${a}`);
      for (const l of [claimLine(box, day), tossLine(box, day)]) ok(emphatic(l) && (OFFICE.test(l) || dungeonFlavour(l)), `action line lacks voice: ${l}`);
    }
  }
const SHAPE_NAMES = ["classic", "discovered", "reveal-first", "sincere", "applause", "countdown", "breaking", "letdown"];
for (const sh of SHAPE_NAMES) ok((shapes.get(sh) ?? 0) >= 20, `format ${sh} barely shows up (${shapes.get(sh) ?? 0})`);
console.log("  formats: " + SHAPE_NAMES.map((sh) => `${sh}=${shapes.get(sh) ?? 0}`).join(" "));
console.log(`announcements scored: ${built}; checks: ${checks}; failures: ${fails}`);
if (fails) process.exitCode = 1;
