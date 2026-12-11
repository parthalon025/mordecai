// Boss Rooms copy, loot, the session state machine and the rulebook.
// Runs under every Skin.
import { BOSS_LINES, pickLine } from "@/lib/boss-voice";
import { readLoot } from "@/lib/loot-reader";
import { rulebookMarkdown } from "@/lib/rulebook";
import { glossary } from "@/lib/handbook-content";
import { RELEASES, APP_VERSION, compareVersions } from "@/lib/versions";
import { fill } from "@/lib/skin";
import { DATA_FILES, ENCOUNTER_TABS, FEATURES, TACTICS_TABS } from "@/lib/features";
import { newSession, goTo, revealNow, startCounter, chooseApproach, startMerge, windowFor, revealFor } from "@/lib/boss-session";
import { STARTER_ROOMS } from "@/lib/boss-content";
import { EXAMPLE_RAID_TITLE } from "@/lib/raid-store";
import { discussionPrompts } from "@/components/boss/reveal";
import { reveal } from "@/lib/boss-engine";
import { bossWeekItems, bossMoves, calledUponLines, guidingImpact } from "@/lib/boss-integrations";
import type { CountedLoadout, Room } from "@/lib/boss-types";
import { bySkin, leakedWord, UNDER_PLAIN } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const TEAM = /\b(team|teams|teammates?)\b/i;
const BAD = /undefined|NaN|\[object|null\b/;

// Announcer voice: the Skin's flourishes, so Plain has none.
ok(Object.keys(BOSS_LINES).length === bySkin({ dungeon: 9, plain: 0 }), `announcer moments in this Skin (${Object.keys(BOSS_LINES).length})`);
for (const [m, lines] of Object.entries(BOSS_LINES)) {
  ok(lines.length >= 2, `${m}: pool size`);
  for (const l of lines) {
    ok(!/\bask(s|ed|ing)?\b|\bquestions?\b/i.test(l), `${m}: no ask/question: ${l}`);
    ok(!TEAM.test(l), `${m}: no team: ${l}`);
    ok(/[.!?]$/.test(l) && l.length > 20, `${m}: sentence: ${l}`);
  }
  ok(new Set(Array.from({ length: 50 }, (_, i) => pickLine(m as keyof typeof BOSS_LINES, `seed${i}`))).size > 1, `${m}: varies`);
}
const allLines = Object.values(BOSS_LINES).flat().join(" ");
if (!UNDER_PLAIN()) ok(/Copilot|Teams|reply-all|calendar|mute|spreadsheet/i.test(allLines), "office and AI banter");

// Release, glossary, rulebook
const v160 = RELEASES.find((r) => r.version === "1.6.0")!;
ok(v160.name === bySkin({ dungeon: "Raid trees", plain: "Wargame trees" }) && v160.date === "2026-10-29" && RELEASES[RELEASES.indexOf(v160) + 1]?.version === "1.5.0", "release 1.6.0");
ok(bySkin({ dungeon: ["Raid tree", "Focus mode", "Thinking map", "Party read", "Tree picture"], plain: ["Wargame tree", "Focus mode", "Thinking map", "Session totals", "Tree diagram"] }).every((t) => v160.items.some((i) => i.title.includes(t) || i.text.includes(t))) && v160.items.length === 11, "1.6.0 items");
ok(!v160.items.some((i) => /\bteams?\b/i.test(i.title + i.text)), "1.6.0 wording");
// 1.7.0: the company file, its setup and the Copilot draft.
const v170 = RELEASES.find((r) => r.version === "1.7.0")!;
ok(v170.name === "Your company's model" && RELEASES[RELEASES.indexOf(v170) + 1] === v160, "release 1.7.0");
ok(["Company file", "Company setup", "Draft with Copilot"].every((t) => v170.items.some((i) => i.title === t)), "1.7.0 items: the company file, its setup and the Copilot draft");
ok(v170.items.filter((i) => i.title !== "Company setup").every((i) => i.to === "/company"), "the company file items point to its page");
ok(!v170.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.7.0 wording");
// 1.8.0: Skins, starting with Plain.
const v180 = RELEASES.find((r) => r.version === "1.8.0")!;
ok(v180.name === "Plain" && RELEASES[RELEASES.indexOf(v180) + 1] === v170, "release 1.8.0");
ok(v180.items.some((i) => i.title === "Skin picker" && i.to === "/"), "1.8.0 items: the Skin picker, on every page");
ok(!v180.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.8.0 wording");
// Released history doesn't change: 1.8.0's items as it shipped.
ok(
  v180.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    "Skin picker /; Your company's Skins /; Leadership and Tactics in Plain /tactics; Gestalt speaks your Skin /handbook; Work scenarios in Plain /encounters?tab=boss; Plain words on every page /handbook; A name of its own /handbook",
  `1.8.0 items as shipped (got ${v180.items.map((i) => i.title).join("; ")})`,
);
// 1.9.0: each Skin names the app its own way; Plain's name is Leader's Playbook.
const v190 = RELEASES.find((r) => r.version === "1.9.0")!;
ok(v190.name === "Plain's own name" && RELEASES[RELEASES.indexOf(v190) + 1] === v180, "release 1.9.0");
ok(v190.items.length === 1 && v190.items[0]!.title === "A name for each Skin" && v190.items[0]!.to === "/handbook", "1.9.0 items: a name for each Skin");
ok(!v190.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.9.0 wording");
// 1.10.0: a line at the top of every page says when a newer version is out.
const v1100 = RELEASES.find((r) => r.version === "1.10.0")!;
ok(v1100.name === "New version notice" && RELEASES[RELEASES.indexOf(v1100) + 1] === v190, "release 1.10.0");
ok(v1100.items.length === 1 && v1100.items[0]!.title === "New version notice" && v1100.items[0]!.to === "/", "1.10.0 items: the new version notice, on every page");
ok(!v1100.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.10.0 wording");
// 1.11.0: a company file can carry its own Skins.
const v1110 = RELEASES.find((r) => r.version === "1.11.0")!;
ok(v1110.name === "Your company's own Skins" && RELEASES[RELEASES.indexOf(v1110) + 1] === v1100, `release 1.11.0 (got ${v1110.name})`);
ok(v1110.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Company Skins /company; A logo and badge names for each Skin /company", `1.11.0 items: company Skins and the logo and badge names, on the company file screen (got ${v1110.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(!v1110.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.11.0 wording");
// 1.12.0: a Manager is told when a company Skin is left out.
const v1120 = RELEASES.find((r) => r.version === "1.12.0")!;
ok(v1120.name === "A notice when a Skin is left out" && RELEASES[RELEASES.indexOf(v1120) + 1] === v1110, `release 1.12.0 follows 1.11.0 (got ${v1120.name})`);
ok(v1120.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Left-out Skin notice /company", `1.12.0 items: the left-out Skin notice, on the company file screen (got ${v1120.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(!v1120.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.12.0 wording");
// 1.13.0: a clean Remove and the fixes ported from the v1.7.0 workspace (#57-#65).
const v1130 = RELEASES.find((r) => r.version === "1.13.0")!;
ok(v1130.name === "A clean Remove, and fixes that keep your data" && RELEASES[RELEASES.indexOf(v1130) + 1] === v1120, `release 1.13.0 follows 1.12.0 (got ${v1130.name})`);
ok(v1130.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Remove takes everything that names them /people; Clear leftovers /; Names stay out of Copilot /encounters; Fixes that keep your data /handbook", `1.13.0 items (got ${v1130.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(!v1130.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.13.0 wording");
// 1.13.1: the Windows installer and its Update icon no longer start PowerShell in a way Defender blocks.
const v1131 = RELEASES.find((r) => r.version === "1.13.1")!;
ok(v1131.name === "The Windows installer works again" && RELEASES[RELEASES.indexOf(v1131) + 1] === v1130, `release 1.13.1 follows 1.13.0 (got ${v1131.name})`);
ok(v1131.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Install and update on Windows /handbook", `1.13.1 items (got ${v1131.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(!v1131.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.13.1 wording");
// 1.13.2: installs on work computers whose package source holds new versions back, with the setup tool made for the app's SDK.
const v1132 = RELEASES.find((r) => r.version === "1.13.2")!;
ok(v1132.name === "The installer works on work computers again" && RELEASES[RELEASES.indexOf(v1132) + 1] === v1131, `release 1.13.2 follows 1.13.1 (got ${v1132.name})`);
ok(v1132.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Install on work computers /handbook", `1.13.2 items (got ${v1132.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(!v1132.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.13.2 wording");
// Released history doesn't change: 1.13.2 as it shipped, its name, summary and its one item's title, text and link as tagged
// ({product} is filled by the Skin in use, as the note is).
ok(
  v1132.name === "The installer works on work computers again" &&
    v1132.summary === "On work computers that get their downloads from the company's own package source, the installer no longer stops at \"Building the app\"." &&
    v1132.items.length === 1 &&
    v1132.items[0]!.title === "Install on work computers" &&
    v1132.items[0]!.text === fill("Many work computers download the parts an app is built from through the company's own package source, which holds new versions back for about a week. {product} 1.13.1 needed parts too new for it, so the installer stopped at \"Building the app\" and wrongly blamed the internet connection. It now uses parts those sources have and says in plain words when one holds a part back. Running the installer again after it stopped finishes the first install, with the question of who else can open {product}, and a copy set up before keeps its connections when it updates. Setup now asks you to sign in when you are signed out, and the Update icon finds your copy when your Windows user name has accents. Whoever set up {product}: download the one-file installer again from the install guide and double-click it.") &&
    v1132.items[0]!.to === "/handbook",
  "1.13.2 as shipped: name, summary and its item's title, text and link",
);
// 1.13.3: Copilot Studio is optional, and setup says what stopped it. Its first note must say what happens to a copy that has the
// connection already, since the installers keep it; its second names the three things a Manager meets: the save that stops,
// the setup tool's reason, and the fixed list of parts.
const v1133 = RELEASES.find((r) => r.version === "1.13.3")!;
ok(RELEASES[RELEASES.indexOf(v1133) + 1] === v1132, `release 1.13.3 follows 1.13.2 (got ${RELEASES[RELEASES.indexOf(v1133) + 1]?.version})`);
ok(v1133.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Gestalt is optional /handbook; Setup says what stopped it /handbook", `1.13.3 items (got ${v1133.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/already has the connection keeps it/.test(v1133.items[0]!.text) && /unless your organization has its own Gestalt/.test(v1133.summary), "1.13.3 says who gets Copilot Studio and that an existing connection stays");
ok(/put the agent in gestalt\.config\.json in the app folder and update again/.test(v1133.items[0]!.text), "1.13.3 tells a copy that pointed Ask Gestalt at its own agent by editing the app where to put it now");
ok(/last connector/.test(v1133.summary) && /an app platform your IT hasn't turned on/.test(v1133.items[1]!.text), "1.13.3 names the connector, not the step, and no jargon");
ok(/says what stopped it/.test(v1133.summary), "1.13.3's summary covers the stop messages as well as Gestalt");
ok(
  /Couldn't save your copy/.test(v1133.items[1]!.text) && /what the tool said/.test(v1133.items[1]!.text) && /fixed list of versions/.test(v1133.items[1]!.text),
  "1.13.3's second item: the save that stops, what the setup tool said, the fixed list of parts",
);
ok(!v1133.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.13.3 wording");
// 1.14.0: Crawlers picked in Entra ID and linked to who they are (#81), This week without the Manager and with a busy
// Crawler in one row (#67), Party insights from three Profiles (#72), deep links that land (#68), Duel prep on the private
// notes (#70), names in full (#74), every page named on wide screens (#73), wrapping tabs (#69) and local days (#71).
const v1140 = RELEASES.find((r) => r.version === "1.14.0")!;
ok(
  v1140.name === bySkin({ dungeon: "Names from Entra ID, and a This week about your party", plain: "Names from Entra ID, and a This week about your org" }) && RELEASES[RELEASES.indexOf(v1140) + 1] === v1133,
  `release 1.14.0 follows 1.13.3 (got ${v1140.name})`,
);
ok(
  v1140.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    bySkin({
      dungeon:
        "Names come from Entra ID /; Every crawler found the same way /people; This week leaves you out and gathers a busy crawler into one row /; Party insights wait for three profiles /; Links open at their section /; Duel prep (1:1) opens on your private notes /people; Names and sentences in full /; Every page named on wide screens /handbook; Tactics and Encounters tabs wrap on phones /tactics; Party read and the anchor room count from your own day /encounters?tab=boss",
      plain:
        "Names come from Entra ID /; Every person found the same way /people; This week leaves you out and gathers a busy person into one row /; Org insights wait for three profiles /; Links open at their section /; 1:1 prep opens on your private notes /people; Names and sentences in full /; Every page named on wide screens /handbook; Tactics and Group exercises tabs wrap on phones /tactics; Session totals and the anchor scenario count from your own day /encounters?tab=boss",
    }),
  `1.14.0 items (got ${v1140.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
ok(!v1140.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.14.0 wording");
// 1.14.1: setup no longer stops at sign-in on a computer set up for automated builds or deployment pipelines. The note says where
// that happens in a Manager's words (never the variable's name), that a stopped first install finishes when run again, and tells
// whoever set up the app to get the one-file installer again, as 1.13.2 and 1.13.3 did.
const v1141 = RELEASES.find((r) => r.version === "1.14.1")!;
ok(RELEASES[RELEASES.indexOf(v1141) + 1] === v1140, `release 1.14.1 follows 1.14.0 (got ${RELEASES[RELEASES.indexOf(v1141) + 1]?.version})`);
ok(v1141.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Sign in on any computer /handbook", `1.14.1 items (got ${v1141.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/automated builds or deployment pipelines/.test(v1141.summary) && /no longer stops at sign-in/.test(v1141.summary), "1.14.1's summary says where setup stopped, in plain words");
ok(/running it again finishes the install/.test(v1141.items[0]!.text) && /download the one-file installer again from the install guide/.test(v1141.items[0]!.text), "1.14.1 says a stopped install finishes when run again, and to get the installer again");
ok(!v1141.items.some((i) => /\bteams?\b|Microsoft|\bCI\b/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft|\bCI\b/i.test(v1141.name + v1141.summary), "1.14.1 wording");
// 1.14.3: photos for people who share a name (#89). The note must say who is helped (a linked Crawler, a person with no profile yet, the Manager at
// the top), why (the photo is asked for by their own Entra ID), and what a name with no Entra ID behind it still needs (exactly one person, exactly that name).
const v1143 = RELEASES.find((r) => r.version === "1.14.3")!;
ok(v1143.name === "Photos for people who share a name" && RELEASES[RELEASES.indexOf(v1143) + 1] === v1141, `release 1.14.3 follows 1.14.1 (got ${RELEASES[RELEASES.indexOf(v1143) + 1]?.version})`);
ok(v1143.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Photos for people who share a name /", `1.14.3 items (got ${v1143.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/share a name with someone else in Entra ID/.test(v1143.summary) && /someone else's photo/.test(v1143.summary), "1.14.3's summary says photos now show for people who share a name, and a near-miss no longer shows someone else's");
ok(/no profile yet/.test(v1143.items[0]!.text) && /in the top bar/.test(v1143.items[0]!.text) && /person's own Entra ID/.test(v1143.items[0]!.text), "1.14.3 names who is helped and why");
ok(/exactly one person in Entra ID has exactly that name/.test(v1143.items[0]!.text) && /initials/.test(v1143.items[0]!.text), "1.14.3 says what a name with no Entra ID behind it still needs");
ok(!v1143.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft/i.test(v1143.name + v1143.summary), "1.14.3 wording");
// 1.14.4 (#97 items 1 to 3): the Party's Loot card no longer counts good boxes for rooms as left out, and the newest boxes for
// rooms show in a long file. The note says what the Manager sees (the count, more than 200 boxes, the file's layout) and that
// {product} shows the newest 300 (it never trims Gestalt's file), and takes the Skin's words for the Party, the box and the Raid.
// It sits directly above 1.14.3 (#89). No 1.14.2 was published: 1.14.5 (#53, #66 and #80, PR #146) sits above this entry.
const v1144 = RELEASES.find((r) => r.version === "1.14.4")!;
ok(RELEASES[RELEASES.indexOf(v1144) + 1] === v1143, `release 1.14.4 follows 1.14.3 (got ${RELEASES[RELEASES.indexOf(v1144) + 1]?.version})`);
ok(v1144.items.map((i) => `${i.title} ${i.to}`).join("; ") === bySkin({ dungeon: "Loot boxes for your rooms read right /encounters?tab=boss#boss-library", plain: "Gestalt's suggestions for your rooms read right /encounters?tab=boss#boss-library" }), `1.14.4 items (got ${v1144.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/no longer counted as left out/.test(v1144.summary) && /newest ones show/.test(v1144.summary), "1.14.4's summary says the left-out count and the newest boxes");
ok(/more than 200/.test(v1144.items[0]!.text) && /still counted as left out/.test(v1144.items[0]!.text), "1.14.4 names the 200 that cut boxes and what is still counted");
ok(new RegExp(bySkin({ dungeon: "newest 300 loot boxes in all", plain: "newest 300 Gestalt's suggestions in all" })).test(v1144.items[0]!.text) && !/file keeps/.test(v1144.items[0]!.text), "1.14.4 says the app shows the newest 300 in the Skin's word, and never that the file keeps them");
ok(new RegExp(bySkin({ dungeon: "Raid inject lists", plain: "Wargame inject lists" })).test(v1144.items[0]!.text), "1.14.4 names the inject lists in the Skin's word for the Raid");
ok(bySkin({ dungeon: true, plain: !/\bbox/i.test(`${v1144.name} ${v1144.summary} ${v1144.items[0]!.title} ${v1144.items[0]!.text}`) }), "1.14.4 shows no box under the Plain Skin");
ok(!v1144.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft/i.test(v1144.name + v1144.summary), "1.14.4 wording");
// 1.15.0: a Raids tab on Encounters, and the example Raid added ready to run in one click (#77). It sits above 1.14.4; a 1.14
// patch that merges later may come between them, so the check is "above", not "directly above".
const v1150 = RELEASES.find((r) => r.version === "1.15.0");
ok(
  v1150?.name === bySkin({ dungeon: "A Raids tab, with an example Raid to run", plain: "A Wargames tab, with an example wargame to run" }) && RELEASES.indexOf(v1150) < RELEASES.indexOf(v1144),
  `release 1.15.0 sits above 1.14.4 (got ${v1150?.name}, at ${RELEASES.indexOf(v1150!)})`,
);
ok(
  v1150?.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    bySkin({ dungeon: "Raids tab /encounters?tab=raids; The example Raid /encounters?tab=raids", plain: "Wargames tab /encounters?tab=raids; The example wargame /encounters?tab=raids" }),
  `1.15.0 items lead to the Raids tab (got ${v1150?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
ok(!!v1150 && /one click/i.test(v1150.items[1]!.text) && /never adds a second/.test(v1150.items[1]!.text) && /check and lock it in the Room library/.test(v1150.items[1]!.text), "1.15.0 says the example takes one click, never adds a second copy, and when to check and lock it");
// The note names the example by the title the app reads from its copy (raid-example.json), so a retitle shows here.
ok(!!v1150 && v1150.items[1]!.text.includes(`"${EXAMPLE_RAID_TITLE}"`), `1.15.0 names the example by its title, "${EXAMPLE_RAID_TITLE}"`);
ok(!!v1150 && !v1150.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.15.0 wording");
// 1.14.5: a Raid decision point with no "Most like me" answers lets the Manager choose (#66), and Remove replaces a leaver's
// name with "[person]" in why lines other Crawlers wrote (#80, ADR 0018).
const v1145 = RELEASES.find((r) => r.version === "1.14.5")!;
ok(RELEASES[RELEASES.indexOf(v1145) + 1] === v1144, `release 1.14.5 follows 1.14.4 (got ${RELEASES[RELEASES.indexOf(v1145) + 1]?.version})`);
ok(
  v1145.items.map((i) => `${i.title} ${i.to}`).join("; ") === 'Choose when nobody answers "Most like me" /encounters?tab=boss; Remove takes their name out of why lines others wrote /people',
  `1.14.5 items (got ${v1145.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
ok(
  /you choose the option yourself, from all four/.test(v1145.items[0]!.text) && /the only way on was to delete the/.test(v1145.items[0]!.text) &&
    v1145.items[0]!.text.includes(bySkin({ dungeon: "opens the Merge", plain: "opens the shared sequel" })),
  `1.14.5's first item: you choose from all four, what the choice plays, and that delete was the only way on (got ${v1145.items[0]!.text})`,
);
ok(!/\bleader/i.test(v1145.name + v1145.summary + v1145.items[0]!.text), "1.14.5 never calls the Manager the leader");
ok(
  v1145.items[1]!.text.includes('"[person]" in place of their name') &&
    bySkin({ dungeon: /a why line another crawler wrote that names them keeps its words/, plain: /a why line another person wrote that names them keeps its words/ }).test(v1145.items[1]!.text),
  `1.14.5's second item: other Crawlers' why lines keep their words with "[person]" (got ${v1145.items[1]!.text})`,
);
ok(!v1145.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)), "1.14.5 wording");
// 1.15.1 (#148, #97 item 5): Remove finds a leaver's name anywhere in a Loot box's words, not only in who it is about (ADR 0013). The
// note says what stayed before (a box for the whole Party or a room that named them in its words), what goes now, that Clear leftovers
// does the same, and that a first name a Crawler who stays also has is not enough.
const v1151 = RELEASES.find((r) => r.version === "1.15.1")!;
ok(!!v1151 && RELEASES[RELEASES.indexOf(v1151) + 1] === v1150, `release 1.15.1 follows 1.15.0 (got ${RELEASES[RELEASES.indexOf(v1151) + 1]?.version})`);
ok(v1151?.items.map((i) => `${i.title} ${i.to}`).join("; ") === bySkin({ dungeon: "Remove deletes loot boxes that name them in their words /people", plain: "Remove deletes Gestalt's suggestions that name them in their words /people" }), `1.15.1 items (got ${v1151?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/for the whole/.test(v1151?.items[0]?.text ?? "") && /or for a room/.test(v1151?.items[0]?.text ?? "") && /Clear leftovers does the same/.test(v1151?.items[0]?.text ?? ""), "1.15.1 says what stayed before and that Clear leftovers does the same");
ok(/first name that another \w+ who stays also has is not enough; the full name is/.test(v1151?.items[0]?.text ?? ""), "1.15.1 says a shared first name is not enough");
ok(!(v1151?.items ?? []).some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft/i.test((v1151?.name ?? "") + (v1151?.summary ?? "")), "1.15.1 wording");
// 1.15.2 (#97 item 4): a room draft from Gestalt is claimed when its room is saved, not when it is opened. The note says what was lost
// before (Cancel, another room, leaving the page), that a failed save leaves both, that a claim that failed after the save is finished
// by opening the box again with no second copy, and that the editor shows the room opened last.
const v1152 = RELEASES.find((r) => r.version === "1.15.2")!;
ok(!!v1152 && RELEASES[RELEASES.indexOf(v1152) + 1] === v1151, `release 1.15.2 follows 1.15.1 (got ${RELEASES[RELEASES.indexOf(v1152) + 1]?.version})`);
ok(v1152?.items.map((i) => `${i.title} ${i.to}`).join("; ") === "A room draft is claimed when you save the room /encounters?tab=boss", `1.15.2 items (got ${v1152?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/Cancel/.test(v1152?.items[0]?.text ?? "") && /without opening a second copy/.test(v1152?.items[0]?.text ?? "") && /whichever room you opened last/.test(v1152?.items[0]?.text ?? ""), "1.15.2 says what was lost, the second copy and the editor's room");
ok(v1152?.name === bySkin({ dungeon: "A room draft stays in loot boxes until you save the room", plain: "A room draft stays in Gestalt's suggestions until you save the room" }), `1.15.2 name in each Skin's words (got ${v1152?.name})`);
ok(!(v1152?.items ?? []).some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft/i.test((v1152?.name ?? "") + (v1152?.summary ?? "")), "1.15.2 wording");
// Plain's word for a loot box is a possessive ("Gestalt's suggestion"): no article or possessive goes in front of it.
ok(!/(\bthe|\ba|'s) Gestalt's/.test(v1152?.items[0]?.text ?? ""), `1.15.2 item text reads right in each Skin (got ${v1152?.items[0]?.text})`);
// 1.15.3: on a computer whose PowerShell runs only signed scripts (#143), setup finishes in the black window instead of stopping
// at PowerShell's refusal. The note says where in a Manager's words (never the policy's name), what is the same and what isn't
// set up there, and tells whoever was stopped to get the newest copy and double-click again.
const v1153 = RELEASES.find((r) => r.version === "1.15.3")!;
ok(!!v1153 && RELEASES[RELEASES.indexOf(v1153) + 1] === v1152, `release 1.15.3 follows 1.15.2 (got ${RELEASES[RELEASES.indexOf(v1153) + 1]?.version})`);
ok(
  v1153?.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    "Set up where only signed scripts run /handbook; The installer says when the zip isn't extracted /handbook; Update with the one-file installer in your app folder /handbook",
  `1.15.3 items (got ${v1153?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
// The installer double-clicked inside the zip says how to extract it, in the words Windows uses; the one-file installer in the app
// folder runs from a copy of itself, and an older one double-clicked there finishes the update.
ok(/right-click the zip, choose Extract All, then double-click the installer in the new folder/.test(v1153?.items[1]?.text ?? ""), "1.15.3 says how to extract the zip, as the installer does");
ok(/runs from a copy of itself/.test(v1153?.items[2]?.text ?? "") && /older copy double-clicked in the app folder carries the update through/.test(v1153?.items[2]?.text ?? ""), "1.15.3 says the app folder's one-file installer runs from a copy and an older one finishes the update");
ok(/runs only signed PowerShell scripts/.test(v1153?.summary ?? "") && /finishes in the black window/.test(v1153?.summary ?? ""), "1.15.3's summary says where setup stopped and how it finishes now, in plain words");
ok(
  /same questions/.test(v1153?.items[0]?.text ?? "") && /weekly check for new versions isn't set up/.test(v1153?.items[0]?.text ?? "") && /double-click it again/.test(v1153?.items[0]?.text ?? ""),
  "1.15.3 says the questions are the same, the weekly check isn't set up there, and a stopped install finishes when run again",
);
ok(!!v1153 && !v1153.items.some((i) => /\bteams?\b|Microsoft|AllSigned|RemoteSigned|execution policy/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft|AllSigned|RemoteSigned|execution policy/i.test(v1153.name + v1153.summary), "1.15.3 wording");
// 1.15.4: setup's upload (#214) says first that Git may ask for a sign-in in Git Credential Manager's window, and a stop at the
// upload says why and whose move it is. The note names the window as the Manager sees it, says a screenshot is safe to send and
// that running setup again picks up where it stopped, and never tells anyone to force an upload.
const v1154 = RELEASES.find((r) => r.version === "1.15.4")!;
ok(!!v1154 && RELEASES[RELEASES.indexOf(v1154) + 1] === v1153, `release 1.15.4 follows 1.15.3 (got ${RELEASES[RELEASES.indexOf(v1154) + 1]?.version})`);
ok(v1154?.items.map((i) => `${i.title} ${i.to}`).join("; ") === "Know what the upload asks, and why it stopped /handbook", `1.15.4 items (got ${v1154?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/sign in once more/.test(v1154?.summary ?? "") && /says why/.test(v1154?.summary ?? ""), "1.15.4's summary says setup warns about the second sign-in and says why an upload stopped");
ok(
  ["Git Credential Manager", "leave the window open", "whose move it is", "safe to send", "picks up where it stopped"].every((w) => (v1154?.items[0]?.text ?? "").includes(w)),
  "1.15.4 names the window, asks to leave it open, says whose move a stop is, that a screenshot is safe to send and that setup picks up where it stopped",
);
ok(!!v1154 && !v1154.items.some((i) => /\bteams?\b|Microsoft|\bforc(e|ing)\b/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft|\bforc(e|ing)\b/i.test(v1154.name + v1154.summary), "1.15.4 wording");
// 1.15.5: the installer fixes from the failure hunt (#274) that are in, grouped by what a Manager notices: Node.js and Git without an
// administrator, Git Credential Manager before sign-in, company networks (certificates and proxies), the stops' words, the icons and
// the weekly check, and sharing. The note never names the product, Microsoft or a policy's name, and never tells anyone to turn a
// security check off.
const v1155 = RELEASES.find((r) => r.version === "1.15.5")!;
ok(!!v1155 && RELEASES[RELEASES.indexOf(v1155) + 1] === v1154, `release 1.15.5 follows 1.15.4 (got ${RELEASES[RELEASES.indexOf(v1155) + 1]?.version})`);
ok(
  v1155?.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    "Get Node.js and Git without an administrator /handbook; Sign in with Git Credential Manager ready /handbook; Set up on company networks /handbook; Stops say why, in plain words /handbook; Icons and the weekly check, each on its own /handbook; Sharing says who can open it /handbook",
  `1.15.5 items (got ${v1155?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
ok(/without an administrator/.test(v1155?.summary ?? "") && /whose move it is/.test(v1155?.summary ?? ""), "1.15.5's summary says setup needs no administrator and that a stop says whose move it is");
ok(
  /nodejs\.org/.test(v1155?.items[0]?.text ?? "") && /before it runs anything/.test(v1155?.items[0]?.text ?? "") && /Uninstall removes that copy/.test(v1155?.items[0]?.text ?? ""),
  "1.15.5 says where Node.js comes from, that it is checked before it runs, and that Uninstall removes it",
);
ok(/before you sign in/.test(v1155?.items[1]?.text ?? "") && /macOS 14/.test(v1155?.items[1]?.text ?? ""), "1.15.5 says Git Credential Manager is checked before sign-in, and names the Mac's floor");
ok(/certificates/.test(v1155?.items[2]?.text ?? "") && /proxy/.test(v1155?.items[2]?.text ?? "") && /never turns off a security check/.test(v1155?.items[2]?.text ?? ""), "1.15.5 names certificates and the proxy, and says no security check is turned off");
ok(/no Run anyway button/.test(v1155?.items[3]?.text ?? "") && /data policy block/.test(v1155?.items[3]?.text ?? "") && /user folder, not Documents/.test(v1155?.items[3]?.text ?? ""), "1.15.5's stops item covers the blocked double-click, the data policy block and the zip steps' folder");
ok(/each on its own/.test(v1155?.items[4]?.text ?? "") && /download mark/.test(v1155?.items[4]?.text ?? ""), "1.15.5's icons item says each part is made on its own and the download mark is gone");
ok(/who can open the link/.test(v1155?.items[5]?.text ?? ""), "1.15.5 says the closing words say who can open the link");
ok(
  !!v1155 &&
    !v1155.items.some((i) => /\bteams?\b|Microsoft|Smart App Control|AppLocker|Copilot|\b(turn|switch)(ing)? (it |them )?off\b|\bdisabl/i.test(i.title + i.text)) &&
    !/\bteams?\b|Microsoft|Copilot/i.test(v1155.name + v1155.summary),
  "1.15.5 wording",
);
// 1.15.6: the second part of the failure hunt's installer fixes (#274), grouped by what a Manager notices: the sign-in (the account
// question, the time limit, the stops that name the account), company networks (the proxy retries), the stops' words (npm's own
// words, the way back in) and sharing. The note never names the product or Microsoft, and never shows a proxy's address.
const v1156 = RELEASES.find((r) => r.version === "1.15.6")!;
ok(!!v1156 && RELEASES[RELEASES.indexOf(v1156) + 1] === v1155, `release 1.15.6 follows 1.15.5 (got ${RELEASES[RELEASES.indexOf(v1156) + 1]?.version})`);
ok(
  v1156?.items.map((i) => `${i.title} ${i.to}`).join("; ") ===
    "Sign in with the right account /handbook; Set up on more company networks /handbook; Stops say what happened and how to start again /handbook; Sharing says only what was made /handbook",
  `1.15.6 items (got ${v1156?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`,
);
ok(/already signed in to/.test(v1156?.summary ?? "") && /proxy/.test(v1156?.summary ?? "") && /whose move it is/.test(v1156?.summary ?? ""), "1.15.6's summary names the account question, the proxy and whose move a stop is");
ok(
  /continue as that account or use a different one/.test(v1156?.items[0]?.text ?? "") && /10 minutes/.test(v1156?.items[0]?.text ?? "") && /names the account setup used/.test(v1156?.items[0]?.text ?? ""),
  "1.15.6 says setup asks which account, ends a sign-in after 10 minutes and names the account in its stops",
);
ok(/try once more through your computer's proxy/.test(v1156?.items[1]?.text ?? "") && /without showing its address/.test(v1156?.items[1]?.text ?? ""), "1.15.6 says setup retries through the proxy and never shows its address");
ok(/what npm reported/.test(v1156?.items[2]?.text ?? "") && /the way you started it/.test(v1156?.items[2]?.text ?? ""), "1.15.6 says the npm stop quotes npm and every stop says how to start again");
ok(/counts only when one was made/.test(v1156?.items[3]?.text ?? "") && /who can open the link/.test(v1156?.items[3]?.text ?? ""), "1.15.6 says a link counts only when made and the Mac names who can open it");
ok(
  !!v1156 && !v1156.items.some((i) => /\bteams?\b|Microsoft|Copilot|AADSTS|Conditional Access/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft|Copilot/i.test(v1156.name + v1156.summary),
  "1.15.6 wording",
);
const v1157 = RELEASES.find((r) => r.version === "1.15.7")!;
ok(!!v1157 && RELEASES[RELEASES.indexOf(v1157) + 1] === v1156, `release 1.15.7 follows 1.15.6 (got ${RELEASES[RELEASES.indexOf(v1157) + 1]?.version})`);
ok(v1157?.items.map((i) => `${i.title} ${i.to}`).join("; ") === "The first upload goes through /handbook", `1.15.7 items (got ${v1157?.items.map((i) => `${i.title} ${i.to}`).join("; ")})`);
ok(/starting commit/.test(v1157?.summary ?? ""), "1.15.7's summary names the starting commit");
ok(
  /puts your copy on top of it and uploads once more/.test(v1157?.items[0]?.text ?? "") && /nothing already there is replaced/.test(v1157?.items[0]?.text ?? "") && /still stops setup/.test(v1157?.items[0]?.text ?? ""),
  "1.15.7 says setup joins the starting commit, replaces nothing and still stops for any other change",
);
ok(
  !!v1157 && !v1157.items.some((i) => /\bteams?\b|Microsoft|Copilot|\bforc(e|ing)\b/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft|Copilot/i.test(v1157.name + v1157.summary),
  "1.15.7 wording",
);
// Whatever the newest release is: it is the app's version, versions strictly descend, and its wording is clean.
// A new release needs no edit here; it adds its own content block above (see the header of src/lib/versions.ts).
ok(APP_VERSION === RELEASES[0]!.version, `the app's version is the newest release's (got ${APP_VERSION}, ${RELEASES[0]!.version})`);
ok(RELEASES.every((r, k) => k === 0 || compareVersions(RELEASES[k - 1]!.version, r.version) > 0), "release versions strictly descend by semantic version");
ok(!RELEASES[0]!.items.some((i) => /\bteams?\b|Microsoft/i.test(i.title + i.text)) && !/\bteams?\b|Microsoft/i.test(RELEASES[0]!.name + RELEASES[0]!.summary), `the newest release (${RELEASES[0]!.version}) wording`);
ok(bySkin({ dungeon: ["Raid tree", "Anchor room", "Paths not taken", "Focus mode", "Speaking order"], plain: ["Wargame tree", "Anchor scenario", "Branches not taken", "Focus mode", "Speaking order"] }).every((t) => glossary().some((g) => g.term === t)), "1.6.0 glossary");
const bossTerms = bySkin({
  dungeon: ["Boss Room", "Loadout", "Bestiary", "Gap map", "Matchup", "Approach round", "Reference", "Raid", "Red Cell", "Presenting mode", "Developed cover", "Contested", "Load risk"],
  plain: ["Work scenario", "Top-3 vote", "Strengths demand", "Gap map", "Role evidence", "Approach vote", "Reference", "Wargame", "Red Cell", "Presenting mode", "Developed cover", "Contested", "Overload risk"],
});
for (const t of bossTerms) ok(glossary().some((g) => g.term === t), `glossary: ${t}`);
const raidEntry = glossary().find((g) => g.term === bySkin({ dungeon: "Raid", plain: "Wargame" }));
ok(!!raidEntry?.where.includes(bySkin({ dungeon: "Encounters · Raids tab", plain: "Group exercises · Wargames tab" })), `the handbook's Raid entry names the Raids tab (${raidEntry?.where})`);
ok(ENCOUNTER_TABS.some((t) => t.id === "boss") && ENCOUNTER_TABS.some((t) => t.id === "meeting") && !TACTICS_TABS.some((t) => t.id === "boss" || t.id === "meeting"), "encounters tabs");
const encounters = bySkin({ dungeon: "Encounters", plain: "Group exercises" });
ok(FEATURES.some((f) => f.page === encounters), "features entry");
const rb = rulebookMarkdown();
// Encounters names its three tabs, each glossed only where the Skin's word isn't the plain one.
ok(
  rb.includes(bySkin({ dungeon: "Party exercises: Boss Rooms (scenario voting), Raids (wargames) and the Battle kit (meetings).", plain: "Org exercises: Work scenarios, Wargames and the Meeting kit." })),
  "the rulebook's Encounters entry names the three tabs",
);
ok(rb.includes(bySkin({ dungeon: "\n- Raids (wargames): Every Raid", plain: "\n- Wargames: Every wargame" })), "the rulebook has a line for the Raids tab");
ok(rb.includes(bySkin({ dungeon: "\n- Battle kit (meetings): Battle (meeting) exercises", plain: "\n- Meeting kit: Meeting exercises" })), "the rulebook's Battle kit line still names the Battle kit");
ok(!/\bwargames? \(wargames\)/i.test(rb), "the rulebook never reads \"(wargames)\" after the plain word");
const encountersEntry = rb.slice(rb.indexOf(`### ${encounters} (/encounters)`), rb.indexOf("\n### ", rb.indexOf(`### ${encounters} (/encounters)`) + 1));
ok(encountersEntry.length > 100 && !/\b(Work scenarios|Meeting kit) \((scenario voting|meetings)\)/.test(encountersEntry), "the Encounters entry glosses no tab whose name is already the plain word");
ok(["mordecai.raid/1", "mordecai.partyread/1", "mordecai.importerrors/1", "Gestalt never opens boss-sessions.json", "How sure are you?", "long term"].every((x) => rb.includes(x)), "1.6.0 rulebook");
for (const f of ["boss-rooms.json", "boss-sessions.json", "boss-rooms-totals.json"]) ok(rb.includes(f) && DATA_FILES.some((d) => d.name === f), `rulebook file ${f}`);
ok(DATA_FILES.find((d) => d.name === "boss-sessions.json")?.gestalt === "never", "sessions never for Gestalt");
for (const k of ["room-draft", "reference-draft", "inject-list", "room-review"]) ok(rb.includes(k), `rulebook loot ${k}`);
ok(rb.includes("Images of CliftonStrengths reports") && /never invent a rank/i.test(rb), "rulebook image section");
ok(!BAD.test(rb), "rulebook has no undefined values");
const ui = [...glossary().map((g) => g.means), ...v160.items.map((i) => i.text), v160.summary, ...RELEASES[0].items.map((i) => i.text), RELEASES[0].summary, ...FEATURES.find((f) => f.page === encounters)!.parts].join(" ");
ok(!TEAM.test(ui), "new copy never says team");
// The classes are the Skin's flourishes, read when the rulebook is written: Plain's names none.
ok(rb.includes("- Wizard: Strategic Thinking") === !UNDER_PLAIN(), "rulebook classes follow the Skin");
ok(!leakedWord(ui), `the Boss Rooms copy holds no other Skin's word (${leakedWord(ui)})`);

// Loot parsing: untrusted, capped, never names a crawler
const raw = { boxes: [
  { id: "b1", kind: "room-draft", room: "", title: "Draft", payload: { title: "T", category: "nope", pressures: ["time", "bogus"], happening: "x ".repeat(2000), approaches: [{ text: "a", domain: "Executing" }, { text: "b" }, { text: "c" }, { text: "d" }] } },
  { id: "b2", kind: "reference-draft", room: "r1", payload: { top: [{ theme: "Achiever (Executing)", reason: "r" }, { theme: "woo", reason: "r" }, { theme: "Focus", reason: "r" }] } },
  { id: "b3", kind: "reference-draft", room: "r1", payload: { top: [{ theme: "Achiever" }, { theme: "Achiever" }, { theme: "Focus" }] } },
  { id: "b4", kind: "room-review", room: "r1", payload: { rules: [{ rule: "No right answer", pass: true, note: "ok" }, { rule: "One strength", pass: false, note: "Priya Shah would" }] } },
  { id: "b5", kind: "inject-list", room: "r1", payload: { reactions: [{ approaches: ["A", "B"], likely: { inject: "x", source: "s", presses: "Influencing" }, dangerous: { inject: "y" } }] } },
  { id: "b6", kind: "duel", room: "r1" },
  "junk",
] };
const read = readLoot(raw, [{ name: "Priya Shah", themes: [], dominantDomains: [], consentDate: "" }], "2026-10-27");
const parsed = read.boss;
ok(parsed.length === 3, `parsed boss loot ${parsed.map((p) => p.id)}`);
ok(read.skipped === 4 && read.boxes.length === 0, `the entries that fail their checks are counted, the good ones are not: ${read.skipped}`);
const d = parsed.find((p) => p.id === "b1")!;
ok(d.draft!.happening.length <= 1200 && d.draft!.category === "customer-escalation" && d.draft!.pressures.join() === "time", "draft capped and cleaned");
ok(parsed.find((p) => p.id === "b2")!.reference!.points.Woo === 2, "reference points 3/2/1");
ok(!parsed.some((p) => p.id === "b4"), "box naming a crawler left out");
ok(parsed.find((p) => p.id === "b5")!.raid!.map!.C === "r1", "inject map");

// Session state machine
const room = STARTER_ROOMS.find((r) => r.key === "starter:customer-success:outage-renewal")! as Room;
let s = newSession({ room, group: { key: "", name: "Party", members: ["A"] }, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }, cursor: 5, sessionCount: 3, source: "forms", today: "2026-10-27" });
ok(s.startRef === 5 && s.cursor === 5 && s.status === "draft" && s.approachOrder.length === 4, "new session");
s = goTo(s, "read", "2026-10-27T15:00:00Z");
s = goTo(s, "vote1", "2026-10-27T15:02:00Z");
ok(s.windows.length === 1 && !s.windows[0].close, "vote 1 opens a window");
s = goTo(s, "roundrobin", "2026-10-27T15:03:00Z");
ok(!!s.windows[0].close, "next step closes the window");
s = goTo(goTo(s, "discussion", "2026-10-27T15:08:00Z"), "vote2", "2026-10-27T15:13:00Z");
s = revealNow(s, "2026-10-27T15:14:00Z");
ok(s.status === "revealed" && s.revealedAt === "2026-10-27T15:14:00Z" && s.windows.every((w) => w.close), "reveal closes everything");
const lo = (w: string, picks: string[], most: "A" | "B" | "C" | "D"): CountedLoadout => ({ window: w, voter: Math.random() + "", picks: picks as [string, string, string], want: null, most, least: null, ref: "1", submitted: "", flags: { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false } });
s = { ...s, loadouts: [lo(windowFor(s, "vote2")!.id, ["Woo", "Focus", "Relator"], "A")] };
const rv = revealFor(s, "main");
ok(rv.votes === 1 && rv.top[0].theme === "Woo", "revealFor main");
ok(discussionPrompts(rv).every((p) => !TEAM.test(p) && !BAD.test(p)), "prompts clean");
// Raid: a Session started on a v1.5.0 plan, before Raid trees, still plays it
const raidRoom = { ...room, type: "raid", raid: { map: { A: "r1", B: "r2", C: "r3", D: "r3" }, reactions: ["r1", "r2", "r3"].map((id) => ({ id, likely: { inject: `${id} likely`, source: "Email", presses: "Relationship Building" as const }, dangerous: { inject: `${id} danger`, source: "Call", presses: "Influencing" as const } })), counterOptions: room.approaches, contingency: [], merge: "Meet", locked: true } } as Room;
let r = newSession({ room: raidRoom, group: { key: "", name: "Party", members: [] }, settings: s.settings, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-27" });
ok(r.currentMove === "action" && r.moves[0].type === "action", "raid starts with action");
r = revealNow(goTo(goTo(r, "vote1"), "vote2"));
r = startCounter(chooseApproach(r, "B", false), false);
ok(r.currentMove === "counter-1" && r.moves[1].reaction === "r2" && r.moves[1].version === "normal" && r.status === "read" && r.revealedAt === "", "counter uses the Normal version first");
r = revealNow(goTo(goTo(r, "vote1"), "vote2"));
const r2 = startCounter(chooseApproach(r, "C", false), true);
ok(r2.currentMove === "counter-2" && r2.moves[2].version === "heroic", "turn 2 uses the Heroic version");
const m = startMerge(r, true);
ok(m.status === "merge" && m.endedEarly, "merge and ended early");

// Integrations
const empty = reveal([], []);
ok(empty.top.length === 0, "empty reveal");
ok(bossWeekItems([], [], [], [], "2026-10-27", () => true).length === 0, "no items without sessions");
const mv = bossMoves([{ ...s, decisions: [{ name: "Ama Mensah", role: "lead", date: "2026-10-27" }] }], [], () => true);
ok(mv.model.some((x) => x.includes("Ama")) && !TEAM.test(mv.model.join(" ")), "lead becomes a Model move");
ok(calledUponLines({ picked: ["Woo"], mentor: [], led: ["customer-escalation"] }).every((l) => !BAD.test(l)), "called upon lines");
ok(guidingImpact("G", [{ person: "L1", partner: "G", leadTheme: "Woo", goal: "x" } as never, { person: "L2", partner: "G", leadTheme: "Woo", goal: "y" } as never], ["Woo"])?.circle === "assist", "mentoring is always Assist");

console.log(`${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
