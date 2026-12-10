// Runs under every company file.
// Gestalt's rulebook in the Manager's Skin: each line the rulebook writes itself, as a literal in Dungeon's
// words (today's rulebook, unchanged) and in Plain's; and, in every registered Skin, no other Skin's word anywhere
// in the rulebook, ids in its file-format examples aside: its own words, and what it quotes from the company file,
// the glossary, features, release notes, data files and the other areas. The other Skins' words come from the
// Skin registry (tests/gen/lib/skin.ts), never from the rulebook.
import { activeSkin, runOnSkin, type Skin } from "@/lib/skin";
import { PLAIN, SKINS } from "@/lib/skins";
import { rulebookMarkdown } from "@/lib/rulebook";
import { literal } from "./lib/company";
import { leakFinder, skinById } from "./lib/skin";
import { done, ok } from "./lib/shapes";

/** The rulebook as a Manager on this Skin gets it. */
function bookIn(skin: Skin): string[] {
  const was = activeSkin();
  runOnSkin(skin);
  try {
    return rulebookMarkdown().split("\n");
  } finally {
    runOnSkin(was);
  }
}
const BOOK = { Dungeon: bookIn(skinById("dungeon")), Plain: bookIn(PLAIN) };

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
  intro(BOOK.Dungeon) === "Mordecai fuses CliftonStrengths with the company's leadership principles and keeps a Dungeon Crawler Carl / D&D voice. Use these words and meanings when you talk with the manager.",
  `the rulebook names Dungeon's voice: "${intro(BOOK.Dungeon)}"`,
);
ok(
  intro(BOOK.Plain) === "Leader's Playbook fuses CliftonStrengths with the company's leadership principles in plain, everyday words. Use these words and meanings when you talk with the manager.",
  `the rulebook names Plain's voice: "${intro(BOOK.Plain)}"`,
);
says(
  {
    dungeon: "- Say Party (the manager's group), Guild (a group inside it) and Crawler (a person). Never say team, teammate or team member, except for Microsoft Teams, OneDrive folder names and quoting someone's own Gallup report.",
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
    dungeon: "A crawler's strongest principle is the one their practices add up to most, from themes in their top 10.",
    plain: "A person's strongest principle is the one their practices add up to most, from themes in their top 10.",
  },
  "Strongest principle",
);
says({ dungeon: "## Paths (what a crawler wants next)", plain: "## Career directions (what a person wants next)" }, "the Paths heading");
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
    dungeon: "- A crawler's synergies are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.",
    plain: "- A person's theme pairings are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.",
  },
  "a Crawler's Synergies",
);
says(
  {
    dungeon: literal({
      microsoft: "- An alliance synergy is the same idea between two crawlers: one top theme from each, different themes. (Combo means only the circle of impact.) The Party page shows the party's strongest alliance synergies and any synergy several crawlers share.",
      "test-company": "- An alliance synergy is the same idea between two crawlers: one top theme from each, different themes. The Party page shows the party's strongest alliance synergies and any synergy several crawlers share.",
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

says({ dungeon: "## Loot boxes (sending suggestions to Mordecai)", plain: "## Sending suggestions to Leader's Playbook" }, "the Loot box heading");
says(
  {
    dungeon: "- Loot boxes (Gestalt's suggestions) are how you write insights and suggestions back into the app. Add them to gestalt-loot.json in the same folder. Mordecai shows each box where it belongs and the manager claims or tosses it.",
    plain: "- Gestalt's suggestions are how you write insights and suggestions back into the app. Add them to gestalt-loot.json in the same folder. Leader's Playbook shows each suggestion where it belongs and the manager claims or tosses it.",
  },
  "what a Loot box is for",
);
says(
  {
    dungeon: "- Only add a box when the manager asks for suggestions or agrees to save one. Tell them it's waiting in Mordecai.",
    plain: "- Only add a suggestion when the manager asks for suggestions or agrees to save one. Tell them it's waiting in Leader's Playbook.",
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
    dungeon: "  - about: crawler names exactly as in roster.json. One name for a single crawler, two for an alliance or an alliance synergy, or [] for the whole party. Boxes about anyone not in the roster are left out.",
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
    dungeon: "- An alliance box needs exactly two names. A quest box should name one crawler and a top theme they'd lead with.",
    plain: "- A partnership idea needs exactly two names. A growth goal idea should name one person and a top theme they'd lead with.",
  },
  "Alliance and Quest boxes",
);
says({ dungeon: "- Rarity is set by Mordecai, never by you:", plain: "- Reach is set by Leader's Playbook, never by you:" }, "Rarity");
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
    dungeon: "- Boxes follow every rule in this rulebook: Party, Guild and Crawler wording, how people tend to work rather than performance, and no private notes.",
    plain: "- Suggestions follow every rule in this rulebook: Org, Group and Person wording, how people tend to work rather than performance, and no private notes.",
  },
  "Loot boxes follow the rulebook",
);
says(
  {
    dungeon: "- Write title and text as plain, useful advice. Mordecai adds the System's theatrical announcement on top, so don't write announcer lines, jokes or rarity hype into a box.",
    plain: "- Write title and text as plain, useful advice, with no jokes or hype.",
  },
  "the System announces Loot only in a Skin with flourishes",
);

/* ---------- Boss Rooms ---------- */

says({ dungeon: "## Boss Rooms", plain: "## Work scenarios" }, "the Boss Rooms heading");
says(
  {
    dungeon: "- A Boss Room is a common work situation. The party reads it in silence, each crawler votes privately for the three strengths it calls on (#1 = 3 points, #2 = 2, #3 = 1), they talk it through with the manager speaking last, and vote again. Room numbers come from vote 2.",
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
    dungeon: "- Party read files (format mordecai.partyread/1) hold totals for one played Session: no names, crawler IDs, single answers or why text. Read one only when the manager gives it to you as a file. To draft the next vignette from it, press the domain the party read least (a blind spot first), never the same domain more than 2 vignettes in a row (history.lastPressedDomains), and stop when history.anchorDue is true: the quarterly anchor room comes first. Leave the draft as a loot box; the manager approves every vignette.",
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
      microsoft: "- The growth plan names Mentors (crawlers with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a Boss Rooms role, different from the Guide path. Mentoring someone counts as Assist impact.",
      "test-company": "- The growth plan names Mentors (crawlers with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a Boss Rooms role, different from the Guide path.",
    }),
    plain: literal({
      microsoft: "- The growth plan names Mentors (people with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a work scenario role, different from the People manager career direction. Mentoring someone counts as contributing to others' success.",
      "test-company": "- The growth plan names Mentors (people with the theme in their Top 5) and Learners (ranks 6–17) for each critical gap. Mentor is a work scenario role, different from the People manager career direction.",
    }),
  },
  "the growth plan",
);
says(
  {
    dungeon: "- Each crawler's Boss Rooms record (their picks against the party's, changes after discussion, approaches, want to lead) is private to the manager and built from boss-sessions.json. Never ask for it or guess it. Matchup notes when a Lead or Stretch fits a crawler's path, and a poor outcome prompts the manager to check readiness.",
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
  { dungeon: "- Boss Rooms boxes never name a crawler. Mordecai leaves out any that do.", plain: "- Work scenario suggestions never name a person. Leader's Playbook leaves out any that do." },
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
says(
  {
    dungeon: '- Each person: {"name", "themes": [{"rank", "theme", "domain"}], "dominantDomain", "dominantDomains", "sharedWithConsent"}, and "identity" once Mordecai has linked them to Entra ID.',
    plain: '- Each person: {"name", "themes": [{"rank", "theme", "domain"}], "dominantDomain", "dominantDomains", "sharedWithConsent"}, and "identity" once Leader\'s Playbook has linked them to Entra ID.',
  },
  "the roster's person entry names the identity field",
);
says(
  {
    dungeon: '- identity: who the person is in Entra ID, {"source": "entra-id", "id", "mail"}. Mordecai writes it when the manager picks them in Entra ID. Keep it exactly as written; never write, change or remove one. Someone you add by name is matched to Entra ID by Mordecai later.',
    plain: '- identity: who the person is in Entra ID, {"source": "entra-id", "id", "mail"}. Leader\'s Playbook writes it when the manager picks them in Entra ID. Keep it exactly as written; never write, change or remove one. Someone you add by name is matched to Entra ID by Leader\'s Playbook later.',
  },
  "identity: keep it as written, never write one",
);
says(
  {
    dungeon: "- Names match case-insensitively. Updating someone keeps every field of their entry you weren't asked to change, identity included; never create a second entry for the same name.",
    plain: "- Names match case-insensitively. Updating someone keeps every field of their entry you weren't asked to change, identity included; never create a second entry for the same name.",
  },
  "updating someone keeps their other fields",
);
ok(!BOOK.Dungeon.some((l) => l.includes("Updating someone replaces their entry")) && !BOOK.Plain.some((l) => l.includes("Updating someone replaces their entry")), "the rulebook no longer says an update replaces the whole entry");
ok(
  BOOK.Dungeon.some((l) => l.startsWith("- roster.json (Gestalt: read and write): The party: each crawler's ranked themes, dominant domains, consent and who they are in Entra ID, plus alliances.")),
  "the roster's data-file entry says it holds who each Crawler is in Entra ID",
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
says({ dungeon: "- Then tell the manager to refresh Mordecai to see the new crawler.", plain: "- Then tell the manager to refresh Leader's Playbook to see the new person." }, "after adding someone");
says(
  {
    dungeon: "- Duel notes, readiness, paths, recognition counts and the adventure log are private to the manager. They live in manager-notes.json, never in roster.json.",
    plain: "- 1:1 notes, readiness, career directions, recognition counts and the activity log are private to the manager. They live in manager-notes.json, never in roster.json.",
  },
  "what is private",
);
says(
  {
    dungeon: "- The manager can discuss anyone in their party with you. Only include a crawler in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.",
    plain: "- The manager can discuss anyone in their org with you. Only include a person in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.",
  },
  "sharing needs consent",
);

/* ---------- In every Skin, no other Skin's word in the rulebook's own words ---------- */

// Every other registered Skin's own words (its game words, labels, fiction and product name), read from the
// registry by tests/wording/game-words.mjs as the wording check and the e2e smoke read them: the book's names
// are the Dungeon Skin's, so Plain's rulebook shows none of them.

// Saved ids in the rulebook's file formats, the same in every Skin: Loot kinds, and the Boss Rooms kinds.
const LOOT_IDS = ["insight", "synergy", "tactic", "quest", "alliance", "duel", "recognition"];
/** A line without its file-format examples and ids: JSON, quoted field names and values, file names, format ids, page paths and Loot kind ids. */
const withoutIds = (line: string) =>
  line
    .replace(/\{.*\}/g, "")
    .replace(/\(\/[\w/?=&-]*\)/g, "")
    .replace(/"[^"]*"/g, "")
    .replace(/[\w.-]+\.(json|md)\b/g, "")
    .replace(/mordecai[.-][\w/.-]+/g, "")
    .replace(/^ {2}- kind: one of .*$/, "")
    .replace(new RegExp(`^ {2}- (${LOOT_IDS.join("|")}) \\(`), "  - (");
/** A line of the rulebook in its own words, and the words it quotes from the company file and the other areas: its file-format ids left out. */
const ownWords = withoutIds;

for (const skin of SKINS) {
  const leaked = leakFinder(skin);
  const found = bookIn(skin).map((l) => [l, leaked(ownWords(l))] as const).filter(([, w]) => w);
  for (const [line, w] of found) ok(false, `another Skin's word (${w}) in the ${skin.name} rulebook: "${line.slice(0, 140)}"`);
}
// The check sees other Skins' words where there are some: the Dungeon rulebook's own words, read as Plain's, have many.
ok(BOOK.Dungeon.filter((l) => leakFinder(PLAIN)(ownWords(l))).length > 40, "the check finds the Dungeon's words in the Dungeon rulebook's own words");

done("rulebook");
