import { circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { expectationsFrame, lenses } from "@/lib/leadership";
import { countWord } from "@/lib/text";

// What Mordecai can do and what it keeps where, in one list. The Tactics and
// Encounters pages build their tabs from TACTICS_TABS and ENCOUNTER_TABS, and Gestalt's rulebook prints all of it,
// so adding a feature here is what tells Gestalt about it. Text that names one of the company's optional
// parts is a getter, so it follows the Company model the app runs on and says nothing of a part it lacks.

/** The Performance conversation's name for a parenthesis or list ("Connect"), or "" when the company has none. */
const perfName = () => performanceConversation()?.name ?? "";
/** "Model · Coach · Care", or "" when the company has no Manager expectations. */
const frame = () => expectationsFrame();

export const TACTICS_TABS = [
  { id: "staffing", label: "Who should take this?", what: "Who fits a piece of work: natural fit, who to pair them with, a stretch, who'd likely find it draining, fit with their path, and a kickoff brief." },
  { id: "coaching", label: "Coaching", what: "A coaching conversation for one crawler: the stance their readiness calls for, synergies, your flex, and questions about their path." },
  { id: "feedback", label: "Feedback", what: "Feedback that lands for their strengths, how to say it straight, and your flex for them." },
  { id: "friction", label: "Friction", what: "Where two crawlers pull apart, their common ground, talking points, and when to step in." },
  {
    id: "decision",
    label: "Decision check",
    get what() {
      return `Questions to ask before a decision (or a shorter set under pressure), checked against ${lenses().length ? "the company's culture lenses and " : ""}the strengths of the crawlers involved.`;
    },
  },
  { id: "change", label: "Change", what: "How to roll out a change: who will likely welcome it, who needs the reasons, who needs time, and what each group hears." },
  { id: "care", label: "Care check", what: "Who may need care: strain cues from your private notes, time since your last duel (1:1) or recognition, overdue quest check-ins, and finding their goal hard." },
  { id: "newcomer", label: "New crawler", what: "Welcoming a new crawler: what they add, first duel (1:1) questions, an onboarding buddy and their first 90 days." },
  { id: "you", label: "Your leadership", what: "Your own strengths as a leader: your flex map for the party, your synergies, tensions, your own load, staying a player-coach, a weekly self-check and keep/rethink." },
] as const;

export type TacticsTabId = (typeof TACTICS_TABS)[number]["id"];

// Encounters (Party exercises): what the whole Party does together.
export const ENCOUNTER_TABS = [
  { id: "boss", label: "Boss Rooms (scenario voting)", what: "Run a common situation with the party or a guild: everyone votes privately on the three strengths it calls on, talks it through and votes again. Builds the Bestiary (what the work calls on), a gap map, a growth plan and private Matchup evidence. Raids are trees of decision points and branches (Normal and Heroic), with a thinking map for each crawler and a Party read that drafts the next vignette. Focus mode fades the rest of the page when a section opens." },
  { id: "meeting", label: "Battle kit (meetings)", what: "Battle (meeting) exercises by co-op phase, each with a facilitator and suggested pairs." },
] as const;

export type EncounterTabId = (typeof ENCOUNTER_TABS)[number]["id"];

export interface Feature {
  /** The page as it appears in the app's navigation or footer. */
  page: string;
  /** Path in the app, so Gestalt can point the manager to it. */
  path: string;
  what: string;
  parts: string[];
}

export const FEATURES: Feature[] = [
  {
    page: "Party",
    path: "/",
    what: "The whole party at a glance, or one guild.",
    get parts() {
      const perf = performanceConversation();
      return [
      `This week: what needs you now (upcoming duels from your Outlook calendar, duel notes due, quest check-ins${perf ? `, ${perf.name}` : ""}).`,
      ...(perf ? [`${perf.season}: a countdown and readiness for each crawler in the ${countWord(perf.seasonWeeks)} weeks before your next ${perf.name}.`] : []),
      "Loot boxes (Gestalt's suggestions): every unopened box for the crawlers on screen, by rarity, to claim or toss, plus kept loot for the whole party. With Dungeon extras on, the System announces each box and comments on every claim and toss.",
      `Lead this week${frame() ? ` · ${frame()}` : ""}: a short plan for the week.`,
      "Party strengths, top-5 themes by domain, party members and their classes.",
      "Party insights: overused strengths, blind spots, psychological safety, under pressure, party stage and co-op.",
      "Party alliance synergies: the crawlers whose strengths combine best, with buff, debuff and combo move, and any synergy several crawlers share.",
      "Most common strengths, level (how much of the party has a profile), quest log and stat sheet.",
      "Download or email a PDF of the party overview.",
      ];
    },
  },
  {
    page: "Encounters",
    path: "/encounters",
    what: "Party exercises: Boss Rooms (scenario voting) and the Battle kit (meetings). Boss Rooms show what the work calls on, where the gaps are and who could lead, mentor or grow.",
    parts: [
      `${ENCOUNTER_TABS[1].label}: ${ENCOUNTER_TABS[1].what}`,
      "Set up once: pick the party's kind of work for a starter pack, then duplicate the Boss Rooms template form (or build it from the steps), link it, and send one test vote. A SharePoint Loadouts list or the form's Excel workbook also work.",
      "Room library: starter packs for seven roles, your own rooms with an authoring check, archive and duplicate, pressure coverage, and Gestalt's loot for rooms.",
      "Sessions: silent read, vote 1, round robin (why lines without names), discussion (you speak last), vote 2, then the reveal: #3, #2, #1, domain split, shift, agreement, Contested and the approach round. Presenting mode is on while it runs.",
      "References: a panel's votes or Gestalt's approved draft (Judgment), or other parties' pooled vote 2 (Consensus).",
      "Raids: the boss reacts to the approach the party chose; the party counters; adaptation and gap cover; merge; after-action review.",
      "Bestiary, gap map (Covered, Critical gap, Untapped, Low priority), growth plan with one-click quests and alliances, and Share and Private exports.",
      "Matchup (private, never while presenting): evidence for Lead, Support and Stretch, a watch-out and a checklist, plus an Outcome log.",
    ],
  },
  {
    page: "Guilds",
    path: "/guilds",
    what: "Groups inside the party.",
    parts: [
      "Who your party covers, from your org chart in Entra ID.",
      "Form your own guilds for an account, pod or project, and add or remove crawlers.",
      "Choose a guild in the Viewing bar to focus the app on just that group.",
    ],
  },
  {
    page: "Crawlers",
    path: "/people",
    what: "Every crawler, and a character sheet for each one.",
    get parts() {
      const perf = performanceConversation();
      const circles = circlesOfImpact().length;
      return [
      "Add a crawler by importing their Gallup report PDF or typing their themes; names and emails come from the directory.",
      "Sheet: class, signature themes, all ranked themes, their report in their own words, synergies among their top five themes (buff, debuff and combo move for each pair) and combos with other crawlers.",
      `Lead: ${frame() ? `${frame()} for them, ` : ""}leadership proficiencies, strongest principle, readiness, your flex (You and them) and tactics for them.`,
      "Grow: their path, a 90-day campaign in three floors, their quest with check-ins on your calendar, and possible allies.",
      `Duel: duel (1:1) prep with the next duel from your calendar and questions from their Boss Rooms, private duel notes, follow-ups, recognition${circles ? " by circle of impact" : ""}, and their private Boss Rooms record.`,
      perf
        ? `${perf.name}: ${perf.name} prep${circles ? ` across the ${countWord(circles)} circles of impact` : ""}, ${perf.name} dates, and the private adventure log.`
        : "Adventure log: the private history of each crawler.",
      "Loot boxes from Gestalt show in Lead (insights, synergies, tactics), Grow (quest and alliance ideas) and Duel (duel questions and recognition ideas).",
      "Email them their character sheet in plain words, with a PDF; their path only if you include it.",
      ];
    },
  },
  {
    page: "Alliances",
    path: "/partnerships",
    what: "Partnerships between crawlers whose strengths complement each other.",
    parts: [
      "Suggested alliances with the principle they share and whether they cross guilds.",
      "Introduce a pair by email.",
      "Alliance log: check in, end or reactivate an alliance.",
    ],
  },
  {
    page: "Tactics",
    path: "/tactics",
    what: "Help for a specific leadership moment, reasoned from each crawler's strengths.",
    parts: TACTICS_TABS.map((t) => `${t.label}: ${t.what}`),
  },
  {
    page: "Handoff guide",
    path: "/handoff",
    what: "A guide to the party for someone else, such as a new manager or a partner.",
    parts: ["Includes only crawlers who agreed to share their results.", "Never includes private notes, paths, readiness or recognition."],
  },
  {
    page: "Footer",
    path: "(bottom of every page)",
    what: "The app's version number, What's new, the Player's handbook, the company file and the creator.",
    parts: ["What's new opens by itself after an update and lists every release since the version you last used.", "Pages with new features carry a New tag in the navigation for two weeks after an update."],
  },
  {
    page: "Company file",
    path: "/company",
    what: "For the Company admin: the company file, which holds the company's leadership model and the Skins its Managers may use.",
    parts: [
      "Open it from its SharePoint location; edit Principles, Proficiencies, Themes, the optional parts and the allowed Skins.",
      "Draft with Copilot: copy a brief holding your company's own leadership documents, paste Copilot's draft back, and review it here before saving. Mordecai calls no AI itself.",
      "Every problem is listed in plain words as you edit, the same way every Manager's app checks the file when it loads. A file with problems is never saved.",
      "Save it back to SharePoint: Managers' apps use it from their next start.",
    ],
  },
  {
    page: "Player's handbook",
    path: "/handbook",
    what: "How CliftonStrengths, the company's leadership principles and the dungeon fit together.",
    parts: ["The campaign loop, how the rules stack, the glossary, the version history, and this rulebook."],
  },
  {
    page: "Ask Gestalt",
    path: "(button in the top bar)",
    what: "A chat with Gestalt inside the app, for questions, adding profiles and pairing crawlers.",
    parts: ["Pages can open it with a question already filled in, such as asking for alliances.", "After each reply, Mordecai checks for new loot boxes from Gestalt."],
  },
];

export type FileAccess = "read" | "read and write" | "never";

export interface DataFile {
  name: string;
  holds: string;
  /** What Gestalt may do with it. */
  gestalt: FileAccess;
  rule?: string;
}

/** Every file Mordecai keeps in the manager's "Team Strengths Tracker" OneDrive folder. */
export const DATA_FILES: DataFile[] = [
  {
    name: "mordecai-rulebook.md",
    holds: "This rulebook. Mordecai rewrites it whenever its rules or features change.",
    gestalt: "read",
    rule: "Read it at the start of every conversation. Never edit it.",
  },
  {
    name: "roster.json",
    holds: "The party: each crawler's ranked themes, dominant domains and consent, plus alliances.",
    gestalt: "read and write",
    rule: "Write only to add or update a profile from a Gallup report, or to record an alliance. Re-read it right before writing and keep everything you weren't asked to change.",
  },
  { name: "boss-rooms.json", holds: "The Boss Room library: the manager's own rooms, starter-room settings, references and Raid inject lists. No names.", gestalt: "read" },
  {
    name: "boss-sessions.json",
    holds: "Boss Room sessions: who voted what, why lines (kept until the manager deletes them) with their reason tags, Matchup decisions and the Outcome log.",
    gestalt: "never",
    rule: "Never open, read, summarize or mention what's in it. Individual answers stay between each crawler and their manager.",
  },
  { name: "boss-rooms-totals.json", holds: "Totals for each Boss Room session: points for all 34 strengths, domain split, agreement and shift. No names, answers or why lines.", gestalt: "read", rule: "Coach on totals only. Never try to work out who voted what." },
  { name: "guilds.json", holds: "The guilds the manager formed and who is in each.", gestalt: "read" },
  { name: "development-plans.json", holds: "Quests: goal, lead theme, partner, key result, check-in date and status.", gestalt: "read" },
  { name: "report-insights.json", holds: "Text from each crawler's own Gallup report.", gestalt: "read" },
  {
    name: "team-settings.json",
    get holds() {
      return perfName() ? `Party stage, ${perfName()} dates, and app settings.` : "Party stage and app settings.";
    },
    gestalt: "read",
    get rule() {
      return perfName() ? `Use only the party stage and ${perfName()} dates.` : "Use only the party stage.";
    },
  },
  {
    name: "company-file.json",
    holds: "The last good copy of the company file: the company's leadership model, kept so the app starts when SharePoint can't be reached.",
    gestalt: "read",
    rule: "Only Mordecai writes it. Never edit it.",
  },
  {
    name: "gestalt-loot.json",
    holds: "Loot boxes: Gestalt's suggestions for crawlers or the whole party.",
    gestalt: "read and write",
    rule: "Only Gestalt writes it. Re-read it right before writing, keep existing boxes and add new ones at the end.",
  },
  {
    name: "loot-claims.json",
    holds: "The manager's decision on each loot box: claimed or tossed, and when.",
    gestalt: "read",
    rule: "Only Mordecai writes it. Use it to avoid repeating tossed suggestions.",
  },
  {
    name: "manager-notes.json",
    holds: "The manager's private notes: duel notes, readiness, paths, recognition and the adventure log.",
    gestalt: "never",
    rule: "Never open, read, summarize or mention what's in it.",
  },
];
