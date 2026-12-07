// Version numbers for Mordecai: MAJOR.MINOR.PATCH.
//   MAJOR: a new way of working that changes how the app is organized.
//   MINOR: new features. Every minor release lists them in RELEASES.
//   PATCH: fixes and polish, with no new features to announce.
// To ship something new: add a release at the top of RELEASES with the next
// version. APP_VERSION, What's new, the nav "New" tags, the handbook's version
// history and Gestalt's rulebook all follow from that one entry.

import { COMPANY_MODEL, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { expectationsFrame } from "@/lib/leadership";
import { principlesInWords } from "@/lib/practices";
import { countWord, listOf } from "@/lib/text";

/** The company's Principles for a release note, or how many there are when there are too many to name. */
const everyPrinciple = () => principlesInWords("or", "one of");

export interface ReleaseItem {
  title: string;
  text: string;
  /** Where in the app it lives. */
  to: string;
}

export interface Release {
  version: string;
  /** yyyy-MM-dd */
  date: string;
  name: string;
  summary: string;
  items: ReleaseItem[];
}

/** Newest first. */
export const RELEASES: Release[] = [
  {
    version: "1.8.0",
    date: "2026-12-07",
    name: "Plain",
    summary: "Pick the Skin you use Mordecai in: the dungeon, or Plain, with everyday words, a light look and no game extras.",
    items: [
      {
        title: "Skin picker",
        text: "Switch between the Skins your company allows from the Skin picker at the bottom of every page. Plain is always there: the top bar, the navigation and the overview use everyday words (org, people, growth goals) in a light look, and Dungeon extras step aside. Your choice is saved with your settings, so it follows you to every device.",
        to: "/",
      },
      {
        title: "Your company's Skins",
        text: "Your company file decides which Skins you can pick, and which one you start on. If your company stops allowing the Skin you picked, you're moved to its default, and your choice comes back if it's allowed again.",
        to: "/",
      },
      {
        title: "Leadership and Tactics in Plain",
        text: "Leadership practices, coaching tips, the leadership tools and every Tactics plan now speak your Skin's words: in Plain, 1:1s, partnerships, theme pairings and the org, with no game words left. Your company's own habits and Proficiencies still come from its company file.",
        to: "/tactics",
      },
      {
        title: "Gestalt speaks your Skin",
        text: "Gestalt's rulebook in your OneDrive is written in the Skin you use, and written again when you switch, so in Plain Gestalt uses the same everyday words you see. File names and the ids inside its file formats stay as they are.",
        to: "/handbook",
      },
      {
        title: "Work scenarios in Plain",
        text: "In Plain, scenario voting speaks everyday words from setup to review: top-3 votes, the first and second vote, wargames with a shared sequel, the org's role evidence, strengths demand and the scenario record. Saved Sessions, your forms and lists, and exported files keep their names, so nothing needs setting up again when you switch Skins.",
        to: "/encounters?tab=boss",
      },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-01",
    name: "Your company's model",
    summary: "Mordecai follows your company's own leadership model, read from one company file that your Company admin sets up, edits or drafts with Copilot.",
    items: [
      {
        title: "Company file",
        text: "The Company admin opens the company file from its SharePoint location and edits its leadership principles, practices, Themes, optional parts and allowed Skins. Every problem is listed in plain words, and the file is saved back only when there are none. Managers' apps use it from their next start.",
        to: "/company",
      },
      {
        title: "Company setup",
        text: "Mordecai reads your company's leadership model from its company file. Enter the file's SharePoint location once; nothing shows until the file loads, and the last good copy keeps Mordecai working when SharePoint can't be reached.",
        to: "/",
      },
      {
        title: "Draft with Copilot",
        text: "Copy a brief holding your company's own leadership documents to Copilot, paste its draft back, and review it on the company file screen before saving. Mordecai calls no AI itself.",
        to: "/company",
      },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-10-29",
    name: "Raid trees",
    summary: "Raids become trees with decision points, Boss Rooms learn how each crawler reads situations, and what the party read feeds the next vignette.",
    items: [
      {
        title: "Raid tree builder",
        text: "Build a Raid as a tree with decision points and branches, check every issue in one panel, lock it, and import or export it. Each edit after a lock makes a new version.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Copilot round trip",
        text: "Copy a brief to Copilot, paste the reply, see issues on the cards, and copy the errors back with the fix-errors brief.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Live Raid with Normal and Heroic",
        text: "Run Turn 1, Turn 2 and the sequel (Merge) from a locked tree. Ties are handled, Normal is the first run, Heroic is for reruns, and the played path lights up. Walk a path privately, and review Paths not taken.",
        to: "/encounters?tab=boss",
      },
      {
        title: "More form questions",
        text: "The Boss Rooms form can ask what a crawler expects next, how sure they are, the most useful strength and one thing to change. All are optional, and older forms still work.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Reason tags on why lines",
        text: "Why lines get reason tags (customer, people, process, risk, speed, long term, evidence). They stay private until you delete them, with a guided step to clear Form responses.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Report pictures point to Gestalt",
        text: "Add a crawler accepts PNG and JPEG pictures of a report only to point you to Gestalt, which can read the image and add the strengths to the roster.",
        to: "/",
      },
      {
        title: "Thinking map",
        text: "A private thinking map for each crawler and for the party, per Problem set, feeding Duel prep. Never a score.",
        to: "/people",
      },
      {
        title: "Party read and next vignette",
        text: "Export a totals-only Party read and draft the next vignette from it. The anchor room comes back each quarter, and Duel prep picks a vignette locally.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Tree picture",
        text: "Drag lines between cards on a Tree picture; below 900 px it stacks into branches you open and close.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Group moments on the shared screen",
        text: "Vote 1 spread, Speaking order and Paths not taken show the group without names.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Focus mode",
        text: "Open a section or edit a card and the rest of the page fades so it stands out. Esc or Show everything brings it back; a top-bar switch turns it off.",
        to: "/",
      },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-10-29",
    name: "Boss Rooms",
    summary: "Run a common situation with your party or a guild, vote privately on the three strengths it calls on, and turn the votes into a Bestiary, a gap map and a growth plan.",
    items: [
      {
        title: "Encounters: Boss Rooms (scenario voting)",
        text: "Boss Rooms and the Battle kit now live together under Encounters in the top bar. Pick a room from your role's starter pack or write your own. Crawlers vote on a Microsoft Form you own (or a SharePoint list), talk it through, vote again, and the reveal counts down #3, #2, #1 with the domain split, shift and agreement.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Presenting mode",
        text: "Share your screen safely: one switch in the top bar hides every private section, and a live Boss Room turns it on for you.",
        to: "/",
      },
      {
        title: "Bestiary, gap map and growth plan",
        text: "See what the work calls on across sessions, where demand outruns natural supply, and who could mentor and who could grow, with one-click quests and alliances.",
        to: "/encounters?tab=boss#boss-gaps",
      },
      {
        title: "Each crawler's Boss Rooms record",
        text: "On each character sheet, privately: what they pick compared with the party, whether discussion changes their mind, the approaches they lean toward and their wish to lead over time. Duel prep suggests questions from their votes, and the adventure log records Leads, stretches, mentoring and outcomes.",
        to: "/people",
      },
      {
        title: "Matchup and Raids",
        text: "Private, evidence-only help choosing a Lead, Support and Stretch for each kind of work, an Outcome log, and Raids where the boss reacts and the party counters.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Gestalt drafts rooms",
        text: "Room drafts, reference drafts, Raid inject lists and room reviews arrive as loot boxes you claim into the editor.",
        to: "/encounters?tab=boss#boss-library",
      },
      {
        title: "Report import that never dead-ends",
        text: "Add crawler reads more Gallup report layouts and keeps only the ranks it is sure of. When some ranks are missing, place them by dragging or picking each rank; when a PDF can't be read (for example a copy with a Microsoft sensitivity label), paste the ranked list or enter the order by hand. Copy details shares file facts only, never names or results.",
        to: "/people",
      },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-10-24",
    name: "Loot and synergy",
    summary: "Gestalt drops loot boxes (suggestions) into the app, every pair of strengths has its own effects, and version numbers show what's new for you.",
    items: [
      {
        title: "Loot boxes from Gestalt",
        text: "Gestalt can leave suggestions for any crawler or the whole party: insights, synergies, quest ideas, alliances, duel (1:1) questions, recognition ideas and tactics. Open them where they belong, then claim or toss each one.",
        to: "/",
      },
      {
        title: "The System announces your loot",
        text: "Every loot box arrives with a smug, theatrical announcement about meetings, inboxes, AI and life on mute, mixed fresh each day. Claims and tosses get their own commentary. Turn off Dungeon extras for plain wording.",
        to: "/#loot",
      },
      {
        title: "Synergy effects for every pair",
        text: "All 561 pairs of strengths now have their own buff (at their best), debuff (watch for) and combo move (how to use it), across each crawler's top five.",
        to: "/people",
      },
      {
        title: "Alliance synergies between crawlers",
        text: "Each character sheet shows the crawlers whose strengths combine best with theirs, and the Party page shows the party's strongest alliance synergies.",
        to: "/people",
      },
      {
        title: "Gestalt stays in sync",
        text: "Mordecai keeps Gestalt's rulebook in your OneDrive up to date by itself, with every feature, the version history and how to send loot.",
        to: "/handbook",
      },
      {
        title: "Lead with what matters",
        // Getters here and below follow the Company model, so a note never names another company's parts.
        get text() {
          const season = performanceConversation()?.season;
          return `This week, Loot, Lead this week${season ? `, ${season}` : ""} and the long tail of each character sheet now start closed, with a one-line summary. Open what you need; Mordecai remembers. Open all and Close all are at the top.`;
        },
        to: "/",
      },
      {
        title: "Version numbers",
        text: "Each release has a version number. What's new catches you up on everything since the version you last used, and new pages are tagged for two weeks.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-10-23",
    name: "Deeper and more personal",
    summary: "Every crawler read through your strengths, your calendar and your notes.",
    items: [
      {
        title: "Flex for every crawler",
        text: "How you adjust for each crawler from both of your strengths: where your themes pull apart, how to talk with them, hand them work and recognize them. Your leadership maps the whole party.",
        to: "/people",
      },
      {
        title: "Synergies and their full report",
        text: "How each crawler's top themes work together, and how they can thrive in their own report's words, now in Lead, duel prep and coaching.",
        to: "/people",
      },
      {
        title: "Calendar-aware duels",
        text: "This week shows duels (1:1s) from your Outlook calendar and asks for notes after they happen. Duel prep says when the next one is, and reads your last notes back to you.",
        to: "/",
      },
      {
        get title() {
          const perf = performanceConversation();
          return perf ? `Adventure log and ${perf.season}` : "Adventure log";
        },
        get text() {
          const perf = performanceConversation();
          return perf
            ? `A private history for each crawler, ${perf.name} dates, and prep that shows up across the app in the ${countWord(perf.seasonWeeks)} weeks before your ${perf.name}.`
            : "A private history for each crawler.";
        },
        to: "/people",
      },
      {
        title: "Roles and a sharper sheet",
        text: "Who could lead each co-op phase and battle (meeting) exercise, a crawler page grouped like a character sheet, and your signature theme counting for more.",
        to: "/encounters?tab=meeting",
      },
      {
        title: "Character sheets and Gestalt's rulebook",
        text: "Send each crawler their own summary in plain words, and copy or save the rulebook so Gestalt speaks the same language.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-10-23",
    name: "Strengths meet leadership",
    summary: "CliftonStrengths fused with the company's leadership principles, in the dungeon's voice.",
    items: [
      {
        title: "Leadership proficiencies",
        // A getter, so it names the Principles of the model the app runs on.
        get text() {
          const n = COMPANY_MODEL.proficiencies.length;
          return `Which of the ${n ? `${countWord(n)} leadership practices` : `${countWord(COMPANY_MODEL.principles.length)} leadership principles`} each crawler's strengths tend to carry, and their strongest principle: ${everyPrinciple()}.`;
        },
        to: "/people",
      },
      {
        title: "Paths and 90-day campaigns",
        text: "Record what each crawler wants next (Specialist, Leader, Guide or Crossroads) and turn it into a 90-day campaign in three floors.",
        to: "/people",
      },
      {
        get title() {
          const n = countWord(circlesOfImpact().length);
          return circlesOfImpact().length ? `${n.charAt(0).toUpperCase()}${n.slice(1)} circles of impact` : "Recognition";
        },
        get text() {
          const games = circlesOfImpact().map((c) => c.game);
          const perf = performanceConversation();
          if (!games.length) return perf ? `Recognize each crawler's impact, and bring it to ${perf.name} prep.` : "Recognize each crawler's impact.";
          return `Recognize ${listOf(games)} impact${perf ? `, and bring all ${countWord(games.length)} to ${perf.name} prep` : ""}.`;
        },
        to: "/people",
      },
      {
        title: "Co-op",
        text: "How the party works together: Session zero, Spotlight, and Stars and wishes, with battle (meeting) exercises for each.",
        to: "/encounters?tab=meeting",
      },
      {
        title: "Sharper tactics",
        get text() {
          const frame = expectationsFrame();
          return `Kickoff briefs, when to step in, how to say it straight, onboarding plans and a weekly self-check${frame ? ` for ${frame}` : ""}.`;
        },
        to: "/tactics",
      },
      {
        title: "Player's handbook",
        text: "The campaign loop, how the rules stack and a glossary of every term, in one place.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-10-22",
    name: "The full playbook",
    summary: "From a party overview to a leadership playbook for every crawler.",
    items: [
      {
        title: "A page for every crawler",
        text: "Their ranked themes and class, their report in their own words, duel (1:1) prep and private duel notes.",
        to: "/people",
      },
      {
        title: "Quests with check-ins",
        text: "Growth goals they lead with a top theme, with check-ins on your calendar and a quest log for the party.",
        to: "/people",
      },
      {
        title: "Alliances",
        text: "Suggested partnerships between crawlers whose strengths complement each other, introductions by email and an alliance log.",
        to: "/partnerships",
      },
      {
        title: "Guilds",
        text: "Groups from your org chart or ones you form yourself, and a view of the app for any one guild.",
        to: "/guilds",
      },
      {
        title: "Tactics",
        text: "Help for staffing, coaching, feedback, friction, decisions, change, care, new crawlers, battles (meetings) and your own leadership.",
        to: "/tactics",
      },
      {
        title: "Share it, or ask Gestalt",
        text: "Download or email PDFs, hand off a guide to the party, and chat with Gestalt without leaving the app.",
        to: "/",
      },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-21",
    name: "Into the dungeon",
    summary: "The first version of Mordecai: your party's CliftonStrengths at a glance.",
    items: [
      {
        title: "Party overview",
        text: "Everyone's top themes and domains from the roster Gestalt keeps, and how the party's strengths add up.",
        to: "/",
      },
    ],
  },
];

export const APP_VERSION = RELEASES[0]!.version;

const parse = (v: string): [number, number, number] | null => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

export const isVersion = (v: string): boolean => parse(v) !== null;

/** Negative when a is older than b, 0 when the same, positive when newer. Unreadable versions count as the oldest. */
export function compareVersions(a: string, b: string): number {
  const x = parse(a) ?? [0, 0, 0];
  const y = parse(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return 0;
}

// Before version numbers, What's new remembered a release name. The last named
// release maps to its version. Any older name came from a copy that already had
// the full playbook, so it counts as 1.1.0 and shows everything after it.
const LEGACY: Record<string, string> = { "2026-10-deeper": "1.3.0" };

/** The version someone last saw, from what's saved: a version, an old release name, or nothing. */
export function lastSeenVersion(saved: { seenVersion?: string; seenRelease?: string }): string {
  if (saved.seenVersion && isVersion(saved.seenVersion)) return saved.seenVersion;
  if (saved.seenRelease) return LEGACY[saved.seenRelease] ?? "1.1.0";
  return "";
}

/** Releases newer than the given version, newest first. */
export function releasesSince(version: string): Release[] {
  return RELEASES.filter((r) => compareVersions(r.version, version) > 0);
}

/** Pages to tag "New" in the navigation for two weeks after an update. */
export const NEW_TAG_DAYS = 14;

export function pagePathOf(to: string): string {
  const path = to.split(/[?#]/)[0] || "/";
  const first = path.split("/").filter(Boolean)[0];
  return first ? `/${first}` : "/";
}

/** Navigation paths with features newer than `from`, while the update is fresh. */
export function newPagePaths(from: string, updatedOn: string, today: string): Set<string> {
  const out = new Set<string>();
  if (!from || !updatedOn || !/^\d{4}-\d{2}-\d{2}$/.test(updatedOn)) return out;
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${updatedOn}T00:00:00Z`)) / 86_400_000;
  if (!(days >= 0 && days < NEW_TAG_DAYS)) return out;
  for (const r of releasesSince(from)) for (const i of r.items) out.add(pagePathOf(i.to));
  return out;
}

export function formatVersion(v: string): string {
  return `v${v}`;
}
