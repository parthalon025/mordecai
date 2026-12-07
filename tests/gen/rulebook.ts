// Runs under every company file.
// Gestalt's rulebook in the Manager's Skin: each line the rulebook writes itself, as a literal in Dungeon's
// words (today's rulebook, unchanged) and in Plain's; and, under Plain, no dungeon word anywhere in the
// rulebook's own words, ids in its file formats aside. The dungeon words come from the Skin word lists
// (an independent source for what Plain must never say), never from the rulebook.
import { DUNGEON, PLAIN, runOnSkin, type Skin } from "@/lib/skin";
import { DUNGEON_LABELS, DUNGEON_WORDS } from "@/lib/skins/dungeon";
import { DUNGEON_FLOURISHES } from "@/lib/skins/dungeon-flourishes";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";
import { PLAIN_LABELS } from "@/lib/skins/plain";
import { rulebookMarkdown } from "@/lib/rulebook";
import { glossary, loop, ruleStack } from "@/lib/handbook-content";
import { DATA_FILES, FEATURES } from "@/lib/features";
import { RELEASES } from "@/lib/versions";
import { PATHS } from "@/lib/paths";
import { LOOT_KINDS, RARITIES } from "@/lib/loot";
import { BOSS_LOOT_KINDS } from "@/lib/boss-loot";
import { TEAMING } from "@/lib/coaching";
import { FILE, literal } from "./lib/company";
import { done, ok } from "./lib/shapes";

/** The rulebook as a Manager on this Skin gets it. */
function bookIn(skin: Skin): string[] {
  runOnSkin(skin);
  try {
    return rulebookMarkdown().split("\n");
  } finally {
    runOnSkin(DUNGEON);
  }
}
const BOOK = { Dungeon: bookIn(DUNGEON), Plain: bookIn(PLAIN) };

/** One line as the rulebook writes it in each Skin; null where that Skin's rulebook leaves it out. */
function says(want: { dungeon: string | null; plain: string | null }, what: string) {
  for (const [skin, line, other] of [["Dungeon", want.dungeon, want.plain], ["Plain", want.plain, want.dungeon]] as const) {
    const book = BOOK[skin];
    if (line !== null) ok(book.includes(line), `${what}, in ${skin}: no line "${line}"`);
    else if (other !== null) ok(!book.includes(other), `${what}: ${skin} leaves out "${other}"`);
  }
}

/* ---------- The rulebook's voice and wording ---------- */

/** The rulebook's opening sentences, after its version. */
const intro = (book: string[]) => book.find((l) => l.startsWith("App version "))?.replace(/^App version \S+ \(rulebook \S+\)\. /, "");
ok(
  intro(BOOK.Dungeon) === "Lanternkeep fuses CliftonStrengths with the company's leadership principles and keeps a tongue-in-cheek dungeon-crawl voice. Use these words and meanings when you talk with the manager.",
  `the rulebook names Dungeon's voice: "${intro(BOOK.Dungeon)}"`,
);
ok(
  intro(BOOK.Plain) === "Lanternkeep fuses CliftonStrengths with the company's leadership principles in plain, everyday words. Use these words and meanings when you talk with the manager.",
  `the rulebook names Plain's voice: "${intro(BOOK.Plain)}"`,
);
says(
  {
    dungeon: "- Say Party (the manager's group), Guild (a group inside it) and Adventurer (a person). Never say team, teammate or team member, except for Microsoft Teams, OneDrive folder names and quoting someone's own Gallup report.",
    plain: "- Say Org (the manager's group), Group (a group inside it) and Person. Never say team, teammate or team member, except for Microsoft Teams, OneDrive folder names and quoting someone's own Gallup report.",
  },
  "the words for people and groups",
);
says(
  {
    dungeon: "- A 1:1 is a Duel (1:1). A meeting is a Battle (meeting). Put the game word first and the original in parentheses.",
    plain: null,
  },
  "game words come first, only in a Skin that has them",
);
says(
  {
    dungeon: "- Describe how people tend to work, never their performance or potential. Paths and readiness are development conversations, not ratings.",
    plain: "- Describe how people tend to work, never their performance or potential. Career directions and readiness are development conversations, not ratings.",
  },
  "development conversations",
);

/* ---------- Classes are a flourish ---------- */

