import { COMPANY_MODEL, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { follow } from "@/lib/follow";
import { expectationsFrame, lenses } from "@/lib/leadership";
import { campaignName } from "@/lib/paths";
import { INSIGHTS_MIN_PROFILES } from "@/lib/party-overview";
import { battleKitName } from "@/lib/boss-words";
import { activeSkin, fillAll, glossed, labelWord } from "@/lib/skin";
import { countWord } from "@/lib/text";
import { FOLD_AT } from "@/lib/this-week";

// What Mordecai can do and what it keeps where, in one list. The Tactics and
// Encounters pages build their tabs from TACTICS_TABS and ENCOUNTER_TABS, and Gestalt's rulebook prints all of it,
// so adding a feature here is what tells Gestalt about it. Text that names one of the company's optional
// parts is a getter, so it follows the Company model the app runs on and says nothing of a part it lacks. Text is
// written once with term placeholders ({crawler}, {duel:plain}) that the Skin in use fills in (fill, src/lib/skin.ts).

/** Text written with placeholders, in the Skin's words, following both the Skin and the Company model. */
const inWords = <T extends object>(text: T): T => follow(() => [activeSkin(), COMPANY_MODEL], () => fillAll(text));

/** The Performance conversation's name for a parenthesis or list ("Connect"), or "" when the company has none. */
const perfName = () => performanceConversation()?.name ?? "";
/** "Model · Coach · Care", or "" when the company has no Manager expectations. */
const frame = () => expectationsFrame();

const TACTICS_TAB_TEXT = [
  { id: "staffing", label: "Who should take this?", what: "Who fits a piece of work: natural fit, who to pair them with, a stretch, who'd likely find it draining, fit with their path, and a kickoff brief." },
  { id: "coaching", label: "Coaching", what: "A coaching conversation for one {crawler}: the stance their readiness calls for, {synergy:many}, your flex, and questions about their path." },
  { id: "feedback", label: "Feedback", what: "Feedback that lands for their strengths, how to say it straight, and your flex for them." },
  { id: "friction", label: "Friction", what: "Where two {crawler:many} pull apart, their common ground, talking points, and when to step in." },
  {
    id: "decision",
    label: "Decision check",
    get what() {
      return `Questions to ask before a decision (or a shorter set under pressure), checked against ${lenses().length ? "the company's culture lenses and " : ""}the strengths of the {crawler:many} involved.`;
    },
  },
  { id: "change", label: "Change", what: "How to roll out a change: who will likely welcome it, who needs the reasons, who needs time, and what each group hears." },
  { id: "care", label: "Care check", what: "Who may need care: strain cues from your private notes, time since your last {duel:plain} or recognition, overdue {quest} check-ins, and finding their goal hard." },
  { id: "newcomer", label: "New {crawler}", what: "Welcoming a new {crawler}: what they add, first {duel:plain} questions, an onboarding buddy and their first 90 days." },
  { id: "you", label: "Your leadership", what: "Your own strengths as a leader: your flex map for the {party}, your {synergy:many}, tensions, your own load, staying a player-coach, a weekly self-check and keep/rethink." },
] as const;

export const TACTICS_TABS = inWords(TACTICS_TAB_TEXT);

export type TacticsTabId = (typeof TACTICS_TABS)[number]["id"];

// Encounters (Party exercises): what the whole Party does together. A tab's name is the Skin's word, glossed only
// where it isn't the plain word ("Raids (wargames)", "Wargames"); the page and Gestalt's rulebook both read it here.
const ENCOUNTER_TAB_TEXT = [
  {
    id: "boss",
    get label() {
      return glossed("bossRoom", labelWord("bossRoom", true), "scenario voting");
    },
    what: "Run a common situation with the {party} or {guild:a}: everyone votes privately on the three strengths it calls on, talks it through and votes again. Builds the {Bestiary} (what the work calls on), a gap map, a growth plan and private {Matchup} evidence. {Raid:many} are trees of decision points and branches ({Normal} and {Heroic}), with a thinking map for each {crawler} and {partyRead:a} that drafts the {nextVignette}. Focus mode fades the rest of the page when a section opens.",
  },
  {
    id: "raids",
    get label() {
      return glossed("raid", labelWord("raid", true), "wargames");
    },
    what: "Every {raid} in your library, in the starter pack you chose, with its work category, tree state and how many times it has run. Set up the session in one click for the {guild} in view or the whole {party}, or add the example {raid} to run one on day one.",
  },
  {
    id: "meeting",
    get label() {
      return battleKitName();
    },
    what: "{Battle:plain} exercises by {coop} phase, each with a facilitator and suggested pairs.",
  },
] as const;

export const ENCOUNTER_TABS = inWords(ENCOUNTER_TAB_TEXT);

export type EncounterTabId = (typeof ENCOUNTER_TABS)[number]["id"];

/** An Encounters tab as written, picked by id (never by its place in the list). Its label is read when the text is filled. */
const encounterTab = (id: EncounterTabId) => ENCOUNTER_TAB_TEXT.find((t) => t.id === id)!;
/** An Encounters tab's line for the rulebook: "Raids (wargames): Every Raid in your library…". */
const encounterTabLine = (id: EncounterTabId) => `${encounterTab(id).label}: ${encounterTab(id).what}`;

export interface Feature {
  /** The page as it appears in the app's navigation or footer. */
  page: string;
  /** Path in the app, so Gestalt can point the manager to it. */
  path: string;
  what: string;
  parts: string[];
}

const FEATURE_TEXT: Feature[] = [
  {
    page: "{Party}",
    path: "/",
    what: "The whole {party} at a glance, or one {guild}.",
    get parts() {
      const perf = performanceConversation();
      return [
      `This week: what needs you now (upcoming {duel:many} from your Outlook calendar, {duel} notes due, {quest} check-ins${perf ? `, ${perf.name}` : ""}), never about you; ${countWord(FOLD_AT)} or more things for one {crawler} share one row.`,
      ...(perf ? [`${perf.season}: a countdown and readiness for each {crawler} in the ${countWord(perf.seasonWeeks)} weeks before your next ${perf.name}.`] : []),
      "{LootBox:many,plain}: every unopened box for the {crawler:many} on screen, by {rarity}, to claim or toss, plus the kept ones for the whole {party}. With {Extras} on, {theSystem} announces each box and comments on every claim and toss.",
      `Lead this week${frame() ? ` · ${frame()}` : ""}: a short plan for the week.`,
      "{Party} strengths, top-5 themes by domain, {party} members and their classes.",
      `{Party} insights, from ${countWord(INSIGHTS_MIN_PROFILES)} {profile:many} on: overused strengths, blind spots, psychological safety, under pressure, {party} stage and {coop}.`,
      "{Party} {allianceSynergy:many}: the {crawler:many} whose strengths combine best, with {buff}, {debuff} and {comboMove}, and any {synergy} several {crawler:many} share.",
      "Most common strengths, level (how much of the {party} has a profile), {quest} log and stat sheet.",
      "Download or email a PDF of the {party} overview.",
      ];
    },
  },
  {
    page: "{Encounters}",
    path: "/encounters",
    get what() {
      return `{Party} exercises: ${encounterTab("boss").label}, ${encounterTab("raids").label} and the ${encounterTab("meeting").label}. {BossRoom:many} show what the work calls on, where the gaps are and who could lead, mentor or grow.`;
    },
    get parts() {
      return [
        encounterTabLine("raids"),
        encounterTabLine("meeting"),
        "Set up once: pick the {party}'s kind of work for a starter pack, then duplicate the {BossRoom:many} template form (or build it from the steps), link it, and send one test vote. A SharePoint {Loadout:many} list or the form's Excel workbook also work.",
        "Room library: starter packs for seven roles, your own rooms with an authoring check, archive and duplicate, pressure coverage, and Gestalt's {lootBox:many} for rooms.",
        "Sessions: silent read, {vote1}, round robin (why lines without names), discussion (you speak last), {vote2}, then the reveal: #3, #2, #1, domain split, shift, agreement, Contested and the {approachRound}. Presenting mode is on while it runs.",
        "References: a panel's votes or Gestalt's approved draft (Judgment), or other {party:many}' pooled {vote2} (Consensus).",
        "{Raid:many}: the scenario reacts to the approach the {party} chose; the {party} counters; adaptation and gap cover; merge; after-action review.",
        "{Bestiary}, gap map (Covered, Critical gap, Untapped, Low priority), growth plan with one-click {quest:many} and {alliance:many}, and Share and Private exports.",
        "{Matchup} (private, never while presenting): evidence for Lead, Support and Stretch, a watch-out and a checklist, plus an Outcome log.",
      ];
    },
  },
  {
    page: "{Guild:many}",
    path: "/guilds",
    what: "Groups inside the {party}.",
    parts: [
      "Who your {party} covers, from your org chart in Entra ID.",
      "Form your own {guild:many} for an account, pod or project, and add or remove {crawler:many}.",
      "Choose {guild:a} in the Viewing bar to focus the app on just that group.",
    ],
  },
  {
    page: "{Crawler:many}",
    path: "/people",
    what: "Every {crawler}, and {characterSheet:a} for each one.",
    get parts() {
      const perf = performanceConversation();
      const circles = circlesOfImpact().length;
      return [
      "Add {crawler:a} by picking them in Entra ID, then importing their Gallup report PDF or typing their themes; each {crawler} stays linked to who they are in Entra ID, where their name and email come from.",
      "Sheet: class, signature themes, all ranked themes, their report in their own words, {synergy:many} among their top five themes ({buff}, {debuff} and {comboMove} for each pair) and {allianceSynergy:many} with other {crawler:many}.",
      `Lead: ${frame() ? `${frame()} for them, ` : ""}leadership proficiencies, strongest principle, readiness, your flex (You and them) and tactics for them.`,
      `Grow: their path, a ${campaignName()} in three floors, their {quest} with check-ins on your calendar, and possible allies.`,
      `{Duel}: {duel:plain} prep that opens on your private notes, with the next {duel} from your calendar and questions from their {BossRoom:many}, private {duel} notes, follow-ups, recognition${circles ? " by circle of impact" : ""}, and their private {BossRoom:many} record.`,
      perf
        ? `${perf.name}: ${perf.name} prep${circles ? ` across the ${countWord(circles)} circles of impact` : ""}, ${perf.name} dates, and the private {adventureLog}.`
        : "{AdventureLog}: the private history of each {crawler}.",
      "{LootBox:many} from Gestalt show in Lead (insights, {synergy:many}, tactics), Grow ({quest} and {alliance} ideas) and {Duel} ({duel} questions and recognition ideas).",
      "Email them their {characterSheet} in plain words, with a PDF; their path only if you include it.",
      ];
    },
  },
  {
    page: "{Alliance:many}",
    path: "/partnerships",
    what: "Partnerships between {crawler:many} whose strengths complement each other.",
    parts: [
      "Suggested {alliance:many} with the principle they share and whether they cross {guild:many}.",
      "Introduce a pair by email.",
      "{Alliance} log: check in, end or reactivate {alliance:a}.",
    ],
  },
  {
    page: "Tactics",
    path: "/tactics",
    what: "Help for a specific leadership moment, reasoned from each {crawler}'s strengths.",
    get parts() {
      return TACTICS_TAB_TEXT.map((t) => `${t.label}: ${t.what}`);
    },
  },
  {
    page: "Handoff guide",
    path: "/handoff",
    what: "A guide to the {party} for someone else, such as a new manager or a partner.",
    parts: ["Includes only {crawler:many} who agreed to share their results.", "Never includes private notes, paths, readiness or recognition."],
  },
  {
    page: "Footer",
    path: "(bottom of every page)",
    what: "The app's version number, What's new, the {handbook}, the company file and the creator.",
    parts: [
      "What's new opens by itself after an update and lists every release since the version you last used.",
      "Pages with new features carry a New tag in the navigation for two weeks after an update.",
      "When a newer version is out, a line at the top of every page says so, links to its release notes and tells whoever set up {product} to update it; dismissed, it stays away until the next version, and it never shows in Presenting mode. {product} looks at most once a day, only where the organization lets it reach GitHub.",
    ],
  },
  {
    page: "Company file",
    path: "/company",
    what: "For the Company admin: the company file, which holds the company's leadership model and the Skins its Managers may use.",
    parts: [
      "Open it from its SharePoint location; edit Principles, Proficiencies, Themes, the optional parts and the allowed Skins.",
      "Draft with Copilot: copy a brief holding your company's own leadership documents, paste Copilot's draft back, and review it here before saving. {product} calls no AI itself.",
      "Every problem is listed in plain words as you edit, the same way every Manager's app checks the file when it loads. A file with problems is never saved.",
      "Save it back to SharePoint: Managers' apps use it from their next start.",
    ],
  },
  {
    page: "{Handbook}",
    path: "/handbook",
    what: "How CliftonStrengths and the company's leadership principles fit together.",
    parts: ["The {campaign} loop, how the rules stack, the glossary, the version history, and this rulebook."],
  },
  {
    page: "Ask Gestalt",
    path: "(button in the top bar)",
    what: "A chat with Gestalt inside the app, for questions, adding profiles and pairing {crawler:many}.",
    parts: ["Pages can open it with a question already filled in, such as asking for {alliance:many}.", "After each reply, {product} checks for new {lootBox:many} from Gestalt."],
  },
];

/** Every page and what it does, in the Skin's words. */
export const FEATURES: Feature[] = inWords(FEATURE_TEXT);

export type FileAccess = "read" | "read and write" | "never";

export interface DataFile {
  name: string;
  holds: string;
  /** What Gestalt may do with it. */
  gestalt: FileAccess;
  rule?: string;
}

/** The data files as written, with placeholders. */
const DATA_FILE_TEXT: DataFile[] = [
  {
    name: "mordecai-rulebook.md",
    holds: "This rulebook. {product} rewrites it whenever its rules or features change.",
    gestalt: "read",
    rule: "Read it at the start of every conversation. Never edit it.",
  },
  {
    name: "roster.json",
    holds: "The {party}: each {crawler}'s ranked themes, dominant domains, consent and who they are in Entra ID, plus {alliance:many}.",
    gestalt: "read and write",
    rule: "Write only to add or update a profile from a Gallup report, or to record {alliance:a}. Re-read it right before writing and keep everything you weren't asked to change.",
  },
  { name: "boss-rooms.json", holds: "The {BossRoom} library: the manager's own rooms, starter-room settings, references and {Raid} inject lists. No names.", gestalt: "read" },
  {
    name: "boss-sessions.json",
    holds: "{BossRoom} sessions: who voted what, why lines (kept until the manager deletes them) with their reason tags, {Matchup} decisions and the Outcome log.",
    gestalt: "never",
    rule: "Never open, read, summarize or mention what's in it. Individual answers stay between each {crawler} and their manager.",
  },
  { name: "boss-rooms-totals.json", holds: "Totals for each {BossRoom} session: points for all 34 strengths, domain split, agreement and shift. No names, answers or why lines.", gestalt: "read", rule: "Coach on totals only. Never try to work out who voted what." },
  { name: "guilds.json", holds: "The {guild:many} the manager formed and who is in each.", gestalt: "read" },
  { name: "development-plans.json", holds: "{Quest:many}: goal, lead theme, partner, key result, check-in date and status.", gestalt: "read" },
  { name: "report-insights.json", holds: "Text from each {crawler}'s own Gallup report.", gestalt: "read" },
  {
    name: "team-settings.json",
    get holds() {
      return perfName() ? `{Party} stage, ${perfName()} dates, and app settings.` : "{Party} stage and app settings.";
    },
    gestalt: "read",
    get rule() {
      return perfName() ? `Use only the {party} stage and ${perfName()} dates.` : "Use only the {party} stage.";
    },
  },
  {
    name: "company-file.json",
    holds: "The last good copy of the company file: the company's leadership model, kept so the app starts when SharePoint can't be reached.",
    gestalt: "read",
    rule: "Only {product} writes it. Never edit it.",
  },
  {
    name: "gestalt-loot.json",
    holds: "{LootBox:many}: Gestalt's suggestions for {crawler:many} or the whole {party}.",
    gestalt: "read and write",
    rule: "Only Gestalt adds to it; {product} only deletes the boxes that name a {crawler} the manager removes. Re-read it right before writing, keep existing boxes and add new ones at the end.",
  },
  {
    name: "loot-claims.json",
    holds: "The manager's decision on each {lootBox}: claimed or tossed, and when.",
    gestalt: "read",
    rule: "Only {product} writes it. Use it to avoid repeating tossed suggestions.",
  },
  {
    name: "manager-notes.json",
    holds: "The manager's private notes: {duel} notes, readiness, paths, recognition and the {adventureLog}.",
    gestalt: "never",
    rule: "Never open, read, summarize or mention what's in it.",
  },
];

/** Every file Mordecai keeps in the manager's "Team Strengths Tracker" OneDrive folder, in the Skin's words. */
export const DATA_FILES: DataFile[] = inWords(DATA_FILE_TEXT);
