// Version numbers for Mordecai: MAJOR.MINOR.PATCH.
//   MAJOR: a new way of working that changes how the app is organized.
//   MINOR: new features. Every minor release lists them in RELEASES.
//   PATCH: fixes and polish, with no new features to announce.
// To ship something new, a release needs two things and no other edit:
//   1. Its entry at the top of RELEASES (the first entry is the current version: the installers
//      and the e2e harness read the first version entry in this file). APP_VERSION, What's new,
//      the nav "New" tags, the handbook's version history and Gestalt's rulebook follow from it.
//   2. A content block for it in tests/gen/boss-copy.ts, which finds it by version and checks its
//      name, items, where they lead and the release before it. The checks on the newest release
//      (it is APP_VERSION, versions strictly descend, its wording, its Skin words) and the e2e
//      take the version from this file, so no older test is edited.
// Release text is written once with term placeholders ({crawler}, {duel:plain}, {product} for the
// app's name) that the Skin in use fills in. It never names the product or Microsoft itself; the
// wording check (tests/wording) fails on it.

import { TEAMING } from "@/lib/coaching";
import { COMPANY_MODEL, circleShortNames, circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { follow } from "@/lib/follow";
import { expectationsFrame } from "@/lib/leadership";
import { PATHS, campaignName } from "@/lib/paths";
import { principlesInWords } from "@/lib/practices";
import { activeSkin, fillAll, isPlainWord, word } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { countWord, listOf, capitalize } from "@/lib/text";
import { daysBetween } from "@/lib/day";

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

/** Newest first, as written, with placeholders. */
const RELEASE_TEXT: Release[] = [
  {
    version: "1.15.7",
    date: "2026-12-11",
    name: "A new copy's first upload goes through",
    summary: "Setup no longer stops at the upload when the place your new copy is kept already holds the one starting commit made for a new app.",
    items: [
      {
        title: "The first upload goes through",
        text: "When the place your copy is kept already holds the one starting commit made for a new app, setup now puts your copy on top of it and uploads once more, instead of stopping and asking you to find help. Your files stay exactly as they are, and nothing already there is replaced. Any other change found there still stops setup, as before.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.15.6",
    date: "2026-12-11",
    name: "Setup shows the account it signs in with",
    summary: "Setup now asks before it uses the account it is already signed in to, ends a sign-in that never comes back, tries once more through your computer's proxy, and says what was refused and whose move it is.",
    items: [
      {
        title: "Sign in with the right account",
        text: "Before it registers your copy, setup now shows the account it is already signed in to and asks whether to continue as that account or use a different one. A sign-in whose browser never comes back ends after 10 minutes instead of waiting for ever, and before the browser opens setup says to leave its tab open until it says you can close the window. When registering or signing in is refused, the stop names the account setup used, says what was refused and whose move it is, and quotes the reason it was given with private details hidden. When an environment ID from IT is refused, the stop names the setting IT must check. The install guide's note for IT says what setup does when a sign-in never comes back, and its uninstall steps say the setup tool's sign-in stays, so installing again shows that account and offers a different one.",
        to: "/handbook",
      },
      {
        title: "Set up on more company networks",
        text: "On a network that needs a proxy, the setup tool, the upload of your copy and the Windows download of Node.js now try once more through your computer's proxy, and so does the Mac's Update icon, also when it runs with the Node.js setup downloaded for you. If they still fail, the stop names the proxy without showing its address, also when the proxy refuses or asks for a sign-in. On a Mac, when the line you paste into Terminal gets no script from its first address, it tries the release download on github.com.",
        to: "/handbook",
      },
      {
        title: "Stops say what happened and how to start again",
        text: "When npm fails, setup runs it once more to read what npm reported and says that, instead of guessing from the address it downloads from. Every stop you can recover from now says how to run setup again the way you started it: the installer you double-clicked, the Update icon or the line you pasted into Terminal. On a Mac, the pasted lines say when their download failed.",
        to: "/handbook",
      },
      {
        title: "Sharing says only what was made",
        text: "On Windows, a link for everyone in your organization counts only when one was made; otherwise setup says so and offers to share with specific people. On a Mac, setup's closing words now say who can open the link, an update asks about sharing again when you chose to share later, and a refused share repeats the reason it was given and asks again at the next update.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.15.5",
    date: "2026-12-11",
    name: "Setup works on more company computers",
    summary: "Setup now gets Node.js and Git Credential Manager without an administrator, tries once more on company networks, and when it stops it says why and whose move it is.",
    items: [
      {
        title: "Get Node.js and Git without an administrator",
        text: "When Windows can't install Node.js for you, often because it asks for an administrator you don't have, setup now offers to download Node.js 24 from nodejs.org into its own folder and use it for {product} only. It checks the download against a fingerprint kept with setup before it runs anything. A Mac without Node.js gets the same, and Uninstall removes that copy. On Windows, setup without PowerShell now finds a Git installed just for you. When installing Git or Node.js fails, setup says what failed and whose move it is. A Git too old to prepare the app folder is named. On a Mac, setup says why Git won't run: its licence isn't accepted yet, or Apple's install of it was refused. On 32-bit Windows, setup stops before it installs anything.",
        to: "/handbook",
      },
      {
        title: "Sign in with Git Credential Manager ready",
        text: "Signing in needs Git Credential Manager, the small program Git signs in with. Setup now checks for it before you sign in, instead of failing afterwards. On Windows, if your Git doesn't use it, setup stops and says how to get it. A Mac without it is asked first, then setup downloads its own copy into the setup folder, checks it, and uses it for {product}'s setup only; a Mac older than macOS 14 is told before anything is downloaded, and each failed step of that download says what failed.",
        to: "/handbook",
      },
      {
        title: "Set up on company networks",
        text: "Some company networks check secure connections with their own certificate. There, npm, the setup tool and setup's Windows downloads now try once more with your computer's certificates, and if they still fail, the stop names certificates instead of guessing at the cause. On a network that needs a proxy, npm and the one-file installer's download try once more through your computer's proxy, and the stop names the proxy. Setup never turns off a security check and never changes a setting outside its own run.",
        to: "/handbook",
      },
      {
        title: "Stops say why, in plain words",
        text: "When Windows blocks the installer before it starts, the install guide now says what to do, including when there is no Run anyway button, and what IT must allow. When Windows blocks the setup tool, setup says so and what to ask IT. If your app folder's name has an &, ^ or ; in it, or the folder is on a network share, setup stops before it starts and says why; names with [ ], ^ or % now work. The guide's zip steps now point to your user folder, not Documents. When your organization's data policy removes an action {product} calls, setup names the action, {product} shows it as a data policy block, and the next update connects it again once IT allows it.",
        to: "/handbook",
      },
      {
        title: "Icons and the weekly check, each on its own",
        text: "On Windows, setup now makes the Desktop icons, the Start menu icons and the weekly check for new versions each on its own, so one that is refused no longer stops the others, and the closing words name only what was made. On a Mac, setup checks both Desktop copies the same way, and the Uninstall icon no longer carries the download mark that made the Mac refuse to open it. The Update icon no longer breaks when the update it runs rewrites it.",
        to: "/handbook",
      },
      {
        title: "Sharing says who can open it",
        text: "On Windows, setup's closing words now say who can open the link to your app. If you chose to share later, an update asks about sharing again. When sharing with named people is refused, setup repeats the reason it was given, gives you no command to type, and asks again at the next update.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.15.4",
    date: "2026-12-10",
    name: "Setup says why an upload stopped",
    summary: "Before it uploads your copy, setup says Git may ask you to sign in once more; when the upload stops, setup says why.",
    items: [
      {
        title: "Know what the upload asks, and why it stopped",
        text: "Near the end of setup, Git uploads your copy and may ask you to sign in once more, in a small window named Git Credential Manager. Setup now says so first: which button to choose, which account to sign in as, and to leave the window open until the browser says the sign-in worked. When the upload stops, the message says why and whose move it is: the sign-in window was closed, your organization blocked the sign-in, the sign-in was refused, the checks where your app is published rejected the upload, or the network cut it off. It quotes the line Git gave, with addresses and ids hidden, so a screenshot of it is safe to send. Setup also uploads to the place your copy was linked to, tries once more by itself when a saved sign-in has expired, and never opens the sign-in window again after you closed it. Running setup again picks up where it stopped.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.15.3",
    date: "2026-12-10",
    name: "Setup finishes where only signed scripts run",
    summary: "On a computer that runs only signed PowerShell scripts, setup no longer stops before it starts: it finishes in the black window.",
    items: [
      {
        title: "Set up where only signed scripts run",
        text: "Some companies let PowerShell run only signed scripts, or only signed ones among the files you download. On those computers, double-clicking the installer showed PowerShell's refusal in a black window and stopped before setup began. Setup now notices, says so in one line, and finishes in that window: it asks the same questions there instead of in pop-ups, and leaves the Update and Uninstall icons as before. Only the weekly check for new versions isn't set up, because it needs PowerShell scripts; update with the icon instead. If setup stopped this way before, download {product} or the one-file installer again from the install guide and double-click it again.",
        to: "/handbook",
      },
      {
        title: "The installer says when the zip isn't extracted",
        text: "Double-clicking the Windows installer inside the zip you downloaded, before extracting it, showed a line about PowerShell and a path it couldn't find, and stopped there. Now it says what to do: right-click the zip, choose Extract All, then double-click the installer in the new folder.",
        to: "/handbook",
      },
      {
        title: "Update with the one-file installer in your app folder",
        text: "Setup leaves a copy of the one-file installer in your app folder. Double-clicked there to update, it put the new version over itself while it ran and then read the wrong lines: it could stop with \"couldn't copy the new version\", and a copy from 1.13.1 or earlier copied over your app's settings file. Now it runs from a copy of itself, and an older copy double-clicked in the app folder carries the update through to the end.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.15.2",
    date: "2026-12-10",
    name: "A room draft stays in {lootBox:many} until you save the room",
    summary: "Opening a room draft from Gestalt no longer claims it: the {lootBox} leaves the list when you save the room, not before.",
    items: [
      {
        title: "A room draft is claimed when you save the room",
        text: "Before, \"Open in the editor\" marked a room draft claimed at once, so pressing Cancel, opening another room or leaving the page lost the draft. Now the draft stays in the list until you save the room, and a save that fails leaves both the room and the draft as they were. If the room saves but the claim doesn't, {product} says so, and \"Open in the editor\" on the draft claims it without opening a second copy. The editor also shows whichever room you opened last, so Edit or Duplicate on a room while a draft is open now shows that room.",
        to: "/encounters?tab=boss",
      },
    ],
  },
  {
    version: "1.15.1",
    date: "2026-12-10",
    name: "Remove finds their name anywhere in {lootBox:many}",
    summary: "When you remove {crawler:a}, {product} now deletes every {lootBox} that names them anywhere in its words, not only the ones about them.",
    items: [
      {
        title: "Remove deletes {lootBox:many} that name them in their words",
        text: "Before, Remove took out only the {lootBox:many} marked as about {crawler:a}. A {lootBox} for the whole {party}, or for a room, that named them in its title or its text stayed in the file Gestalt reads. Now Remove counts and deletes every {lootBox} whose words name them, whatever field Gestalt put the words in, and Clear leftovers does the same for someone who left earlier. A first name that another {crawler} who stays also has is not enough; the full name is. The rest of the file stays as it was.",
        to: "/people",
      },
    ],
  },
  {
    version: "1.15.0",
    date: "2026-12-10",
    name: "A {Raid:many} tab, with an example {raid} to run",
    summary: "{Encounters} has a {Raid:many} tab that lists your {raid:many} and sets up a session in one click, and the example {raid} arrives ready to run.",
    items: [
      {
        title: "{Raid:many} tab",
        text: "{Encounters} has a third tab, {Raid:many}, between {BossRoom:many} and the {Battle} kit. It lists the {raid:many} in your library, in the starter pack you chose, with each one's work category, tree state and how many times it has run. It names who will play: the {guild} in view, or the whole {party}. \"Set up the session\" on a row sets up a session with the usual settings for them and opens it. A {raid} that isn't ready yet shows what to fix instead. {Raid:many} stay in {BossRoom:many} too, where you edit them.",
        to: "/encounters?tab=raids",
      },
      {
        title: "The example {raid}",
        text: "Until you add it, the {Raid:many} tab offers the example {raid}, \"Outage at a top account\". One click adds it as your own room, checked for names and with its tree locked, so you can run it straight away. Clicking again never adds a second copy, and brings it back if you archived it. If a word in it matches the name of someone in your {party}, it arrives unlocked: check and lock it in the Room library before you run it.",
        to: "/encounters?tab=raids",
      },
    ],
  },
  {
    version: "1.14.5",
    date: "2026-12-10",
    name: "You choose when nobody answers, and Remove reaches why lines others wrote",
    summary: "When nobody answers \"Most like me\" at a {decisionPoint}, you now choose the option and the {raid} moves on, and Remove replaces a leaver's name with \"[person]\" in why lines other {crawler:many} wrote.",
    items: [
      {
        title: "Choose when nobody answers \"Most like me\"",
        text: "When nobody answers \"Most like me\" at a {decisionPoint} of a {raid}, the shared screen now says so and you choose the option yourself, from all four, lettered as voters saw them. Your choice releases the {reaction}, plays Turn 2 or opens the {merge}, as a choice at a tie does. Before, the only way on was to delete the {session}.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Remove takes their name out of why lines others wrote",
        text: "When you remove {crawler:a}, a why line another {crawler} wrote that names them keeps its words, with \"[person]\" in place of their name, in every {bossRoom} {session}. Their name no longer shows in the round robin, in a Private export with why text or in your {thinkingMap}. Remove counts those {session:many} in its \"Their name in the text of\" line before anything goes, and Clear leftovers does the same for someone who left earlier. Reason tags and totals don't change.",
        to: "/people",
      },
    ],
  },
  {
    version: "1.14.4",
    date: "2026-12-10",
    name: "{LootBox:many} for your rooms count and show right",
    summary: "{lootBox:many} for your rooms are no longer counted as left out, and the newest ones show however long Gestalt's file grows.",
    items: [
      {
        title: "{LootBox:many} for your rooms read right",
        text: "Gestalt's file can hold {lootBox:many} for your {party} and ones for your rooms: room drafts, reference drafts, {Raid} inject lists and room reviews. {product} now reads both the same way. The {party} page no longer says a good {lootBox} for a room was \"left out\", the newest {lootBox:many} for your rooms show when the file holds more than 200, and they show whichever way Gestalt laid the file out. {product} shows the newest 300 {lootBox:many} in all, and a {lootBox} that fails its checks is still counted as left out.",
        to: "/encounters?tab=boss#boss-library",
      },
    ],
  },
  {
    version: "1.14.3",
    date: "2026-12-10",
    name: "Photos for people who share a name",
    summary: "Photos now show for people who share a name with someone else in Entra ID, and a near-miss no longer shows someone else's photo.",
    items: [
      {
        title: "Photos for people who share a name",
        text: "A {crawler} linked to Entra ID, a person with no profile yet and you in the top bar now show their own photo even when someone else in Entra ID has the same name, because the photo is asked for by the person's own Entra ID and not found by their name. {product} makes fewer lookups when the {party} opens. A name with no Entra ID behind it shows a photo only when exactly one person in Entra ID has exactly that name, so you see initials and never a stranger's face.",
        to: "/",
      },
    ],
  },
  {
    version: "1.14.1",
    date: "2026-12-10",
    name: "Setup signs you in on every computer",
    summary: "On a computer set up for automated builds or deployment pipelines, setup no longer stops at sign-in.",
    items: [
      {
        title: "Sign in on any computer",
        text: "Some computers are set up for automated builds, and an IT admin may run setup from a deployment pipeline. There, the setup tool asked for a kind of sign-in made for automated builds, which needs codes no person has, so setup stopped at sign-in. Setup now signs you in and asks its questions in the window, as on any other computer, and everything else it does stays the same. If setup stopped at sign-in before, running it again finishes the install. Whoever set up {product}: download the one-file installer again from the install guide and double-click it.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.14.0",
    date: "2026-12-10",
    name: "Names from Entra ID, and a This week about your {party}",
    summary: "Every {crawler} is now picked in Entra ID and found by who they are, This week leaves you out and gathers a busy {crawler} into one row, and links open at the part of the page they name.",
    items: [
      {
        title: "Names come from Entra ID",
        text: "When you add {crawler:a}, you search Entra ID by name or sign-in address and pick the person. Typing a name no longer saves on its own, so a typo, a nickname or a name two colleagues share can't become {crawler:a}. A Gallup report picks its person for you when exactly one person in Entra ID has the report's name; when no one or several people do, it says so and you pick. The walkthrough's \"Add me\" and the missing people on the overview open with the person already picked. When Entra ID can't be reached, {product} says so, and nobody can be added until it can.",
        to: "/",
      },
      {
        title: "Every {crawler} found the same way",
        text: "{product} now keeps who each {crawler} is in Entra ID next to their name. Every screen, email, {bossRoom} and Remove finds them by it, not by a new search for their name, so Remove always finds a linked {crawler}'s {bossRoom} answers, even while Entra ID can't be reached. {Crawler:many} you added before are linked the next time you open {product} when exactly one person in Entra ID has their exact name. For anyone else, their page says why and offers \"Pick in Entra ID\". Nobody is renamed or removed.",
        to: "/people",
      },
      {
        title: "This week leaves you out and gathers a busy {crawler} into one row",
        text: "Once your own {profile} is in the roster, This week and Lead this week stop asking you to log {duel:a,plain} with yourself, recognize yourself or set yourself {quest:a}, and leave out an {alliance} that names you and {bossRoom} and {lootBox} rows about only you. When one {crawler} has three or more things waiting, they share one row, such as \"3 things for Priya\", with a short list underneath. The row sits with its most urgent item and opens their page. A new {party} of eight now opens to eight rows, one for each person.",
        to: "/",
      },
      {
        title: "{Party} insights wait for three {profile:many}",
        text: "{Party} insights need at least three {profile:many} to say anything useful. Until then the section keeps its heading and stage picker and says how many more {profile:many} to add. The same goes for {guild:a}: with one or two people it waits, and with three it shows its insights. While the section waits, it is left out of the overview PDF.",
        to: "/",
      },
      {
        title: "Links open at their section",
        text: "A link to one part of a page now opens that part: This week's rows, the {matchup}'s readiness links, a claimed {quest} and What's new's link to the version history open the section, scroll it to just under the top bar (and under the jump bar on a {crawler}'s page) and move keyboard focus to it. The \"{Duel} soon\" row now opens their {duel prep:plain}. The rest of the page doesn't fade.",
        to: "/",
      },
      {
        title: "{Duel prep:plain} opens on your private notes",
        text: "{Duel prep:plain} now opens on \"From your private notes\": your follow-ups, what the {quest} was last time, their path, the {readiness} you set and the calendar come first, above the guidance. Each line shows once, so a Lead line that repeats Focus or Ask gives way to the next one. The {readiness} you set stays on your screen only, never in the download or the email, and the email is written in plain words.",
        to: "/people",
      },
      {
        title: "Names and sentences in full",
        text: "Names, job titles, {guild} names, headings and detail lines no longer end in \"…\". A long name wraps onto a second line instead, on a phone, a tablet and a wide screen and in Presenting mode, so you can tell two {crawler:many} with similar names apart without hovering. This covers the {quest} log, the \"No profile yet\" list, the Entra ID pickers, the {crawler}'s page heading, the {guild:many} page and strip, This week, the footer and the text each path holds in {raid:a}. On the wide {raid} canvas, where a box keeps its size, hover a box to read all of it.",
        to: "/",
      },
      {
        title: "Every page named on wide screens",
        text: "On a wide screen the top bar names every page next to its icon, in your Skin's words. In the {handbook}, the loop's links open the part of a {crawler}'s sheet their step is about: Lead, Grow, and the last section for counting every kind of impact.",
        to: "/handbook",
      },
      {
        title: "Tactics and {Encounters} tabs wrap on phones",
        text: "On a phone or a narrow window, the Tactics and {Encounters} tabs wrap onto as many rows as they need, and the page starts below the last row. No tab is covered, and every tab can be tapped.",
        to: "/tactics",
      },
      {
        title: "{PartyRead} and the {anchorRoom} count from your own day",
        text: "The {partyRead} panel, the {anchorRoom} and the rerun reminder now count days from your own calendar day, not the day in UTC. Late in the evening, {bossRoom:a} played today no longer reads as played tomorrow, and {anchorRoom:a} comes due on the right day. This week, the Care check and Lead this week also share one set of day limits, so a {crawler} who is due {duel:a,plain} or recognition shows up in all three on the same day.",
        to: "/encounters?tab=boss",
      },
    ],
  },
  {
    version: "1.13.3",
    date: "2026-12-10",
    name: "Copilot Studio is only for an organization with its own Gestalt",
    summary: "A new copy no longer connects Copilot Studio unless your organization has its own Gestalt, so setup no longer stops at its last connector, and when setup does stop it says what stopped it.",
    items: [
      {
        title: "Gestalt is optional",
        text: "A new copy no longer connects Copilot Studio unless your organization has its own Gestalt; a copy that already has the connection keeps it. If your organization pointed Ask Gestalt at its own agent before, put the agent in gestalt.config.json in the app folder and update again (see the install guide). Where Gestalt isn't set up, the top bar says About Gestalt and explains it, and the rest of {product} works as before.",
        to: "/handbook",
      },
      {
        title: "Setup says what stopped it",
        text: "When setup can't save your copy, it now stops right there and says \"Couldn't save your copy\", with the first line Git gave, which names the file in the way. When the setup tool fails, the stop adds what the tool said, on one line, so whoever you ask for help can tell a blocked connector from an app platform your IT hasn't turned on. The setup tool and every part it uses now install from a fixed list of versions, so work computers have every part. Whoever set up {product}: download the one-file installer again from the install guide and double-click it.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.13.2",
    date: "2026-12-09",
    name: "The installer works on work computers again",
    summary: "On work computers that get their downloads from the company's own package source, the installer no longer stops at \"Building the app\".",
    items: [
      {
        title: "Install on work computers",
        text: "Many work computers download the parts an app is built from through the company's own package source, which holds new versions back for about a week. {product} 1.13.1 needed parts too new for it, so the installer stopped at \"Building the app\" and wrongly blamed the internet connection. It now uses parts those sources have and says in plain words when one holds a part back. Running the installer again after it stopped finishes the first install, with the question of who else can open {product}, and a copy set up before keeps its connections when it updates. Setup now asks you to sign in when you are signed out, and the Update icon finds your copy when your Windows user name has accents. Whoever set up {product}: download the one-file installer again from the install guide and double-click it.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.13.1",
    date: "2026-12-09",
    name: "The Windows installer works again",
    summary: "The Windows installer and its Update icon no longer stop with \"Access is denied\".",
    items: [
      {
        title: "Install and update on Windows",
        text: "Windows' built-in antivirus blocked the way the Windows installer and its Update icon started PowerShell, so on most Windows computers they stopped with \"Access is denied\". They now download with Windows' own tools first. Whoever set up {product} on Windows: download the one-file installer again from the install guide and double-click it, which also fixes the Update icon.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.13.0",
    date: "2026-12-09",
    name: "A clean Remove, and fixes that keep your data",
    summary: "Removing a {crawler} now takes everything that names them, with counts first, and several fixes keep data you'd otherwise lose.",
    items: [
      {
        title: "Remove takes everything that names them",
        text: "Before anything goes, Remove lists what will be deleted, with counts: their profile, report text, notes, {guild} places and {quest}, every {alliance} that names them, {lootBox:many} and {matchup} decisions about them, and their {bossRoom} answers. Their counted votes stay only in each {session}'s totals, without their name. Other {crawler:many}' {quest:many} keep everything but their name as partner. If a file can't be updated, Remove names it and keeps the profile, so running it again finishes the job.",
        to: "/people",
      },
      {
        title: "Clear leftovers",
        text: "{crawler:many} removed before this release could leave {quest:many}, {alliance:many}, {lootBox:many} and {matchup} decisions behind. Clear leftovers on the {party} page finds them, shows the counts and clears them once you confirm. Anyone still on your roster is never cleared.",
        to: "/",
      },
      {
        title: "Names stay out of Copilot",
        text: "Copilot briefs and the {partyRead} now leave out a first name used on its own, a name joined to another word by a hyphen and {guild} names, as well as full names. A word that only contains a name is left alone.",
        to: "/encounters",
      },
      {
        title: "Fixes that keep your data",
        text: "Downloaded and emailed PDFs show the page instead of a blank sheet. A closed {session} keeps its counted votes after you delete the form's responses. Editing someone on your roster keeps details Gestalt added. Copy buttons work when the browser blocks the clipboard, by selecting the text for you to copy.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    name: "A notice when a Skin is left out",
    summary: "When {product} leaves out one of your company's Skins, a line at the top of the page tells you.",
    items: [
      {
        title: "Left-out Skin notice",
        text: "When {product} leaves out a Skin your company offers, because it's out of date after an update or has a problem, a line at the top of every page names the Skin, says which Skin you're on instead and tells you to ask your Company admin to update it. Dismiss it and it stays away for that Skin until your company changes the file; it never shows in Presenting mode.",
        to: "/company",
      },
    ],
  },
  {
    version: "1.11.0",
    date: "2026-12-08",
    name: "Your company's own Skins",
    summary: "Your company can give {product} Skins of its own, which you pick like any other.",
    items: [
      {
        title: "Company Skins",
        text: "A company file can carry its own Skins, in the same shape as the ones built into {product}: a word for every term, the labels (with a name for each of the four icons the {guild} badge picker leaves to a Skin), a look from the allowed colours and icons (the top bar's logo is one), and optional extras. {product} checks each one whenever it reads the file and lists every problem in plain words: a file with a problem never replaces the last good copy, and a Skin with a problem is left out of the picker, so it never keeps your company's model from you. Once the company file allows one, it's in the Skin picker, and your choice of it is kept in your settings.",
        to: "/company",
      },
      {
        title: "A logo and badge names for each Skin",
        text: "Each Skin now chooses the icon beside the app's name in the top bar, and words four of the icons in the {guild} badge picker in its own terms. Plain's top bar shows a briefcase and its four icons take business names. A company's own Skin needs both, or {product} leaves it out of the Skin picker as out of date; the badge a {guild} already has is unchanged.",
        to: "/company",
      },
    ],
  },
  {
    version: "1.10.0",
    date: "2026-12-08",
    name: "New version notice",
    summary: "{product} says when a newer version is out, so whoever set it up for your organization knows to update it.",
    items: [
      {
        title: "New version notice",
        text: "When a newer version of {product} is out, a line at the top of every page says so, links to its release notes and tells whoever set up {product} for your organization to update it with the update icon on their computer. Dismiss it and it stays away until the next version; it never shows in Presenting mode. {product} looks for a new version at most once a day, and only where your organization lets it reach GitHub; elsewhere the line never shows and everything else works the same.",
        to: "/",
      },
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-08",
    // Getters, so the note names the plain Skin and its product as the registry gives them when it's read.
    get name() {
      return `${PLAIN.name}'s own name`;
    },
    get summary() {
      return `${PLAIN.name} gives the app its own name: ${PLAIN.product}.`;
    },
    items: [
      {
        title: "A name for each Skin",
        // Names the Skin's own words only in a Skin whose words aren't the plain ones.
        get text() {
          const r = activeSkin().labels.rarities;
          return isPlainWord("crawler")
            ? "The app is called {product} in this Skin: in the top bar, the page title, What's new, your PDFs and Gestalt's rulebook. Your saved files, settings and ids are unchanged."
            : `The app is called {product} in this Skin, which keeps its own names for the people you lead ({crawler:many}), the announcer ({theSystem}) and the grades of your {lootBox:many} (${r.bronze}, ${r.silver}, ${r.gold} and ${r.legendary}). ${PLAIN.name} calls the app ${PLAIN.product}. Your saved files, settings and ids are unchanged.`;
        },
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-07",
    name: "Plain",
    summary: "Pick the Skin you use {product} in, such as Plain, with everyday words, a light look and no game extras.",
    items: [
      {
        title: "Skin picker",
        text: "Switch between the Skins your company allows from the Skin picker at the bottom of every page. Plain is always there: the top bar, the navigation and the overview use everyday words (org, people, growth goals) in a light look, and {Extras} step aside. Your choice is saved with your settings, so it follows you to every device.",
        to: "/",
      },
      {
        title: "Your company's Skins",
        text: "Your company file decides which Skins you can pick, and which one you start on. If your company stops allowing the Skin you picked, you're moved to its default, and your choice comes back if it's allowed again.",
        to: "/",
      },
      {
        title: "Leadership and Tactics in Plain",
        // A getter, so it names circles of impact only when the company has them.
        get text() {
          const circles = circlesOfImpact().length ? ", and in Plain each circle of impact goes by what it means" : "";
          return `Leadership practices, coaching tips, the leadership tools and every Tactics plan now speak your Skin's words: in Plain, 1:1s, partnerships, theme pairings and the org, with no game words left. Your company's own habits and Proficiencies still come from its company file, now in your Skin's words too${circles}.`;
        },
        to: "/tactics",
      },
      {
        title: "Gestalt speaks your Skin",
        text: "Gestalt's rulebook in your OneDrive is written in the Skin you use, and written again when you switch, so in Plain Gestalt uses the same everyday words you see. File names and the ids inside its file formats stay as they are.",
        to: "/handbook",
      },
      {
        title: "Work scenarios in Plain",
        text: "In Plain, scenario voting speaks everyday words from setup to review: top-3 votes, the first and second vote, wargames with a shared sequel, the org's role evidence, strengths demand and the scenario record. Saved Sessions, your forms and lists keep their names, so nothing needs setting up again when you switch Skins, and the Share and Private workbooks you download are in everyday words whatever Skin you pick.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Plain words on every page",
        text: "On Plain, the people pages, groups, partnerships, growth goals, career directions, 1:1 notes, the activity log, Gestalt's suggestions, this handbook and these release notes use everyday words too, down to the head counts, the career direction and adjustment labels and each branch of a wargame's review. Emails, strengths summary downloads and Copilot briefs stay in everyday words whatever Skin you pick, as before.",
        to: "/handbook",
      },
      {
        title: "A name of its own",
        // Names the Skin's own words only in a Skin whose words aren't the plain ones.
        get text() {
          const r = activeSkin().labels.rarities;
          const own = isPlainWord("crawler")
            ? ""
            : ` In this Skin, the people you lead are {crawler:many}, {theSystem} announces your {lootBox:many}, and each box is a ${r.bronze}, ${r.silver}, ${r.gold} or ${r.legendary}.`;
          return `The app has a name of its own: {product}.${own} Your saved files, settings and ids are unchanged.`;
        },
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-01",
    name: "Your company's model",
    summary: "{product} follows your company's own leadership model, read from one company file that your Company admin sets up, edits or drafts with Copilot.",
    items: [
      {
        title: "Company file",
        text: "The Company admin opens the company file from its SharePoint location and edits its leadership principles, practices, Themes, optional parts and allowed Skins. Every problem is listed in plain words, and the file is saved back only when there are none. Managers' apps use it from their next start.",
        to: "/company",
      },
      {
        title: "Company setup",
        text: "{product} reads your company's leadership model from its company file. Enter the file's SharePoint location once; nothing shows until the file loads, and the last good copy keeps {product} working when SharePoint can't be reached.",
        to: "/",
      },
      {
        title: "Draft with Copilot",
        text: "Copy a brief holding your company's own leadership documents to Copilot, paste its draft back, and review it on the company file screen before saving. {product} calls no AI itself.",
        to: "/company",
      },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-10-29",
    name: "{Raid} trees",
    summary: "{Raid:many} become trees with decision points, {BossRoom:many} learn how each {crawler} reads situations, and what the {partyRead} feeds the {nextVignette}.",
    items: [
      {
        title: "{Raid} tree builder",
        text: "Build {raid:a} as a tree with decision points and branches, check every issue in one panel, lock it, and import or export it. Each edit after a lock makes a new version.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Copilot round trip",
        text: "Copy a brief to Copilot, paste the reply, see issues on the cards, and copy the errors back with the fix-errors brief.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Live {Raid} with {Normal} and {Heroic}",
        text: "Run Turn 1, Turn 2 and the {merge:plain} from a locked tree. Ties are handled, {Normal} is the first run, {Heroic} is for reruns, and the played path lights up. Walk a path privately, and review {PathsNotTaken}.",
        to: "/encounters?tab=boss",
      },
      {
        title: "More form questions",
        text: "The {BossRoom:many} form can ask what {crawler:a} expects next, how sure they are, the most useful strength and one thing to change. All are optional, and older forms still work.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Reason tags on why lines",
        text: "Why lines get reason tags (customer, people, process, risk, speed, long term, evidence). They stay private until you delete them, with a guided step to clear Form responses.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Report pictures point to Gestalt",
        text: "Add {crawler:a} accepts PNG and JPEG pictures of a report only to point you to Gestalt, which can read the image and add the strengths to the roster.",
        to: "/",
      },
      {
        title: "Thinking map",
        text: "A private thinking map for each {crawler} and for the {party}, per Problem set, feeding {Duel} prep. Never a score.",
        to: "/people",
      },
      {
        title: "{PartyRead} and {nextVignette}",
        text: "Export a totals-only {PartyRead} and draft the {nextVignette} from it. The {anchorRoom} comes back each quarter, and {Duel} prep picks a scenario locally.",
        to: "/encounters?tab=boss",
      },
      {
        title: "{TreePicture}",
        text: "Drag lines between cards on {treePicture:a}; below 900 px it stacks into branches you open and close.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Group moments on the shared screen",
        text: "{Vote1Spread}, Speaking order and {PathsNotTaken} show the group without names.",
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
    name: "{BossRoom:many}",
    summary: "Run a common situation with your {party} or {guild:a}, vote privately on the three strengths it calls on, and turn the votes into {bestiary:a}, a gap map and a growth plan.",
    items: [
      {
        title: "{Encounters}: {BossRoom:many} (scenario voting)",
        text: "{BossRoom:many} and the {Battle} kit now live together under {Encounters} in the top bar. Pick a room from your role's starter pack or write your own. {Crawler:many} vote on a Microsoft Form you own (or a SharePoint list), talk it through, vote again, and the reveal counts down #3, #2, #1 with the domain split, shift and agreement.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Presenting mode",
        text: "Share your screen safely: one switch in the top bar hides every private section, and a live {BossRoom} turns it on for you.",
        to: "/",
      },
      {
        title: "{Bestiary}, gap map and growth plan",
        text: "See what the work calls on across sessions, where demand outruns natural supply, and who could mentor and who could grow, with one-click {quest:many} and {alliance:many}.",
        to: "/encounters?tab=boss#boss-gaps",
      },
      {
        title: "Each {crawler}'s {BossRoom:many} record",
        text: "On each {characterSheet}, privately: what they pick compared with the {party}, whether discussion changes their mind, the approaches they lean toward and their wish to lead over time. {Duel} prep suggests questions from their votes, and the {adventureLog} records Leads, stretches, mentoring and outcomes.",
        to: "/people",
      },
      {
        title: "{Matchup} and {Raid:many}",
        text: "Private, evidence-only help choosing a Lead, Support and Stretch for each kind of work, an Outcome log, and {Raid:many} where the scenario reacts and the {party} counters.",
        to: "/encounters?tab=boss",
      },
      {
        title: "Gestalt drafts rooms",
        text: "Room drafts, reference drafts, {Raid} inject lists and room reviews arrive as {lootBox:many} you claim into the editor.",
        to: "/encounters?tab=boss#boss-library",
      },
      {
        title: "Report import that never dead-ends",
        text: "Add {crawler} reads more Gallup report layouts and keeps only the ranks it is sure of. When some ranks are missing, place them by dragging or picking each rank; when a PDF can't be read (for example a copy with a Microsoft sensitivity label), paste the ranked list or enter the order by hand. Copy details shares file facts only, never names or results.",
        to: "/people",
      },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-10-24",
    name: "{LootBox:many} and {synergy:many}",
    summary: "Gestalt drops {lootBox:many} (suggestions) into the app, every pair of strengths has its own effects, and version numbers show what's new for you.",
    items: [
      {
        title: "{LootBox:many} from Gestalt",
        text: "Gestalt can leave suggestions for any {crawler} or the whole {party}: insights, {synergy:many}, {quest} ideas, {alliance:many}, {duel:plain} questions, recognition ideas and tactics. Open them where they belong, then claim or toss each one.",
        to: "/",
      },
      {
        title: "{TheSystem} announces your {lootBox:many}",
        text: "Every {lootBox} arrives with a smug, theatrical announcement about meetings, inboxes, AI and life on mute, mixed fresh each day. Claims and tosses get their own commentary. Turn off {Extras} for plain wording.",
        to: "/#loot",
      },
      {
        title: "{Synergy} effects for every pair",
        text: "All 561 pairs of strengths now have their own {buff} (at their best), {debuff} (watch for) and {comboMove} (how to use it), across each {crawler}'s top five.",
        to: "/people",
      },
      {
        title: "{AllianceSynergy:many} between {crawler:many}",
        text: "Each {characterSheet} shows the {crawler:many} whose strengths combine best with theirs, and the {Party} page shows the {party}'s strongest {allianceSynergy:many}.",
        to: "/people",
      },
      {
        title: "Gestalt stays in sync",
        text: "{product} keeps Gestalt's rulebook in your OneDrive up to date by itself, with every feature, the version history and how to send {lootBox:many}.",
        to: "/handbook",
      },
      {
        title: "Lead with what matters",
        // Getters here and below follow the Company model, so a note never names another company's parts.
        get text() {
          const season = performanceConversation()?.season;
          return `This week, {LootBox:many}, Lead this week${season ? `, ${season}` : ""} and the long tail of each {characterSheet} now start closed, with a one-line summary. Open what you need; {product} remembers. Open all and Close all are at the top.`;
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
    summary: "Every {crawler} read through your strengths, your calendar and your notes.",
    items: [
      {
        title: "{Flex} for every {crawler}",
        text: "How you adjust for each {crawler} from both of your strengths: where your themes pull apart, how to talk with them, hand them work and recognize them. Your leadership maps the whole {party}.",
        to: "/people",
      },
      {
        title: "{Synergy:many} and their full report",
        text: "How each {crawler}'s top themes work together, and how they can thrive in their own report's words, now in Lead, {duel} prep and coaching.",
        to: "/people",
      },
      {
        title: "Calendar-aware {duel:many}",
        text: "This week shows {duel:many,plain} from your Outlook calendar and asks for notes after they happen. {Duel} prep says when the next one is, and reads your last notes back to you.",
        to: "/",
      },
      {
        get title() {
          const perf = performanceConversation();
          return perf ? `{AdventureLog} and ${perf.season}` : "{AdventureLog}";
        },
        get text() {
          const perf = performanceConversation();
          return perf
            ? `A private history for each {crawler}, ${perf.name} dates, and prep that shows up across the app in the ${countWord(perf.seasonWeeks)} weeks before your ${perf.name}.`
            : "A private history for each {crawler}.";
        },
        to: "/people",
      },
      {
        title: "Roles and a sharper sheet",
        text: "Who could lead each {coop} phase and {battle:plain} exercise, {crawler:a} page grouped like {characterSheet:a}, and your signature theme counting for more.",
        to: "/encounters?tab=meeting",
      },
      {
        title: "{CharacterSheet:many} and Gestalt's rulebook",
        text: "Send each {crawler} their own summary in plain words, and copy or save the rulebook so Gestalt speaks the same language.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-10-23",
    name: "Strengths meet leadership",
    summary: "CliftonStrengths fused with the company's leadership principles, in a game's voice.",
    items: [
      {
        title: "Leadership proficiencies",
        // A getter, so it names the Principles of the model the app runs on.
        get text() {
          const n = COMPANY_MODEL.proficiencies.length;
          return `Which of the ${n ? `${countWord(n)} leadership practices` : `${countWord(COMPANY_MODEL.principles.length)} leadership principles`} each {crawler}'s strengths tend to carry, and their strongest principle: ${everyPrinciple()}.`;
        },
        to: "/people",
      },
      {
        // Getters, so the Path and 90-day campaign names follow the Skin.
        get title() {
          return `${word("path", { many: true })} and ${campaignName({ many: true })}`;
        },
        get text() {
          return `Record what each {crawler} wants next (${listOf(PATHS.map((p) => p.game), "or")}) and turn it into a ${campaignName()} in three floors.`;
        },
        to: "/people",
      },
      {
        get title() {
          const n = countWord(circlesOfImpact().length);
          return circlesOfImpact().length ? `${capitalize(n)} circles of impact` : "Recognition";
        },
        get text() {
          const n = circlesOfImpact().length;
          const games = circleShortNames();
          const perf = performanceConversation();
          if (n && !games.length) return `Recognize impact in all ${countWord(n)} circles of impact${perf ? `, and bring it to ${perf.name} prep` : ""}.`;
          if (!games.length) return perf ? `Recognize each {crawler}'s impact, and bring it to ${perf.name} prep.` : "Recognize each {crawler}'s impact.";
          return `Recognize ${listOf(games)} impact${perf ? `, and bring all ${countWord(games.length)} to ${perf.name} prep` : ""}.`;
        },
        to: "/people",
      },
      {
        title: "{Coop}",
        // A getter, so the Co-op phases' names follow the Skin.
        get text() {
          const [align, act, adapt] = TEAMING.map((t) => t.game);
          return `How the {party} works together: ${align}, ${act}, and ${adapt}, with {battle:plain} exercises for each.`;
        },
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
        title: "{Handbook}",
        text: "The {campaign} loop, how the rules stack and a glossary of every term, in one place.",
        to: "/handbook",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-10-22",
    name: "The full playbook",
    summary: "From {party:a} overview to a leadership playbook for every {crawler}.",
    items: [
      {
        title: "A page for every {crawler}",
        text: "Their ranked themes and class, their report in their own words, {duel:plain} prep and private {duel} notes.",
        to: "/people",
      },
      {
        title: "{Quest:many} with check-ins",
        text: "Growth goals they lead with a top theme, with check-ins on your calendar and {quest:a} log for the {party}.",
        to: "/people",
      },
      {
        title: "{Alliance:many}",
        text: "Suggested partnerships between {crawler:many} whose strengths complement each other, introductions by email and {alliance:a} log.",
        to: "/partnerships",
      },
      {
        title: "{Guild:many}",
        text: "Groups from your org chart or ones you form yourself, and a view of the app for any one {guild}.",
        to: "/guilds",
      },
      {
        title: "Tactics",
        text: "Help for staffing, coaching, feedback, friction, decisions, change, care, new {crawler:many}, {battle:many,plain} and your own leadership.",
        to: "/tactics",
      },
      {
        title: "Share it, or ask Gestalt",
        text: "Download or email PDFs, hand off a guide to the {party}, and chat with Gestalt without leaving the app.",
        to: "/",
      },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-21",
    name: "The first release",
    summary: "The first version of {product}: your {party}'s CliftonStrengths at a glance.",
    items: [
      {
        title: "{Party} overview",
        text: "Everyone's top themes and domains from the roster Gestalt keeps, and how the {party}'s strengths add up.",
        to: "/",
      },
    ],
  },
];

/** Newest first, in the Skin's words. */
export const RELEASES: Release[] = follow(() => [activeSkin(), COMPANY_MODEL], () => fillAll(RELEASE_TEXT));

export const APP_VERSION = RELEASE_TEXT[0]!.version;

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
  if (!from || !updatedOn) return out;
  const days = daysBetween(updatedOn, today);
  if (!(days >= 0 && days < NEW_TAG_DAYS)) return out;
  for (const r of releasesSince(from)) for (const i of r.items) out.add(pagePathOf(i.to));
  return out;
}

export function formatVersion(v: string): string {
  return `v${v}`;
}