says({ dungeon: "## Classes (the domain someone leads with)", plain: "## The domain someone leads with" }, "the lead domain, with Dungeon's classes only in Dungeon");
says({ dungeon: "- Wizard: Strategic Thinking", plain: null }, "a class");

/* ---------- The leadership model and growth ---------- */

says(
  literal({
    microsoft: {
      dungeon: "- The setting (Culture): Growth mindset, Customer obsessed, Diverse and inclusive, One Microsoft. Shows up in: Model, and the decision check's lenses.",
      plain: "- Culture: Growth mindset, Customer obsessed, Diverse and inclusive, One Microsoft. Shows up in: Model, and the decision check's lenses.",
    },
    "test-company": {
      dungeon: "- Table rules (Values): Candor, Care, Craft. Shows up in: Feedback and friction.",
      plain: "- Values: Candor, Care, Craft. Shows up in: Feedback and friction.",
    },
  }),
  "the rule stack names culture and values once where the Skin's word is the plain one",
);
says(
  {
    dungeon: "An adventurer's strongest principle is the one their practices add up to most, from themes in their top 10.",
    plain: "A person's strongest principle is the one their practices add up to most, from themes in their top 10.",
  },
  "Strongest principle",
);
says({ dungeon: "## Paths (what an adventurer wants next)", plain: "## Career directions (what a person wants next)" }, "the Paths heading");
says(
  {
    dungeon: "- A 90-day campaign has three floors: days 1–30 establish a baseline, 31–60 lead beyond their own output, 61–90 test more scope. It can become their quest.",
    plain: "- A 90-day plan has three floors: days 1–30 establish a baseline, 31–60 lead beyond their own output, 61–90 test more scope. It can become their growth goal.",
  },
  "the Campaign",
);
says({ dungeon: "## Co-op (how the party works together)", plain: "## How the org works together" }, "the Co-op heading");
says({ dungeon: "- Party stages: Forming, Storming, Norming, Performing.", plain: "- Org stages: Forming, Storming, Norming, Performing." }, "the Party's stages");
says({ dungeon: "## The campaign loop", plain: "## The leadership loop" }, "the loop's heading");

/* ---------- Synergies ---------- */

says({ dungeon: "## Synergy effects", plain: "## Theme pairing effects" }, "the Synergy heading");
says(
  {
    dungeon: "- Every pair of strengths has three effects. Buff (at their best): what the pair does well. Debuff (watch for): what happens when both run hot. Combo move (how to use it): one move for each theme, in a natural order.",
    plain: "- Every pair of strengths has three effects. At its best: what the pair does well. Watch-out: what happens when both run hot. How to bring it out: one move for each theme, in a natural order.",
  },
  "a Synergy's three effects",
);
says(
  {
    dungeon: "- An adventurer's synergies are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.",
    plain: "- A person's theme pairings are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.",
  },
  "an Adventurer's Synergies",
);
says(
  {
    dungeon: literal({
      microsoft: "- An alliance synergy is the same idea between two adventurers: one top theme from each, different themes. (Combo means only the circle of impact.) The Party page shows the party's strongest alliance synergies and any synergy several adventurers share.",
      "test-company": "- An alliance synergy is the same idea between two adventurers: one top theme from each, different themes. The Party page shows the party's strongest alliance synergies and any synergy several adventurers share.",
    }),
    plain: "- A partner pairing is the same idea between two people: one top theme from each, different themes. The Org page shows the org's strongest partner pairings and any theme pairing several people share.",
  },
  "Alliance synergies",
);
says(
  {
    dungeon: "- When you describe a synergy or combo, use the buff, debuff and combo move words, and stay with themes on file.",
    plain: "- When you describe a theme pairing, say what it does at its best, the watch-out and how to bring it out, and stay with themes on file.",
  },
  "how Gestalt describes a Synergy",
);

/* ---------- Loot boxes ---------- */

