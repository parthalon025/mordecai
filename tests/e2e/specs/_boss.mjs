// Shared Boss Rooms vote fixtures for the boss-* specs, and what the Boss Rooms screens say in each Skin.
import { loadSkins } from "../../wording/skin-registry.mjs";

export const frameText = (page) => page.frame({ url: /\/v1\/dev\// }).evaluate(() => document.body.innerText);
export const VOTERS = ["avery.brooks", "priya.shah", "marcus.lee", "elena.ruiz", "jordan.park", "sam.okafor", "taylor.reed", "riley.chen"].map((x) => x + "@contoso.com");
export const V2 = [["Restorative", "Communication", "Command"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Deliberative", "Communication"], ["Command", "Communication", "Restorative"], ["Command", "Communication", "Strategic"], ["Empathy", "Strategic", "Restorative"], ["Empathy", "Communication", "Strategic"]];
export const V1 = V2.map((b, i) => (i === 0 ? ["Restorative", "Communication", "Strategic"] : i === 4 ? ["Empathy", "Communication", "Restorative"] : b));
export const MOSTS = ["A", "A", "A", "A", "B", "B", "C", "D"];
export const vote = (page, voter, picks, why, want, most) => page.evaluate(([v, p, w, wl, m]) => window.__e2e.vote(v, p, w, wl, m), [voter, picks, why, want, most]);

const { SKINS, PLAIN } = await loadSkins();

/**
 * What the Boss Rooms screens say, for the Skins written out here: literal sentences, an expectation independent of
 * the Skins' code (tests/e2e/boss-says.test.mjs checks that derivedSays gives the same). Any other registered Skin
 * gets derivedSays: no row needed. Everything else a spec looks for is the same in each Skin.
 */
export const SAYS = {
  dungeon: {
    bossRooms: "Boss Rooms", bossRoomsTab: "Boss Rooms (scenario voting)", raidsTab: "Raids (wargames)", battleKitTab: "Battle kit (meetings)", partyNav: "Party", handbook: "Player's handbook",
    raid: "Raid", noRaids: "No Raids in this pack yet.", addExample: "Add the example Raid", wholeParty: (n) => `the whole party (${n})`,
    openVote1: "Open vote 1", closeVote1: /Close vote 1/, openVote2: "Open vote 2",
    locked: (n, of) => `${n} of ${of} loadouts locked in`, oneDuplicate: /One loadout picked a strength twice/,
    presentingRoom: /Presenting mode is on for this Boss Room/, partyLoadout: "The party's loadout",
    matchup: "Matchup", matchupHidden: /Matchup \(private\): hidden while presenting/i, matchupPrivate: "Matchup · private to you",
    bestiary: "Bestiary · what the work calls on", calledUpon: /Called upon · Boss Rooms/, record: /Boss Rooms record/, duelPrep: /Duel prep \(1:1\)/,
    changedNone: /Changed their loadout after the discussion: 0 of 1/, changedAny: /Changed their loadout/,
    fromBossRooms: "From Boss Rooms", duelQuestion: /You changed your loadout after the discussion on "Down for three hours, renewal in four months"\. What moved you\?/,
    log: /Adventure log/,
    endOrMerge: /End the Raid early: go to the Merge|Go to the merge phase/, noEndYet: /End the Raid early|Go to the merge phase/, toMerge: "Go to the merge phase",
    noAnswers: 'No "Most like me" answers: the leader decides',
    moved: /Where the Party moved under pressure: toward/, pathTaken: "The path the party took", merge: "Merge", mergeRe: /Merge/,
    position: "Path", pathsNotTaken: "Paths not taken", closeRaid: "Close the Raid", vote1Spread: "Vote 1 spread: every first read, no names",
    partyRole: "Your party's role", formReady: "Your form is ready for Boss Rooms.",
    keptFirstRead: /kept their first read/, differently: /Where the party and the panel read it differently/, differentlySwitch: /where the party and the panel read it differently/i,
    raidTree: "Raid tree", saveRaidTree: "Save Raid tree", normal: (id) => `${id} Normal (first run)`, heroic: (id) => `${id} Heroic (reruns)`,
    mergeArrives: "Merge arrives as", mergeText: "Merge text", treePicture: "Raid tree picture", treeBranches: "Raid tree branches", mergeShared: "Merge (shared sequel)",
    partyRead: "Party read and next vignette", exportPartyRead: "Export party read", nextCategory: "Category for the next vignette",
    draftNext: "Draft next vignette", nextBrief: "The next vignette brief", anchor: /anchor room/, anchorDue: "The quarterly anchor room is due.",
    pasteNext: "Paste the next vignette", arrivedDraft: "arrived as a draft Raid", duelNext: /Next vignette for Avery:/,
  },
  plain: {
    bossRooms: "Work scenarios", bossRoomsTab: "Work scenarios", raidsTab: "Wargames", battleKitTab: "Meeting kit", partyNav: "Org", handbook: "Handbook",
    raid: "Wargame", noRaids: "No wargames in this pack yet.", addExample: "Add the example wargame", wholeParty: (n) => `the whole org (${n})`,
    openVote1: "Open first vote", closeVote1: /Close first vote/, openVote2: "Open second vote",
    locked: (n, of) => `${n} of ${of} top-3 votes locked in`, oneDuplicate: /One top-3 vote picked a strength twice/,
    presentingRoom: /Presenting mode is on for this work scenario/, partyLoadout: "The org's top-3 vote",
    matchup: "Role evidence", matchupHidden: /Role evidence \(private\): hidden while presenting/i, matchupPrivate: "Role evidence · private to you",
    bestiary: "Strengths demand · what the work calls on", calledUpon: /Called upon · Work scenarios/, record: /Scenario record/, duelPrep: /1:1 prep/,
    changedNone: /Changed their top-3 vote after the discussion: 0 of 1/, changedAny: /Changed their top-3 vote/,
    fromBossRooms: "From work scenarios", duelQuestion: /You changed your top-3 vote after the discussion on "Down for three hours, renewal in four months"\. What moved you\?/,
    log: /Activity log/,
    endOrMerge: /End the wargame early: go to the shared sequel|Go to the shared sequel phase/, noEndYet: /End the wargame early|Go to the shared sequel phase/, toMerge: "Go to the shared sequel phase",
    noAnswers: 'No "Most like me" answers: the leader decides',
    moved: /Where the org moved under pressure: toward/, pathTaken: "The path the org took", merge: "Shared sequel", mergeRe: /Shared sequel/,
    position: "Branch", pathsNotTaken: "Branches not taken", closeRaid: "Close the wargame", vote1Spread: "First-vote spread: every first take, no names",
    partyRole: "Your org's role", formReady: "Your form is ready for work scenarios.",
    keptFirstRead: /kept their first take/, differently: /Where the org and the panel read it differently/, differentlySwitch: /where the org and the panel read it differently/i,
    raidTree: "Wargame tree", saveRaidTree: "Save wargame tree", normal: (id) => `${id} Standard (first run)`, heroic: (id) => `${id} Harder (reruns)`,
    mergeArrives: "Shared sequel arrives as", mergeText: "Shared sequel text", treePicture: "Wargame tree diagram", treeBranches: "Wargame tree branches", mergeShared: "Shared sequel",
    partyRead: "Session totals and next scenario", exportPartyRead: "Export session totals", nextCategory: "Category for the next scenario",
    draftNext: "Draft next scenario", nextBrief: "The next scenario brief", anchor: /anchor scenario/, anchorDue: "The quarterly anchor scenario is due.",
    pasteNext: "Paste the next scenario", arrivedDraft: "arrived as a draft wargame", duelNext: /Next scenario for Avery:/,
  },
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * What the Boss Rooms screens say on a Skin, from its words and labels, put as the screens put them
 * (src/lib/skin.ts): `label` starts a label ("Boss Rooms"), `mid` is mid-sentence (a proper word keeps its
 * capitals: "loadout", "Raid"), `lower` is all lower case ("vote 1"), and `glossed` adds a gloss in
 * parentheses where the Skin's word isn't the plain one ("Boss Rooms (scenario voting)").
 */
export function derivedSays(skin) {
  const pick = (w, many) => (many ? w.many : w.one);
  const midOf = (w, many) => (w.proper ? pick(w, many) : pick(w, many).charAt(0).toLowerCase() + pick(w, many).slice(1));
  const label = (t, many = false) => pick(skin.words[t], many);
  const mid = (t, many = false) => midOf(skin.words[t], many);
  const lower = (t, many = false) => label(t, many).toLowerCase();
  const glossed = (t, text, gloss = midOf(PLAIN.words[t])) => (skin.words[t].one === PLAIN.words[t].one ? text : `${text} (${gloss})`);
  const re = (text, flags) => new RegExp(escape(text), flags);
  const either = (...texts) => new RegExp(texts.map(escape).join("|"));
  const sequel = `Go to the ${lower("merge")} phase`;
  return {
    bossRooms: label("bossRoom", true), bossRoomsTab: glossed("bossRoom", label("bossRoom", true), "scenario voting"), raidsTab: glossed("raid", label("raid", true), "wargames"),
    battleKitTab: glossed("battle", `${label("battle")} kit`, "meetings"), partyNav: label("party"), handbook: label("handbook"),
    raid: label("raid"), noRaids: `No ${mid("raid", true)} in this pack yet.`, addExample: `Add the example ${mid("raid")}`, wholeParty: (n) => `the whole ${mid("party")} (${n})`,
    openVote1: `Open ${lower("vote1")}`, closeVote1: re(`Close ${lower("vote1")}`), openVote2: `Open ${lower("vote2")}`,
    locked: (n, of) => `${n} of ${of} ${mid("loadout", true)} locked in`, oneDuplicate: re(`One ${mid("loadout")} picked a strength twice`),
    presentingRoom: re(`Presenting mode is on for this ${mid("bossRoom")}`), partyLoadout: `The ${mid("party")}'s ${mid("loadout")}`,
    matchup: label("matchup"), matchupHidden: re(`${label("matchup")} (private): hidden while presenting`, "i"), matchupPrivate: `${label("matchup")} · private to you`,
    bestiary: `${label("bestiary")} · what the work calls on`, calledUpon: re(`Called upon · ${label("bossRoom", true)}`), record: re(label("bossRoomsRecord")), duelPrep: re(glossed("duel", `${label("duel")} prep`)),
    changedNone: re(`Changed their ${mid("loadout")} after the discussion: 0 of 1`), changedAny: re(`Changed their ${mid("loadout")}`),
    fromBossRooms: `From ${mid("bossRoom", true)}`, duelQuestion: re(`You changed your ${mid("loadout")} after the discussion on "Down for three hours, renewal in four months". What moved you?`),
    log: re(label("adventureLog")),
    endOrMerge: either(`End the ${mid("raid")} early: go to the ${mid("merge")}`, sequel), noEndYet: either(`End the ${mid("raid")} early`, sequel), toMerge: sequel,
    noAnswers: 'No "Most like me" answers: the leader decides',
    moved: re(`${label("movedUnderPressure")}: toward`), pathTaken: `The path the ${mid("party")} took`, merge: label("merge"), mergeRe: re(label("merge")),
    position: skin.labels.branch, pathsNotTaken: label("pathsNotTaken"), closeRaid: `Close the ${mid("raid")}`, vote1Spread: `${label("vote1Spread")}: every ${mid("firstRead")}, no names`,
    partyRole: `Your ${mid("party")}'s role`, formReady: `Your form is ready for ${mid("bossRoom", true)}.`,
    keptFirstRead: re(`kept their ${mid("firstRead")}`), differently: re(`Where the ${mid("party")} and the ${mid("panel")} read it differently`), differentlySwitch: re(`where the ${mid("party")} and the ${mid("panel")} read it differently`, "i"),
    raidTree: `${label("raid")} tree`, saveRaidTree: `Save ${mid("raid")} tree`, normal: (id) => `${id} ${label("normal")} (first run)`, heroic: (id) => `${id} ${label("heroic")} (reruns)`,
    mergeArrives: `${label("merge")} arrives as`, mergeText: `${label("merge")} text`, treePicture: `${label("raid")} ${mid("treePicture")}`, treeBranches: `${label("raid")} tree branches`, mergeShared: glossed("merge", label("merge"), "shared sequel"),
    partyRead: `${label("partyRead")} and ${mid("nextVignette")}`, exportPartyRead: `Export ${mid("partyRead")}`, nextCategory: `Category for the ${mid("nextVignette")}`,
    draftNext: `Draft ${mid("nextVignette")}`, nextBrief: `The ${mid("nextVignette")} brief`, anchor: re(mid("anchorRoom")), anchorDue: `The quarterly ${mid("anchorRoom")} is due.`,
    pasteNext: `Paste the ${mid("nextVignette")}`, arrivedDraft: `arrived as a draft ${mid("raid")}`, duelNext: re(`${label("nextVignette")} for Avery:`),
  };
}

/** The table for the Skin this run is on (`skin` from the run's api): its row above, else one from its words. */
export const says = (skin) => SAYS[skin] ?? derivedSays(SKINS.find((s) => s.id === skin));

// The Boss Rooms specs run on every registered Skin (run.mjs: a spec that exports `skins` runs once per Skin).
export const skins = SKINS.map((s) => s.id);
