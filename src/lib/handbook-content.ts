import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { DOMAIN_CLASS } from "@/lib/fun";
import { COMPANY_MODEL, circleShortNames, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { PATHS, campaignName, circleName, pathName } from "@/lib/paths";
import { PRACTICES, principleNames } from "@/lib/practices";
import { expectationsFrame } from "@/lib/leadership";
import { DOMAINS } from "@/lib/roster";
import { activeSkin, fillAll, skinFlourishes } from "@/lib/skin";
import { countWord, listOf, capitalize } from "@/lib/text";

// The handbook's content, shared by the handbook page and Gestalt's
// rulebook so the two can never say different things. The company's optional
// parts (Manager expectations, Performance conversation, Circles of impact,
// Culture and values) appear only when its Company model has them, under its names. Text is written once
// with term placeholders ({crawler}, {duel:plain}) that the Skin in use fills in.

type Step = { title: string; text: string; to: string; link: string };

/** The campaign loop, from knowing the Party to counting every kind of impact. */
export function loop(): Step[] {
  const expectations = COMPANY_MODEL.managerExpectations ?? [];
  const circles = circlesOfImpact();
  const perf = performanceConversation();
  return fillAll([
    ...LOOP_START,
    {
      title: "Lead them",
      text: `${expectations.length ? `${expectations.map((x) => x.label).join(" · ")} each week, {duel prep:plain}` : "{Duel prep:plain}"}, and tactics for every situation.`,
      to: "/tactics",
      link: "Tactics",
    },
    ...LOOP_GROW,
    ...(circles.length
      ? [
          {
            title: "Count every kind of impact",
            text: circleShortNames().length
              ? `Recognize ${listOf(circleShortNames())}${perf ? `, and bring all ${countWord(circles.length)} circles of impact to ${perf.name}` : ""}.`
              : `Recognize impact in all ${countWord(circles.length)} circles of impact${perf ? `, and bring it to ${perf.name}` : ""}.`,
            // The sheet's last section: the circles, Performance conversation prep and the {adventureLog}.
            to: "/people#crawler-connect",
            link: "{Crawler:many}",
          },
        ]
      : []),
  ]);
}

const LOOP_START: Step[] = [
  { title: "Know the {party}", text: "Every {crawler}'s CliftonStrengths: 34 themes, four domains and a class.", to: "/", link: "{Party}" },
  {
    title: "See how they lead",
    get text() {
      return PRACTICES.length
        ? `Leadership proficiencies: which of the ${countWord(PRACTICES.length)} leadership practices each {crawler}'s strengths carry, no title needed.`
        : `Leadership principles: which of the ${countWord(COMPANY_MODEL.principles.length)} leadership principles each {crawler}'s strengths carry, no title needed.`;
    },
    // A Crawler's sheet at its Lead section (lib/deep-link lands there), as the jump bar and This week write it.
    to: "/people#crawler-lead",
    link: "{Crawler:many}",
  },
];

const LOOP_GROW: Step[] = [
  {
    title: "Grow them",
    // A getter, so the 90-day campaign's name follows the Skin.
    get text() {
      return `A path for what they want next, a ${campaignName()} in three floors, and {quest:a} with check-ins.`;
    },
    to: "/people#crawler-grow",
    link: "{Crawler:many}",
  },
  {
    title: "Play as {party:a}",
    text: "{Coop} (how the {party} works together), {alliance:many} that pair complementary strengths, and {battle:plain} exercises.",
    to: "/partnerships",
    link: "{Alliance:many}",
  },
];

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

type Term = { term: string; means: string; where: string };

/** What the welcome screen says Mordecai does, under the company's own names: its Principles, Manager expectations and circles of impact. */
export function welcome(): { intro: string; lead: string; coach: string } {
  const frame = expectationsFrame();
  const names = principleNames();
  const principles = names ? `your company's leadership principles: ${names}` : `your company's ${countWord(COMPANY_MODEL.principles.length)} leadership principles`;
  const n = circlesOfImpact().length;
  const games = circleShortNames();
  return fillAll({
    intro: `{product} reads your {party}'s Gallup CliftonStrengths reports and fuses them with ${principles}${frame ? `, plus ${frame}` : ""}. You get concrete moves for {duel:many,plain}, {battle:many,plain}, pairings and growth.`,
    lead: `Your company's leadership principles${frame ? ` and ${frame}` : ""}, read through each {crawler}'s CliftonStrengths: who carries which practice, and what you add as their manager.`,
    coach: `{Duel prep:plain}, private notes, ${games.length ? `${listOf(games)} recognition (the ${countWord(games.length)} circles of impact)` : n ? `recognition across the ${countWord(n)} circles of impact` : "recognition"}, and a path for what they want next, with a ${campaignName()}.`,
  });
}

/** Every game term, what it means at work and where to find it; the company's optional parts only when its model has them. */
export function glossary(): Term[] {
  const circles = circlesOfImpact();
  const perf = performanceConversation();
  const perfPlace = perf ? `${perf.name}, on each {crawler}` : "{AdventureLog}, on each {crawler}";
  return fillAll(
    terms().flatMap((t): Term[] => {
    if (t.term === "Circles of impact")
      return circles.length
        ? [
            {
              term: circleShortNames().length ? circleShortNames().join(", ") : "{CirclesOfImpact}",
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
              means: `The ${countWord(perf.seasonWeeks)} weeks before your next ${perf.name}, when prep shows up on the {Party} page and in This week.`,
              where: `{Party}, and ${perf.name} prep`,
            },
          ]
        : [];
    if (t.term === "{AdventureLog}") return [{ ...t, where: perfPlace }];
    return [t];
  }),
  );
}

/** The glossary as written, with placeholders for the parts that come from the Company model and the Skin's words. */
const terms = (): Term[] => [
  { term: "{Party}", means: "Your whole group, everyone you lead.", where: "{Party}" },
  { term: "{Guild}", means: "A group inside the {party}: from your org chart, or one you form for an account, pod or project.", where: "{Guild:many}" },
  { term: "{Crawler}", means: "A person in your {party}.", where: "{Crawler:many}" },
  {
    term: "{Class}",
    // A Skin without flourishes has no classes: the domain itself is the word.
    means: `The domain someone leads with: ${DOMAINS.map((d) => (DOMAIN_CLASS[d] ? `${DOMAIN_CLASS[d].cls} (${d})` : d)).join(", ")}.`,
    where: "Next to every name",
  },
  { term: "{Duel:plain}", means: "A one-on-one conversation.", where: "{Duel} prep and {duel} notes on each {crawler}" },
  { term: "{Battle:plain}", means: "{Party:a} meeting.", where: "{Encounters} · {Battle} kit" },
  { term: "{Quest}", means: "A growth goal they lead with a top theme, with check-ins on your calendar.", where: "Aim it, on each {crawler}" },
  { term: "{Alliance}", means: "A partnership between {crawler:many} whose strengths complement each other.", where: "{Alliance:many}" },
  { term: "Proficiencies", means: "The leadership practices someone's strengths tend to carry.", where: "Lead, on each {crawler}" },
  { term: "{Synergy:many}", means: "How two of someone's top five themes work together: {buff:a}, {debuff:a} and {comboMove:a} for each pair.", where: "Sheet, on each {crawler}" },
  { term: "{Buff}, {debuff}, {comboMove}", means: "{Synergy:a}'s effects: what the pair does at its best, what to watch for when both run hot, and how to bring it out.", where: "{Synergy:many} and {allianceSynergy:many}" },
  { term: "{AllianceSynergy}", means: "{Synergy:a} between two {crawler:many}: one top theme from each.", where: "Sheet, on each {crawler}; {Party} {allianceSynergy:many}" },
  { term: "{LootBox}", means: "A suggestion from Gestalt: an insight, {synergy}, tactic, {quest} idea, {alliance} idea, {duel:plain} question or recognition idea. Claim it to use it, or toss it.", where: "{Party}, and Lead, Grow and {Duel} on each {crawler}" },
  // The System is a flourish: only a Skin that has flourishes names it.
  ...(activeSkin().flourishes
    ? [
        {
          term: "{TheSystem}",
          means: skinFlourishes().lines.announcer,
          where: "{LootBox:many} and their messages",
        },
      ]
    : []),
  {
    term: "{Rarity}",
    // The grades are the Skin's labels; a Skin with flourishes names what each one is for.
    means: ((r) =>
      activeSkin().flourishes
        ? `How far {lootBox:a} reaches: ${r.bronze} to know, ${r.silver} to do this week, ${r.gold} for {quest:a}, ${r.legendary} for two or more {crawler:many} or the whole {party}.`
        : `How far {lootBox:a} reaches: ${r.bronze}, ${r.silver}, ${r.gold} or ${r.legendary}, from something to know about one {crawler} to an idea for two or more {crawler:many} or the whole {party}.`)(activeSkin().labels.rarities),
    where: "On each {lootBox}",
  },
  { term: "Version", means: "{product:own} version number. A higher number means new features; What's new catches you up on every version you missed.", where: "Footer and {handbook}" },
  { term: "{Flex}", means: "How you adjust for one {crawler}, from both of your strengths: where your themes pull apart, how to talk with them, hand them work and recognize them.", where: "You and them, on each {crawler}; Your leadership" },
  {
    term: "Strongest principle",
    get means() {
      // "create clarity, generate energy or deliver success"; null when there are too many to name.
      const every = principleNames("or");
      return every
        ? `${capitalize(every)}: the one their practices add up to most.`
        : `The one of the ${COMPANY_MODEL.principles.length} principles their practices add up to most.`;
    },
    where: "{Crawler:many}, {Party} and {Alliance:many}",
  },
  { term: "{Path}", means: `What they want next: ${PATHS.map(pathName).join(", ")}.`, where: "Their path, on each {crawler}" },
  { term: "{Campaign}", means: "A 90-day plan in three floors, which can become their {quest}.", where: "Their path, on each {crawler}" },
  { term: "Circles of impact", means: "", where: "" },
  { term: "{Coop}", means: `How the {party} works together: ${TEAMING.map((t) => phaseName(t.id)).join(", ")}.`, where: "{Party} insights, {Battle} kit and New {crawler}" },
  { term: "Stage", means: `Where the {party} is: ${STAGES.map((s) => s.label).join(", ")}.`, where: "{Party} insights" },
  { term: "Readiness", means: "How ready someone is for their current goal; it sets your coaching style.", where: "Lead, on each {crawler}" },
  { term: "{AdventureLog}", means: "Everything with one {crawler}, newest first: {duel:many}, recognition by circle, and path, readiness and {quest} changes.", where: "" },
  { term: "Performance season", means: "", where: "" },
  { term: "{CharacterSheet}", means: "Their own summary, in plain words: strengths, how they lead, {synergy:many}, partnerships and their {quest}. Their path only if you include it.", where: "Email, on each {crawler}" },
  { term: "{Level}", means: "How much of your {party} has a strengths profile.", where: "{Party}" },
  { term: "Private", means: "Only you see it: {duel} notes, readiness, paths and recognition counts. Never in downloads, emails or the handoff guide.", where: "Marked with a lock" },
  { term: "{Encounters}", means: "Exercises the whole {party} does together: {BossRoom:many} and the {Battle} kit.", where: "{Encounters}" },
  { term: "{BossRoom}", means: "A common work situation the {party} reads, votes on and talks through.", where: "{Encounters}, {BossRoom:many}" },
  { term: "{Loadout}", means: "One {crawler}'s vote in {bossRoom:a}: the three strengths it calls on most, #1, #2 and #3.", where: "{Encounters}, {BossRoom:many}" },
  { term: "{Bestiary}", means: "What the {party}'s work calls on, built from {BossRoom} votes over time.", where: "{Encounters}, {BossRoom:many}; {Party}" },
  { term: "Gap map", means: "Each strength placed as Covered, Critical gap, Untapped or Low priority, by how often the work calls on it and how many {crawler:many} have it in their {top5}.", where: "{Encounters}, {BossRoom:many}" },
  { term: "{Matchup}", means: "Private evidence for who could lead, support or stretch into a kind of work. Never a score.", where: "After {bossRoom:a}'s reveal" },
  { term: "{ApproachRound}", means: "Each {crawler} picks the approach most and least like them; the room's choice can drive {raid:a}.", where: "{BossRoom} sessions" },
  { term: "Reference", means: "A second view to compare the room with: a panel or Gestalt's approved draft (Judgment), or other {party:many} (Consensus). Not a correct answer.", where: "The reveal" },
  { term: "{Raid}", means: "{BossRoom:a} played as a wargame: action, the scenario's reaction, the {party}'s counteraction, a merge and an after-action review.", where: "{Encounters} · {Raid:many} tab, and {BossRoom:many}" },
  { term: "Red Cell", means: "A planned option where someone plays the opposition and writes reactions live. Coming in a later release.", where: "Not yet in the app" },
  { term: "Presenting mode", means: "Hides every private section while you share your screen.", where: "Top bar" },
  { term: "Developed cover", means: "{Crawler:many} who completed {quest:a} leading with a strength. Shown beside natural supply; it never changes a gap zone.", where: "Gap map" },
  { term: "Contested", means: "The top two strengths are within 5% of the room's points, or the top two approaches are within one vote: a real tradeoff to discuss.", where: "The reveal" },
  { term: "{BossRoom:many} record", means: "How one {crawler} reads situations across {BossRoom:many}: what they pick compared with the {party}, whether discussion changes their mind and their wish to lead over time. Private, and never a rating.", where: "{Duel}, on each {crawler}" },
  { term: "{Raid} tree", means: "{Raid:a} drawn as decision points and branches that you build, check, lock and import or export.", where: "{Encounters}, {BossRoom:many}" },
  { term: "Decision point", means: "A diamond on the {Raid} tree where the {party} votes; each choice from it is a branch.", where: "{Raid} tree" },
  { term: "Branch", means: "One choice from a decision point and the line it follows.", where: "{Raid} tree" },
  { term: "{Merge}", means: "The closing card, a sequel every branch of {raid:a} reaches.", where: "{Raid} tree" },
  { term: "{Normal}", means: "The first-run version of every reaction.", where: "Live {Raid}" },
  { term: "{Heroic}", means: "The rerun version of every reaction.", where: "Live {Raid}" },
  { term: "Problem set", means: "{BossRoom:many} that share a work category and pressures.", where: "Thinking map" },
  { term: "Reason tags", means: "What a why line focuses on: customer, people, process, risk, speed, long term or evidence. Describes thinking, never judges it.", where: "Why lines" },
  { term: "Thinking map", means: "How {crawler:a}, or the {party}, reads situations in each Problem set. Private, never a score.", where: "{Duel}, on each {crawler}; {Party}" },
  { term: "{PartyRead}", means: "Totals for one played Session, with no names or why text.", where: "{BossRoom:many}" },
  { term: "{AnchorRoom}", means: "The one {Raid} {party:a} reruns each quarter.", where: "{BossRoom:many}" },
  { term: "{NextVignette}", means: "The next {Raid}, drafted from {partyRead:a} for your approval.", where: "{BossRoom:many}; {Duel} prep" },
  { term: "Focus mode", means: "The rest of the page fades so the open section stands out. A top-bar switch turns it off.", where: "Every page" },
  { term: "{Vote1Spread}", means: "Every {firstRead} at once, as counts with no names.", where: "Shared screen" },
  { term: "Speaking order", means: "Why lines in a random order, new on each move.", where: "Shared screen" },
  { term: "{PathsNotTaken}", means: "The reactions {raid:a} never met, walked in the review.", where: "After {raid:a}" },
  { term: "{TreePicture}", means: "The {Raid} tree drawn left to right, stacked below 900 px.", where: "{Raid} builder" },
  { term: "{LoadRisk}", means: "One {crawler} is Lead or Support across three or more kinds of work.", where: "{Matchup} and the gap map" },
];


/** The culture and values every principle sits on, as the company states them; none when its model has no Culture and values. */
export function ruleStack(): { game: string; original: string; items: string[]; where: string }[] {
  const stack = activeSkin().labels.ruleStack;
  const cv = COMPANY_MODEL.cultureAndValues;
  // The first Manager expectation is where the Manager models the culture (at Microsoft, Model).
  const first = COMPANY_MODEL.managerExpectations?.[0]?.label;
  const where = (rest: string) => (first ? `${first}, ${rest}` : capitalize(rest));
  return [
    ...(cv?.culture?.length ? [{ game: stack.culture.game, original: stack.culture.plain, items: cv.culture, where: where("and the decision check's lenses") }] : []),
    ...(cv?.values?.length ? [{ game: stack.values.game, original: stack.values.plain, items: cv.values, where: where("feedback and friction") }] : []),
  ];
}