says({ dungeon: "## Loot boxes (sending suggestions to Lanternkeep)", plain: "## Sending suggestions to Lanternkeep" }, "the Loot box heading");
says(
  {
    dungeon: "- Loot boxes (Gestalt's suggestions) are how you write insights and suggestions back into the app. Add them to gestalt-loot.json in the same folder. Lanternkeep shows each box where it belongs and the manager claims or tosses it.",
    plain: "- Gestalt's suggestions are how you write insights and suggestions back into the app. Add them to gestalt-loot.json in the same folder. Lanternkeep shows each suggestion where it belongs and the manager claims or tosses it.",
  },
  "what a Loot box is for",
);
says(
  {
    dungeon: "- Only add a box when the manager asks for suggestions or agrees to save one. Tell them it's waiting in Lanternkeep.",
    plain: "- Only add a suggestion when the manager asks for suggestions or agrees to save one. Tell them it's waiting in Lanternkeep.",
  },
  "when to add a Loot box",
);
says(
  {
    dungeon: '- File format: {"schemaVersion": 1, "boxes": [ ...boxes... ]}. Re-read the file right before writing, keep every existing box, and add new ones at the end. If the file doesn\'t exist, create it.',
    plain: '- File format: {"schemaVersion": 1, "boxes": [ ...boxes... ]}. Re-read the file right before writing, keep every existing suggestion, and add new ones at the end. If the file doesn\'t exist, create it.',
  },
  "the Loot file's format keeps its ids",
);
says(
  {
    dungeon: '- Each box: {"id", "created", "about", "kind", "title", "text", "themes", "principle"}.',
    plain: '- Each suggestion: {"id", "created", "about", "kind", "title", "text", "themes", "principle"}.',
  },
  "a Loot box's fields",
);
says(
  {
    dungeon: "  - about: adventurer names exactly as in roster.json. One name for a single adventurer, two for an alliance or an alliance synergy, or [] for the whole party. Boxes about anyone not in the roster are left out.",
    plain: "  - about: people's names exactly as in roster.json. One name for a single person, two for a partnership or a partner pairing, or [] for the whole org. Suggestions about anyone not in the roster are left out.",
  },
  "who a Loot box is about",
);
says(
  { dungeon: "  - kind: one of insight, synergy, tactic, quest, alliance, duel, recognition.", plain: "  - kind: one of insight, synergy, tactic, quest, alliance, duel, recognition." },
  "Loot kinds are ids, the same in every Skin",
);
says(
  {
    dungeon: "  - duel (Duel (1:1) question): A question to ask in your next duel (1:1). Shows in Duel on their sheet. Add to next duel: Lists it for your next duel until you log one.",
    plain: null,
  },
  "where a Duel question shows",
);
ok(BOOK.Plain.some((l) => l.startsWith("  - duel (1:1 question): ") && l.includes(" Shows in 1:1 on their sheet. ")), "where a 1:1 question shows, in Plain");
says(
  {
    dungeon: "- An alliance box needs exactly two names. A quest box should name one adventurer and a top theme they'd lead with.",
    plain: "- A partnership idea needs exactly two names. A growth goal idea should name one person and a top theme they'd lead with.",
  },
  "Alliance and Quest boxes",
);
says({ dungeon: "- Rarity is set by Lanternkeep, never by you:", plain: "- Reach is set by Lanternkeep, never by you:" }, "Rarity");
says(
  {
    dungeon: '- loot-claims.json holds the manager\'s decisions: each box id with "claimed" or "tossed" and a date. Read it, never write it. Don\'t suggest something the manager tossed again unless they ask.',
    plain: '- loot-claims.json holds the manager\'s decisions: each suggestion id with "claimed" or "tossed" and a date. Read it, never write it. Don\'t suggest something the manager tossed again unless they ask.',
  },
  "the claims file",
);
says(
  {
    dungeon: "- Keep the file under 300 boxes: when it's full, remove the oldest boxes that are already claimed or tossed.",
    plain: "- Keep the file under 300 suggestions: when it's full, remove the oldest suggestions that are already claimed or tossed.",
  },
  "the Loot file's size",
);
says(
  {
    dungeon: "- Boxes follow every rule in this rulebook: Party, Guild and Adventurer wording, how people tend to work rather than performance, and no private notes.",
    plain: "- Suggestions follow every rule in this rulebook: Org, Group and Person wording, how people tend to work rather than performance, and no private notes.",
  },
  "Loot boxes follow the rulebook",
);
says(
  {
    dungeon: "- Write title and text as plain, useful advice. Lanternkeep adds the Herald's theatrical announcement on top, so don't write announcer lines, jokes or rarity hype into a box.",
    plain: "- Write title and text as plain, useful advice, with no jokes or hype.",
  },
  "the System announces Loot only in a Skin with flourishes",
);

/* ---------- Boss Rooms ---------- */

