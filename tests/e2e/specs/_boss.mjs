// Shared Boss Rooms vote fixtures for the boss-* specs.
export const frameText = (page) => page.frame({ url: /\/v1\/dev\// }).evaluate(() => document.body.innerText);
export const VOTERS = ["avery.brooks", "priya.shah", "marcus.lee", "elena.ruiz", "jordan.park", "sam.okafor", "taylor.reed", "riley.chen"].map((x) => x + "@contoso.com");
export const V2 = [["Restorative", "Communication", "Command"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Deliberative", "Communication"], ["Command", "Communication", "Restorative"], ["Command", "Communication", "Strategic"], ["Empathy", "Strategic", "Restorative"], ["Empathy", "Communication", "Strategic"]];
export const V1 = V2.map((b, i) => (i === 0 ? ["Restorative", "Communication", "Strategic"] : i === 4 ? ["Empathy", "Communication", "Restorative"] : b));
export const MOSTS = ["A", "A", "A", "A", "B", "B", "C", "D"];
export const vote = (page, voter, picks, why, want, most) => page.evaluate(([v, p, w, wl, m]) => window.__e2e.vote(v, p, w, wl, m), [voter, picks, why, want, most]);

// The Boss Rooms specs run under both Skins (run.mjs: a spec that exports `skins` runs once per Skin).
export const skins = ["dungeon", "plain"];

/**
 * What the Boss Rooms screens say, per Skin: literal sentences, with the words from the Skin word lists
 * (src/lib/skins/dungeon.ts and plain-words.ts). Everything else a spec looks for is the same in both.
 */
const SAYS = {
  dungeon: {
    bossRooms: "Boss Rooms", bossRoomsTab: "Boss Rooms (scenario voting)", partyNav: "Party",
    openVote1: "Open vote 1", closeVote1: /Close vote 1/, openVote2: "Open vote 2",
    locked: (n, of) => `${n} of ${of} loadouts locked in`, oneDuplicate: /One loadout picked a strength twice/,
    presentingRoom: /Presenting mode is on for this Boss Room/, partyLoadout: "The party's loadout",
    matchup: "Matchup", matchupHidden: /Matchup \(private\): hidden while presenting/i, matchupPrivate: "Matchup · private to you",
    bestiary: "Bestiary · what the work calls on", calledUpon: /Called upon · Boss Rooms/, record: /Boss Rooms record/, duelPrep: /Duel prep \(1:1\)/,
    changedNone: /Changed their loadout after the discussion: 0 of 1/, changedAny: /Changed their loadout/,
    fromBossRooms: "From Boss Rooms", duelQuestion: /You changed your loadout after the discussion on "Down for three hours, renewal in four months"\. What moved you\?/,
    // The Crawler sheet's history is the Crawlers page's, not Boss Rooms': its Plain name isn't this ticket's.
    log: /Adventure log/,
    endOrMerge: /End the Raid early: go to the Merge|Go to the merge phase/, noEndYet: /End the Raid early|Go to the merge phase/, toMerge: "Go to the merge phase",
    moved: /Where the Party moved under pressure: toward/, pathTaken: "The path the party took", merge: "Merge", mergeRe: /Merge/,
    position: "Path", pathsNotTaken: "Paths not taken", closeRaid: "Close the Raid", vote1Spread: "Vote 1 spread: every first read, no names",
    partyRole: "Your party's role", formReady: "Your form is ready for Boss Rooms.",
    keptFirstRead: /kept their first read/, differently: /Where the party and the panel read it differently/, differentlySwitch: /where the party and the panel read it differently/i,
    raidTree: "Raid tree", saveRaidTree: "Save Raid tree", normal: (id) => `${id} Normal (first run)`, heroic: (id) => `${id} Heroic (reruns)`,
    mergeArrives: "Merge arrives as", mergeText: "Merge text", treePicture: "Raid tree picture", treeBranches: "Raid tree branches", mergeShared: "Merge (shared sequel)",
    partyRead: "Party read and next vignette", exportPartyRead: "Export Party read", nextCategory: "Category for the next vignette",
    draftNext: "Draft next vignette", nextBrief: "The next vignette brief", anchor: /anchor room/, anchorDue: "The quarterly anchor room is due.",
    pasteNext: "Paste the next vignette", arrivedDraft: "arrived as a draft Raid", duelNext: /Next vignette for Avery:/,
  },
  plain: {
    bossRooms: "Work scenarios", bossRoomsTab: "Work scenarios", partyNav: "Org",
    openVote1: "Open first vote", closeVote1: /Close first vote/, openVote2: "Open second vote",
    locked: (n, of) => `${n} of ${of} top-3 votes locked in`, oneDuplicate: /One top-3 vote picked a strength twice/,
    presentingRoom: /Presenting mode is on for this work scenario/, partyLoadout: "The org's top-3 vote",
    matchup: "Role evidence", matchupHidden: /Role evidence \(private\): hidden while presenting/i, matchupPrivate: "Role evidence · private to you",
    bestiary: "Strengths demand · what the work calls on", calledUpon: /Called upon · Work scenarios/, record: /Scenario record/, duelPrep: /1:1 prep/,
    changedNone: /Changed their top-3 vote after the discussion: 0 of 1/, changedAny: /Changed their top-3 vote/,
    fromBossRooms: "From work scenarios", duelQuestion: /You changed your top-3 vote after the discussion on "Down for three hours, renewal in four months"\. What moved you\?/,
    log: /Adventure log|Activity log/,
    endOrMerge: /End the wargame early: go to the shared sequel|Go to the shared sequel phase/, noEndYet: /End the wargame early|Go to the shared sequel phase/, toMerge: "Go to the shared sequel phase",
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
/** The table for the Skin this run is on (`skin` from the run's api). */
export const says = (skin) => SAYS[skin];
/** In a Plain run, a dungeon word on screen: the Dungeon names these screens use that Plain never shows. */
export const DUNGEON_ON_SCREEN = /\b(Boss Rooms?|Raids?|raids?|[Ll]oadouts?|[Vv]ote [12]|Bestiary|Matchups?|[Pp]arty|[Cc]rawlers?|Merge|Heroic|[Ff]irst read|[Ss]ettled view|Paths not taken|[Vv]ignettes?|[Aa]nchor room)\b/;
/** The first dungeon word in `t` with the text around it, for a failure message ("" when there is none). */
export const dungeonAt = (t) => { const m = t.match(DUNGEON_ON_SCREEN); return m ? t.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\n/g, " / ") : ""; };
