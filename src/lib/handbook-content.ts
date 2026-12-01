import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { DOMAIN_CLASS } from "@/lib/fun";
import { COMPANY_MODEL, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { PATHS, circleName, pathName } from "@/lib/paths";
import { PRACTICES, principleNames } from "@/lib/practices";
import { expectationsFrame } from "@/lib/leadership";
import { DOMAINS } from "@/lib/roster";
import { activeSkin } from "@/lib/skin";
import { countWord, listOf } from "@/lib/text";

// The Player's handbook content, shared by the handbook page and Gestalt's
// rulebook so the two can never say different things. The company's optional
// parts (Manager expectations, Performance conversation, Circles of impact,
// Culture and values) appear only when its Company model has them, under its names.

type Step = { title: string; text: string; to: string; link: string };

/** The campaign loop, from knowing the Party to counting every kind of impact. */
export function loop(): Step[] {
  const expectations = COMPANY_MODEL.managerExpectations ?? [];
  const circles = circlesOfImpact();
  const perf = performanceConversation();
  return [
    ...LOOP_START,
    {
      title: "Lead them",
      text: `${expectations.length ? `${expectations.map((x) => x.label).join(" · ")} each week, d` : "D"}uel prep (1:1), and tactics for every situation.`,
      to: "/tactics",
      link: "Tactics",
    },
    ...LOOP_GROW,
    ...(circles.length
      ? [
          {
            title: "Count every kind of impact",
            text: `Recognize ${listOf(circles.map((c) => c.game))}${perf ? `, and bring all ${countWord(circles.length)} circles of impact to ${perf.name}` : ""}.`,
            to: "/people",
            link: "Crawlers",
          },
        ]
      : []),
  ];
}

const LOOP_START: Step[] = [
  { title: "Know the party", text: "Every crawler's CliftonStrengths: 34 themes, four domains and a class.", to: "/", link: "Party" },
  {
    title: "See how they lead",
    get text() {
      return PRACTICES.length
        ? `Leadership proficiencies: which of the ${countWord(PRACTICES.length)} leadership practices each crawler's strengths carry, no title needed.`
        : `Leadership principles: which of the ${countWord(COMPANY_MODEL.principles.length)} leadership principles each crawler's strengths carry, no title needed.`;
    },
    to: "/people",
    link: "Crawlers",
  },
];

const LOOP_GROW: Step[] = [
  { title: "Grow them", text: "A path for what they want next, a 90-day campaign in three floors, and a quest with check-ins.", to: "/people", link: "Crawlers" },
  {
    title: "Play as a party",
    text: "Co-op (how the party works together), alliances that pair complementary strengths, and battle (meeting) exercises.",
    to: "/partnerships",
    link: "Alliances",
  },
];

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

type Term = { term: string; means: string; where: string };

/** What the welcome screen says Mordecai does, under the company's own names: its Principles, Manager expectations and circles of impact. */
export function welcome(): { intro: string; lead: string; coach: string } {
  const frame = expectationsFrame();
  const names = principleNames();
  const principles = names ? `your company's leadership principles: ${names}` : `your company's ${countWord(COMPANY_MODEL.principles.length)} leadership principles`;
  const games = circlesOfImpact().map((c) => c.game);
  return {
    intro: `Mordecai reads your party's Gallup CliftonStrengths reports and fuses them with ${principles}${frame ? `, plus ${frame}` : ""}. You get concrete moves for duels (1:1s), battles (meetings), pairings and growth.`,
    lead: `Your company's leadership principles${frame ? ` and ${frame}` : ""}, read through each crawler's CliftonStrengths: who carries which practice, and what you add as their manager.`,
    coach: `Duel prep (1:1), private notes, ${games.length ? `${listOf(games)} recognition (the ${countWord(games.length)} circles of impact)` : "recognition"}, and a path for what they want next, with a 90-day campaign.`,
  };
}

/** Every game term, what it means at work and where to find it; the company's optional parts only when its model has them. */
export function glossary(): Term[] {
  const circles = circlesOfImpact();
  const perf = performanceConversation();
  const perfPlace = perf ? `${perf.name}, on each crawler` : "Adventure log, on each crawler";
  return TERMS.flatMap((t): Term[] => {
    if (t.term === "Circles of impact")
      return circles.length
        ? [
            {
              term: circles.map((c) => c.game).join(", "),
              means: `The ${countWord(circles.length)} circles of impact: ${circles.map((c) => lower(circleName(c.id))).join("; ")}.`,
              where: perf ? `Recognize and ${perf.name} prep` : "Recognize",
            },
          ]
        : [];
    if (t.term === "Performance season")
      return perf
        ? [
            {
              term: perf.season,
              means: `The ${countWord(perf.seasonWeeks)} weeks before your next ${perf.name}, when prep shows up on the Party page and in This week.`,
              where: `Party, and ${perf.name} prep`,
            },
          ]
        : [];
    if (t.term === "Adventure log") return [{ ...t, where: perfPlace }];
    return [t];
  });
}

/** The glossary as written, with placeholders for the parts that come from the Company model. */
const TERMS: Term[] = [
  { term: "Party", means: "Your whole group, everyone you lead.", where: "Party" },
  { term: "Guild", means: "A group inside the party: from your org chart, or one you form for an account, pod or project.", where: "Guilds" },
  { term: "Crawler", means: "A person in your party.", where: "Crawlers" },
  {
    term: "Class",
    means: `The domain someone leads with: ${DOMAINS.map((d) => `${DOMAIN_CLASS[d]!.cls} (${d})`).join(", ")}.`,
    where: "Next to every name",
  },
  { term: "Duel (1:1)", means: "A one-on-one conversation.", where: "Duel prep and duel notes on each crawler" },
  { term: "Battle (meeting)", means: "A party meeting.", where: "Encounters · Battle kit" },
  { term: "Quest", means: "A growth goal they lead with a top theme, with check-ins on your calendar.", where: "Aim it, on each crawler" },
  { term: "Alliance", means: "A partnership between crawlers whose strengths complement each other.", where: "Alliances" },
  { term: "Proficiencies", means: "The leadership practices someone's strengths tend to carry.", where: "Lead, on each crawler" },
  { term: "Synergies", means: "How two of someone's top five themes work together: a buff, a debuff and a combo move for each pair.", where: "Sheet, on each crawler" },
  { term: "Buff, debuff, combo move", means: "A synergy's effects: what the pair does at its best, what to watch for when both run hot, and how to bring it out.", where: "Synergies and combos" },
  { term: "Alliance synergy", means: "A synergy between two crawlers: one top theme from each.", where: "Sheet, on each crawler; Party alliance synergies" },
  { term: "Loot box", means: "A suggestion from Gestalt: an insight, synergy, tactic, quest idea, alliance idea, duel (1:1) question or recognition idea. Claim it to use it, or toss it.", where: "Party, and Lead, Grow and Duel on each crawler" },
  { term: "The System", means: "The dungeon's smug announcer. It introduces each loot box and comments on what you claim or toss. Turn off Dungeon extras for plain wording.", where: "Loot boxes and their messages" },
  { term: "Rarity", means: "How far a loot box reaches: Bronze to know, Silver to do this week, Gold for a quest, Legendary for two or more crawlers or the whole party.", where: "On each loot box" },
  { term: "Version", means: "Mordecai's version number. A higher number means new features; What's new catches you up on every version you missed.", where: "Footer and Player's handbook" },
  { term: "Flex", means: "How you adjust for one crawler, from both of your strengths: where your themes pull apart, how to talk with them, hand them work and recognize them.", where: "You and them, on each crawler; Your leadership" },
  {
    term: "Strongest principle",
    get means() {
      // "create clarity, generate energy or deliver success"; null when there are too many to name.
      const every = principleNames("or");
      return every
        ? `${every.charAt(0).toUpperCase()}${every.slice(1)}: the one their practices add up to most.`
        : `The one of the ${COMPANY_MODEL.principles.length} principles their practices add up to most.`;
    },
    where: "Crawlers, Party and Alliances",
  },
  { term: "Path", means: `What they want next: ${PATHS.map(pathName).join(", ")}.`, where: "Their path, on each crawler" },
  { term: "Campaign", means: "A 90-day plan in three floors, which can become their quest.", where: "Their path, on each crawler" },
  { term: "Circles of impact", means: "", where: "" },
  { term: "Co-op", means: `How the party works together: ${TEAMING.map((t) => phaseName(t.id)).join(", ")}.`, where: "Party insights, Battle kit and New crawler" },
  { term: "Stage", means: `Where the party is: ${STAGES.map((s) => s.label).join(", ")}.`, where: "Party insights" },
  { term: "Readiness", means: "How ready someone is for their current goal; it sets your coaching style.", where: "Lead, on each crawler" },
  { term: "Adventure log", means: "Everything with one crawler, newest first: duels, recognition by circle, and path, readiness and quest changes.", where: "" },
  { term: "Performance season", means: "", where: "" },
  { term: "Character sheet", means: "Their own summary, in plain words: strengths, how they lead, synergies, partnerships and their quest. Their path only if you include it.", where: "Email, on each crawler" },
  { term: "Level", means: "How much of your party has a strengths profile.", where: "Party" },
  { term: "Private", means: "Only you see it: duel notes, readiness, paths and recognition counts. Never in downloads, emails or the handoff guide.", where: "Marked with a lock" },
  { term: "Encounters", means: "Exercises the whole party does together: Boss Rooms and the Battle kit.", where: "Encounters" },
  { term: "Boss Room", means: "A common work situation the party reads, votes on and talks through.", where: "Encounters, Boss Rooms" },
  { term: "Loadout", means: "One crawler's vote in a Boss Room: the three strengths it calls on most, #1, #2 and #3.", where: "Encounters, Boss Rooms" },
  { term: "Bestiary", means: "What the party's work calls on, built from Boss Room votes over time.", where: "Encounters, Boss Rooms; Party" },
  { term: "Gap map", means: "Each strength placed as Covered, Critical gap, Untapped or Low priority, by how often the work calls on it and how many crawlers have it in their Top 5.", where: "Encounters, Boss Rooms" },
  { term: "Matchup", means: "Private evidence for who could lead, support or stretch into a kind of work. Never a score.", where: "After a Boss Room's reveal" },
  { term: "Approach round", means: "Each crawler picks the approach most and least like them; the room's choice can drive a Raid.", where: "Boss Room sessions" },
  { term: "Reference", means: "A second view to compare the room with: a panel or Gestalt's approved draft (Judgment), or other parties (Consensus). Not a correct answer.", where: "The reveal" },
  { term: "Raid", means: "A Boss Room played as a wargame: action, the boss's reaction, the party's counteraction, a merge and an after-action review.", where: "Encounters, Boss Rooms" },
  { term: "Red Cell", means: "A planned option where someone plays the boss and writes reactions live. Coming in a later release.", where: "Not yet in the app" },
  { term: "Presenting mode", means: "Hides every private section while you share your screen.", where: "Top bar" },
  { term: "Developed cover", means: "Crawlers who completed a quest leading with a strength. Shown beside natural supply; it never changes a gap zone.", where: "Gap map" },
  { term: "Contested", means: "The top two strengths are within 5% of the room's points, or the top two approaches are within one vote: a real tradeoff to discuss.", where: "The reveal" },
  { term: "Boss Rooms record", means: "How one crawler reads situations across Boss Rooms: what they pick compared with the party, whether discussion changes their mind and their wish to lead over time. Private, and never a rating.", where: "Duel, on each crawler" },
  { term: "Raid tree", means: "A Raid drawn as decision points and branches that you build, check, lock and import or export.", where: "Encounters, Boss Rooms" },
  { term: "Decision point", means: "A diamond on the Raid tree where the party votes; each choice from it is a branch.", where: "Raid tree" },
  { term: "Branch", means: "One choice from a decision point and the line it follows.", where: "Raid tree" },
  { term: "Sequel (Merge)", means: "The closing card every branch of a Raid reaches.", where: "Raid tree" },
  { term: "Normal", means: "The first-run version of every reaction.", where: "Live Raid" },
  { term: "Heroic", means: "The rerun version of every reaction.", where: "Live Raid" },
  { term: "Problem set", means: "Boss Rooms that share a work category and pressures.", where: "Thinking map" },
  { term: "Reason tags", means: "What a why line focuses on: customer, people, process, risk, speed, long term or evidence. Describes thinking, never judges it.", where: "Why lines" },
  { term: "Thinking map", means: "How a crawler, or the party, reads situations in each Problem set. Private, never a score.", where: "Duel, on each crawler; Party" },
  { term: "Party read", means: "Totals for one played Session, with no names or why text.", where: "Boss Rooms" },
  { term: "Anchor room", means: "The one Raid a party reruns each quarter.", where: "Boss Rooms" },
  { term: "Next vignette", means: "The next Raid, drafted from a Party read for your approval.", where: "Boss Rooms; Duel prep" },
  { term: "Focus mode", means: "The rest of the page fades so the open section stands out. A top-bar switch turns it off.", where: "Every page" },
  { term: "Vote 1 spread", means: "Every first read at once, as counts with no names.", where: "Shared screen" },
  { term: "Speaking order", means: "Why lines in a random order, new on each move.", where: "Shared screen" },
  { term: "Paths not taken", means: "The reactions a Raid never met, walked in the review.", where: "After a Raid" },
  { term: "Tree picture", means: "The Raid tree drawn left to right, stacked below 900 px.", where: "Raid builder" },
  { term: "Load risk", means: "One crawler is Lead or Support across three or more kinds of work.", where: "Matchup and the gap map" },
];


/** The culture and values every principle sits on, as the company states them; none when its model has no Culture and values. */
export function ruleStack(): { game: string; original: string; items: string[]; where: string }[] {
  const stack = activeSkin().labels.ruleStack;
  const cv = COMPANY_MODEL.cultureAndValues;
  // The first Manager expectation is where the Manager models the culture (at Microsoft, Model).
  const first = COMPANY_MODEL.managerExpectations?.[0]?.label;
  const where = (rest: string) => (first ? `${first}, ${rest}` : rest.charAt(0).toUpperCase() + rest.slice(1));
  return [
    ...(cv?.culture?.length ? [{ game: stack.culture.game, original: stack.culture.plain, items: cv.culture, where: where("and the decision check's lenses") }] : []),
    ...(cv?.values?.length ? [{ game: stack.values.game, original: stack.values.plain, items: cv.values, where: where("feedback and friction") }] : []),
  ];
}