says({ dungeon: "## Boss Rooms", plain: "## Work scenarios" }, "the Boss Rooms heading");
says(
  {
    dungeon: "- A Boss Room is a common work situation. The party reads it in silence, each adventurer votes privately for the three strengths it calls on (#1 = 3 points, #2 = 2, #3 = 1), they talk it through with the manager speaking last, and vote again. Room numbers come from vote 2.",
    plain: "- A work scenario is a common work situation. The org reads it in silence, each person votes privately for the three strengths it calls on (#1 = 3 points, #2 = 2, #3 = 1), they talk it through with the manager speaking last, and vote again. Scenario numbers come from the second vote.",
  },
  "what a Boss Room is",
);
says(
  {
    dungeon: "- The Bestiary is what the work calls on across sessions (older than two quarters counts half). The gap map compares demand with natural supply (Top 5): Covered, Critical gap, Untapped, Low priority. Developed cover (completed quests) never changes a zone.",
    plain: "- Strengths demand is what the work calls on across sessions (older than two quarters counts half). The gap map compares demand with natural supply (Top 5): Covered, Critical gap, Untapped, Low priority. Developed cover (completed growth goals) never changes a zone.",
  },
  "the Bestiary and the gap map",
);
says(
  {
    dungeon: '- Matchup is private evidence for Lead, Support and Stretch, never a score and never "can\'t". It needs 6 votes and agreement that isn\'t Scattered. Boss Rooms data is not for performance reviews, hiring, promotion or pay.',
    plain: '- Role evidence is private evidence for Lead, Support and Stretch assignment, never a score and never "can\'t". It needs 6 votes and agreement that isn\'t Scattered. Work scenario data is not for performance reviews, hiring, promotion or pay.',
  },
  "Matchup",
);
says(
  {
    dungeon: "- Party read files (format mordecai.partyread/1) hold totals for one played Session: no names, adventurer IDs, single answers or why text. Read one only when the manager gives it to you as a file. To draft the next vignette from it, press the domain the party read least (a blind spot first), never the same domain more than 2 vignettes in a row (history.lastPressedDomains), and stop when history.anchorDue is true: the quarterly anchor room comes first. Leave the draft as a loot box; the manager approves every vignette.",
    plain: "- Session totals files (format mordecai.partyread/1) hold totals for one played Session: no names, person IDs, single answers or why text. Read one only when the manager gives it to you as a file. To draft the next scenario from it, press the domain the org read least (a blind spot first), never the same domain more than 2 scenarios in a row (history.lastPressedDomains), and stop when history.anchorDue is true: the quarterly anchor scenario comes first. Leave the draft as a suggestion; the manager approves every scenario.",
  },
  "the Party read, with its format id in every Skin",
);
says(
  {
    dungeon: '- You can\'t run a session. You help through loot boxes with a "room" (the room key, or "" for a new draft) and a "payload". Four Boss Rooms kinds:',
    plain: '- You can\'t run a session. You help through suggestions with a "room" (the scenario key, or "" for a new draft) and a "payload". Four work scenario kinds:',
  },
  "Boss Rooms Loot keeps its field names",
);
ok(
  BOOK.Plain.some((l) => l.startsWith('- inject-list payload: {"reactions": up to three {"approaches": ["A", ...], "likely": {"inject", "source", "presses"}, "dangerous": {...}}, "counterOptions": four {"text", "domain"}, "merge"}. ') && l.endsWith('"likely" is the Standard version (first run) and "dangerous" the Harder version (reruns); say Standard and Harder to the manager.')),
  "Normal and Heroic in Plain's words, the payload's field names as they are",
);
says(
  {
    dungeon: literal({
      microsoft: "- The growth plan names Mentors (adventurers with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a Boss Rooms role, different from the Guide path. Mentoring someone counts as Assist impact.",
      "test-company": "- The growth plan names Mentors (adventurers with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a Boss Rooms role, different from the Guide path.",
    }),
    plain: literal({
      microsoft: "- The growth plan names Mentors (people with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a work scenario role, different from the People manager career direction. Mentoring someone counts as Assist impact.",
      "test-company": "- The growth plan names Mentors (people with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a work scenario role, different from the People manager career direction.",
    }),
  },
  "the growth plan",
);
says(
  {
    dungeon: "- Each adventurer's Boss Rooms record (their picks against the party's, changes after discussion, approaches, want to lead) is private to the manager and built from boss-sessions.json. Never ask for it or guess it. Matchup notes when a Lead or Stretch fits an adventurer's path, and a poor outcome prompts the manager to check readiness.",
    plain: "- Each person's scenario record (their picks against the org's, changes after discussion, approaches, want to lead) is private to the manager and built from boss-sessions.json. Never ask for it or guess it. Role evidence notes when a Lead or Stretch assignment fits a person's career direction, and a poor outcome prompts the manager to check readiness.",
  },
  "the Boss Rooms record",
);
says(
  {
    dungeon: "- Raid trees use format mordecai.raid/1 (decision points, branches, Normal and Heroic, one sequel). Problems arrive as mordecai.importerrors/1 and totals as mordecai.partyread/1.",
    plain: "- Wargame trees use format mordecai.raid/1 (decision points, branches, Standard and Harder, one sequel). Problems arrive as mordecai.importerrors/1 and totals as mordecai.partyread/1.",
  },
  "Raid trees, with their format ids in every Skin",
);
says(
  { dungeon: "- Boss Rooms boxes never name an adventurer. Lanternkeep leaves out any that do.", plain: "- Work scenario suggestions never name a person. Lanternkeep leaves out any that do." },
  "Boss Rooms Loot names no one",
);

/* ---------- The roster, report images and privacy ---------- */

says(
  {
    dungeon: '- sharedWithConsent: the date (YYYY-MM-DD) they agreed to share their results with the party, or "" if they haven\'t.',
    plain: '- sharedWithConsent: the date (YYYY-MM-DD) they agreed to share their results with the org, or "" if they haven\'t.',
  },
  "consent in the roster, its field name as it is",
);
ok(
  BOOK.Plain.some((l) => l.startsWith('- Each partnership in pairingHistory: {"names": [two names], "date": "YYYY-MM-DD", ') && l.endsWith("Add new partnerships; don't delete old ones.")),
  "Alliances in the roster, in Plain",
);
says(
  { dungeon: "- Never put notes, paths, readiness, recognition or opinions in the roster.", plain: "- Never put notes, career directions, readiness, recognition or opinions in the roster." },
  "what the roster never holds",
);
says(
  {
    dungeon: "- Only add someone who agreed to share their results with the party; ask if you aren't sure, and set sharedWithConsent only to a date the manager gives.",
    plain: "- Only add someone who agreed to share their results with the org; ask if you aren't sure, and set sharedWithConsent only to a date the manager gives.",
  },
  "consent before adding someone from an image",
);
says({ dungeon: "- Then tell the manager to refresh Lanternkeep to see the new adventurer.", plain: "- Then tell the manager to refresh Lanternkeep to see the new person." }, "after adding someone");
says(
  {
    dungeon: "- Duel notes, readiness, paths, recognition counts and the adventure log are private to the manager. They live in manager-notes.json, never in roster.json.",
    plain: "- 1:1 notes, readiness, career directions, recognition counts and the activity log are private to the manager. They live in manager-notes.json, never in roster.json.",
  },
  "what is private",
);
says(
  {
    dungeon: "- The manager can discuss anyone in their party with you. Only include an adventurer in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.",
    plain: "- The manager can discuss anyone in their org with you. Only include a person in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.",
  },
  "sharing needs consent",
);

/* ---------- Under Plain, no dungeon word in the rulebook's own words ---------- */

// The dungeon words: every Dungeon word and label that isn't also Plain's, Dungeon's classes, and the
// fiction's own words that no glossary term names. Ordinary English counts only as a name, with its capital.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plainWords = [
  ...Object.values(PLAIN_WORDS).flatMap((x) => [x.one, x.many]),
  ...Object.values(PLAIN_LABELS.paths).flatMap((p) => [p.game, p.plain]),
  ...Object.values(PLAIN_LABELS.lootKinds),
];
const alsoPlain = (d: string) => plainWords.some((p) => new RegExp(`\\b${escape(d)}\\b`, "i").test(p));
const ORDINARY = ["Level", "Levels", "Class", "Classes", "Path", "Paths", "Guide", "Guides", "Flex", "Flexes", "Normal", "Merge", "Merges", "Treasure"];
const FICTION = ["dungeon", "dungeons", "loot", "boss", "bosses", "vignette", "vignettes", "D&D", "Crawler Carl", "game word"];
const dungeonWords = [
  ...Object.values(DUNGEON_WORDS).flatMap((x) => [x.one, x.many]),
  ...Object.values(DUNGEON_LABELS.paths).map((p) => p.game),
  ...Object.values(DUNGEON_LABELS.rapport).map((p) => p.game),
  ...Object.values(DUNGEON_LABELS.teaming).map((p) => p.game),
  ...Object.values(DUNGEON_LABELS.ruleStack).map((p) => p.game),
  ...Object.values(DUNGEON_LABELS.lootKinds),
  ...Object.values(DUNGEON_LABELS.rarities),
  ...Object.values(DUNGEON_FLOURISHES.classes).map((c) => c.cls),
].filter((d) => !alsoPlain(d));
const ANY = new RegExp(`\\b(${[...dungeonWords.filter((d) => !ORDINARY.includes(d)), ...FICTION].sort((x, y) => y.length - x.length).map(escape).join("|")})(?![\\w&])`, "i");
const NAMED = new RegExp(`\\b(${dungeonWords.filter((d) => ORDINARY.includes(d)).map(escape).join("|")})\\b`);
const dungeonWord = (s: string) => ANY.exec(s)?.[0] ?? NAMED.exec(s)?.[0] ?? "";

// Saved ids in the rulebook's file formats, the same in every Skin: Loot kinds, and the Boss Rooms kinds.
const LOOT_IDS = ["insight", "synergy", "tactic", "quest", "alliance", "duel", "recognition"];
/** A line without its file-format examples and ids: JSON, quoted field names and values, file names, format ids and Loot kind ids. */
const withoutIds = (line: string) =>
  line
    .replace(/\{.*\}/g, "")
    .replace(/"[^"]*"/g, "")
    .replace(/[\w.-]+\.(json|md)\b/g, "")
    .replace(/mordecai[.-][\w/.-]+/g, "")
    .replace(/^ {2}- kind: one of .*$/, "")
    .replace(new RegExp(`^ {2}- (${LOOT_IDS.join("|")}) \\(`), "  - (");
// Text the rulebook quotes from the company file is the company's own, and text it quotes from other
// areas (the glossary, features, release notes, data files, Paths, Loot kinds, Boss Rooms kinds, Co-op
// phases and the rule stack) is put in Skin words by those areas (#17, #18, #19) and checked in their suites.
function quoted(): string[] {
  runOnSkin(PLAIN);
  try {
    const strings = (o: unknown): string[] => (typeof o === "string" ? [o] : Array.isArray(o) ? o.flatMap(strings) : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);
    return [
      ...strings(FILE),
      ...glossary().flatMap((g) => [g.term, g.means, g.where]),
      ...loop().flatMap((s) => [s.title, s.text, s.link]),
      ...ruleStack().flatMap((r) => [...r.items, r.where]),
      ...FEATURES.flatMap((f) => [f.page, f.path, f.what, ...f.parts]),
      ...DATA_FILES.flatMap((f) => [f.holds, f.rule ?? ""]),
      ...RELEASES.flatMap((r) => [r.name, r.summary, ...r.items.flatMap((i) => [i.title, i.text])]),
      ...PATHS.map((p) => p.detail),
      ...LOOT_KINDS.flatMap((k) => [k.means, k.claim, k.claimDoes]),
      ...RARITIES.map((r) => r.rule),
      ...BOSS_LOOT_KINDS.flatMap((k) => [k.label, k.means]),
      ...TEAMING.map((t) => t.what),
    ]
      .filter((t) => t.length > 2)
      .sort((x, y) => y.length - x.length);
  } finally {
    runOnSkin(DUNGEON);
  }
}
const QUOTED = quoted();
/** A line of the rulebook in its own words: what it quotes and its file-format ids left out. */
const ownWords = (line: string) => QUOTED.reduce((l, q) => l.split(q).join(""), withoutIds(line));

const found = BOOK.Plain.map((l) => [l, dungeonWord(ownWords(l))] as const).filter(([, d]) => d);
for (const [line, d] of found) ok(false, `a dungeon word (${d}) in the Plain rulebook: "${line.slice(0, 140)}"`);
// The check sees dungeon words where there are some: the same lines in Dungeon have many.
ok(BOOK.Dungeon.filter((l) => dungeonWord(ownWords(l))).length > 40, "the check finds dungeon words in the Dungeon rulebook's own words");

done("rulebook");
