import { firstName } from "@/lib/roster";
import type { LootBox, LootKind, Rarity } from "@/lib/loot";

// The System, announcing your loot: a smug, theatrical dungeon host who finds
// modern office life (meetings, Teams, AI, inboxes, remote work) hilarious.
// It needles the manager and the workday, never the crawler a box is about:
// crawlers only ever appear as the lucky recipients. Every line is original.
// Shown only while Dungeon extras are on; plain wording otherwise.
//
// An announcement is built from parts, so it stays lively: an opening hook,
// the reveal, a quip about that kind of loot, and (most of the time) a closing
// jab. Each box keeps the same line for the day and gets a new one tomorrow.
// Placeholders: {item} the box title in quotes, {who} the crawlers it's about.
// Common loot is announced as suspiciously important; Legendary loot as
// dangerously inconvenient. No sentence starts with {who}, which can be
// "the whole party".

const HOOK: Record<Rarity, string[]> = {
  bronze: [
    "HOLD YOUR CALLS!",
    "STOP SCROLLING!",
    "Ooh. Look at THAT.",
    "Well, well, WELL.",
    "Pause the screen share!",
    "Somebody flag this as HIGH importance!",
    "Attention, crawler! MILD attention.",
    "Oh, how QUAINT.",
    "Don't close that tab!",
    "Breaking news from the dungeon intranet!",
    "Did someone say FREE INTEL?",
  ],
  silver: [
    "SHINY!",
    "Ladies, gentlemen and everyone still on mute!",
    "Look alive, crawler!",
    "Unmute yourself for THIS!",
    "Ding! You've got loot!",
    "Oh, now we're TALKING!",
    "Raise your virtual hand!",
    "Cancel your 3 o'clock!",
    "Who ordered SILVER? You did, apparently.",
  ],
  gold: [
    "GOLD! GOLD, CRAWLER!",
    "Dim the lights. Unmute the audience.",
    "Oh, you LUCKY manager!",
    "STOP. EVERYTHING.",
    "Clear your calendar!",
    "Somebody start the confetti macro!",
    "The sponsors are on their FEET!",
    "Is that… is that GOLD?!",
    "Do you hear that? That's GOLD, crawler!",
  ],
  legendary: [
    "STOP THE STAND-UP!",
    "ATTENTION, DUNGEON!",
    "The System is TREMBLING!",
    "Drumroll, please. Somebody unmute the drummer.",
    "EVERYBODY OFF MUTE!",
    "Hold the all-hands!",
    "CODE RED! Well, code LEGENDARY!",
    "This is NOT a drill. It's a LEGENDARY.",
    "Is your calendar ready for THIS?",
  ],
};

const REVEAL: Record<Rarity, string[]> = {
  bronze: [
    "A BRONZE BOX! Inside: {item}.",
    "A humble BRONZE BOX, containing {item}.",
    "BRONZE loot: {item}.",
    "You've unearthed a BRONZE BOX: {item}.",
    "A BRONZE BOX lands with the soft thud of a 4:59 Friday invite. Inside: {item}.",
  ],
  silver: [
    "A SILVER BOX! {item}.",
    "SILVER loot, polished and ready: {item}.",
    "You've pulled a SILVER BOX: {item}.",
    "A SILVER BOX slides into your inbox: {item}.",
    "Fresh SILVER: {item}.",
  ],
  gold: [
    "A GOLD BOX! {item}.",
    "GOLD loot, freshly forged: {item}.",
    "You've struck GOLD: {item}.",
    "A GOLD BOX descends from the cloud: {item}.",
    "Pure GOLD: {item}.",
  ],
  legendary: [
    "A LEGENDARY BOX! {item}.",
    "LEGENDARY loot has dropped: {item}.",
    "You've summoned a LEGENDARY BOX: {item}.",
    "A LEGENDARY BOX crashes through the ceiling tiles: {item}.",
    "Behold, the LEGENDARY: {item}.",
  ],
};

const QUIP: Record<LootKind, string[]> = {
  insight: [
    "It's intel on {who}, and more useful than the last forty unread messages in your Teams chat.",
    "Knowledge about {who}, like a Copilot summary: suspiciously confident, and annoyingly right.",
    "An insight about {who}. Read it before your next duel and pretend you knew all along.",
    "Intel on {who}, delivered faster than anyone has ever replied to a “got a sec?” chat.",
    "It's about {who}. Treat it like a pinned message: important, and easy to forget you have.",
    "A peek at how {who} tends to work. No org chart required.",
  ],
  synergy: [
    "How strengths combine for {who}. Synergy! The one buzzword that survives a slide review with its dignity intact.",
    "A combo for {who}. Two strengths, one move, zero slide decks.",
    "Strength meets strength for {who}, like co-authoring a doc where nobody overwrites anyone. Rare. Beautiful.",
    "A synergy for {who}. Finally, a use of the word that won't get you side-eyed in a slide review.",
    "Stacked strengths for {who}, more compatible than two people editing the same Excel cell.",
  ],
  tactic: [
    "A tactic for {who}. Look at you, planning ahead like someone who reads the pre-read.",
    "A way to lead {who} that beats “let's circle back.” Low bar. Cleared.",
    "Tactical loot for {who}. Strategy is just improvising with better timing and a calendar invite.",
    "A play for {who}. Use it before the next reorg makes it vintage.",
    "A tactic for {who}, tested in the field, or at least in a very convincing chat window.",
  ],
  quest: [
    "A quest for {who}. Side effects include growth, stretch goals and one spreadsheet called FINAL_v7.",
    "A quest for {who}. Claim it and you're signing up for real check-ins on a real calendar.",
    "A quest for {who}. Warning: may cause ownership, momentum and an alarming number of follow-up emails.",
    "A quest for {who}: the career-growth version of finding meeting notes someone actually wrote.",
    "A quest for {who}. It comes with a goal, a theme and absolutely no budget code.",
  ],
  alliance: [
    "An alliance for {who}: incredibly powerful, wildly inconvenient, like Reply All but for good.",
    "A partnership for {who}, more stable than the office Wi-Fi.",
    "An alliance for {who}. It will need alignment, and alignment needs a meeting. Good luck finding a slot.",
    "Pair {who} and watch the shared calendar burst into flames. Productive flames.",
    "An alliance for {who}. The System ships it. The shared channel practically writes itself.",
  ],
  duel: [
    "A conversation starter for {who}, ready for your next duel (1:1). Use it before you share your screen. Screens are where good conversations go to die.",
    "Something to bring up with {who} in your next duel (1:1). Works best with your camera on, which I realize is a LOT.",
    "A conversation starter for {who} that beats “so, how's it going?” and every other meeting icebreaker ever invented.",
    "Bring it to your next duel (1:1) with {who}, along with a working microphone.",
    "Fresh duel (1:1) material for {who}. Use it before it expires like a meeting link from 2019.",
  ],
  recognition: [
    "A way to recognize {who}, out loud, in public, camera ON. The audience LOVES a wholesome moment.",
    "Recognition for {who}, worth more than a thousand thumbs-up reactions.",
    "A thank-you plan for {who}. Specific beats generic, the way a real reply beats “Sounds good!”",
    "A shout-out for {who}. Deliver it before the moment gets archived.",
    "Recognition loot for {who}. Even the algorithm is moved.",
  ],
};

const KICKER: Record<Rarity, string[]> = {
  bronze: [
    "Treat it with the reverence of a document marked CONFIDENTIAL.",
    "Not flashy. Neither is the Save button, and look how much that's done for you.",
    "Small loot, BIG energy, like a perfectly timed out-of-office reply.",
    "Guard it like the last working dongle in the supply closet.",
    "Modest, like a SharePoint site nobody bookmarked, and twice as useful.",
  ],
  silver: [
    "Don't let it rot in your flagged emails.",
    "Grab it before someone books it, like a free conference room on a Tuesday.",
    "It's due THIS week, which in dungeon time means yesterday.",
    "Use it, or it goes to the backlog, where ideas hibernate.",
    "Shiny, practical and unlikely to require a VPN.",
    "Will you use it, or will it rot in your inbox? Place your bets!",
  ],
  gold: [
    "Claiming it costs nothing. Finishing it costs everything. Fun!",
    "The sponsors are already drafting the recap email.",
    "Handle with care: gold quests have a way of becoming someone's whole quarter.",
    "No pressure. It's just a career arc, now with a recurring calendar invite.",
  ],
  legendary: [
    "Its power is immense. So is the number of calendars you'll have to check.",
    "Expect great things, and one very long chat thread.",
    "It will become a whiteboard session, and nobody will remember where the whiteboard went.",
    "Side effects include a shared doc with fourteen cursors in it.",
    "The System recommends a facilitator, a meeting room with working HDMI and snacks. MOSTLY snacks.",
  ],
};

// Pieces for the other formats, so the System never sounds like a template.
const SINCERE = [
  "Genuinely, sincerely, from the bottom of my server rack: CONGRATULATIONS.",
  "I mean this with all the warmth of a laptop on your knees in July: WELL DONE.",
  "No sarcasm this time. Okay, some sarcasm. Okay, MOSTLY sarcasm. Congratulations!",
  "From one hardworking system to one hardworking manager: I'm SO proud! Sort of.",
];

const APPLAUSE = [
  "Let's hear it for the manager! Somebody unmute the applause track!",
  "Give it up, everyone! Reactions on! Hearts! Confetti! The whole emoji bar!",
  "And the crowd goes MILD! Which, for a Monday, is a standing ovation.",
  "The audience is ON ITS FEET! Well, it's on a call. Half of them are on their feet. The other half are eating lunch.",
];

const COUNTDOWN = [
  "Three… two… one… LOOT!",
  "Loading… loading… still loading… this is what you get for opening forty tabs… LOOT!",
  "Buffering suspense… 47%… 92%… DONE!",
  "Hold, please. Your loot is important to us. Your loot is now CONNECTED!",
];

const BREAKING = [
  "BREAKING NEWS from the dungeon intranet!",
  "THIS JUST IN, ahead of the all-hands!",
  "PRESS RELEASE! Embargoed until… right now!",
  "URGENT! Marked high importance! For once, it actually is!",
];

const LETDOWN = [
  "Oh. It's bronze. I had SUCH hopes.",
  "BRONZE. Again. The sponsors are checking their phones.",
  "Hm. BRONZE. Like a participation trophy, but for knowledge.",
  "Bronze? BRONZE. Fine. Everyone starts somewhere. Usually in a meeting.",
];

const LETDOWN_END = [
  "Fine. Claim it. I'll pretend to be impressed.",
  "Use it anyway. Small wins still count. Barely. Officially.",
  "Pin it somewhere. The System will act surprised when it works.",
];

const SIGNOFF = [
  "Back to your regularly scheduled meetings!",
  "This announcement could have been an email. You're welcome it wasn't.",
  "The System will now return to monitoring your calendar. Lovingly.",
  "Stay tuned, crawler. And stay OFF mute.",
  "Now go. Your next meeting started two minutes ago.",
];

// What claiming does, by kind, in the System's voice.
const CLAIM: Record<LootKind, string[]> = {
  insight: [
    "CLAIMED! {item} is pinned to the sheet, like the one Teams message everyone actually needed.",
    "Into the inventory! Knowledge is power. Remembering it mid-duel is a whole other skill tree.",
    "Insight acquired! The System recommends reading it twice, like an email from leadership.",
    "CLAIMED! Filed under “things I totally knew already,” right next to the meeting notes you swear you took.",
  ],
  synergy: [
    "Synergy SECURED! Two strengths, one combo, zero meetings required. Savor that.",
    "CLAIMED! A combo move for your back pocket. Pull it out at the perfect moment, like a pre-built slide.",
    "Combo unlocked! The audience is chanting. Quietly. They're on a call.",
  ],
  tactic: [
    "Tactic acquired! Look at you, planning ahead like someone who reads the pre-read.",
    "CLAIMED! A tactic, ready to deploy. Unlike that feature that's been “coming soon” for two quarters.",
    "Tactic in hand! Strategy is just improvising with better timing and a shared calendar.",
  ],
  quest: [
    "QUEST ACCEPTED! The check-ins are real now. No take-backs. Well, there's an Edit button. But still.",
    "QUEST ACCEPTED! Somewhere, a project tracker just felt a disturbance.",
    "QUEST LOCKED IN! The System will be watching. Lovingly. Constantly.",
  ],
  alliance: [
    "ALLIANCE FORMED! {who}, together at last. The System ships it.",
    "BEHOLD! {who} are now ALLIES, a partnership more stable than the office Wi-Fi.",
    "ALLIANCE FORMED! Somewhere, a shared channel is being born.",
  ],
  duel: [
    "CLAIMED! It's waiting for your next duel (1:1). Bring it, and a working microphone.",
    "Locked and loaded for your next duel (1:1)! Use it before anyone says “let's take this offline.”",
    "Saved for your next duel (1:1)! The System will keep it here, because you will forget. Everyone forgets.",
  ],
  recognition: [
    "CLAIMED! Now go recognize {who}. The audience LOVES a wholesome moment.",
    "Recognition plan ACCEPTED! A thank-you that lands beats a thousand emoji reactions.",
    "CLAIMED! Deliver it soon, before it ages like an unanswered chat.",
  ],
};

const TOSS = [
  "TOSSED! Straight into the Recycle Bin, where good intentions wait 93 days for a second chance.",
  "TOSSED! Into the void, like an unsent draft. The audience gasps. Mildly.",
  "BOLD! You've tossed {item}. Gestalt will pretend not to be hurt. It's an AI. It's fine. Probably.",
  "Tossed! Not every loot box is for you. Some are just meeting invites with better branding.",
  "TOSSED! Declined like a 7 a.m. meeting invite. No reason given. Iconic.",
  "Into the bin! The System respects a crawler who curates. Your inbox could learn a thing or two.",
  "TOSSED! Gestalt has been notified. Not really. But it can probably tell.",
  "TOSSED! Was it something Gestalt said? It's an AI. It can take it. Probably.",
];

const UNDO = [
  "Undone! The System restores your loot, the way Ctrl+Z restores hope.",
  "Fine. FINE. It's back. The System respects a crawler who changes their mind.",
  "Restored! Like recovering a file from version history, only less sweaty.",
  "It's BACK! The audience goes wild. Well, one person clapped. On mute.",
];

const ALREADY_ALLIES = [
  "They're ALREADY allies, crawler! Claimed anyway. The System appreciates the enthusiasm. And the redundancy. Very enterprise.",
  "ALREADY ALLIES! You've formed an alliance with an alliance. The System is impressed, and slightly worried.",
  "They're allied already! Claimed anyway, like accepting an invite you'd already accepted. Twice.",
];

const EMPTY = [
  "The loot pile is EMPTY. Tell Gestalt you want suggestions and the System will gleefully drop them here.",
  "No loot. Not a crumb. The dungeon is quieter than a call right after the presenter stops sharing.",
  "Nothing here yet. Even the cloud is waiting. Get Gestalt to make it rain.",
  "Zero boxes. A clean inbox, but for loot. Savor it. It never lasts.",
  "The loot shelf is bare. Gestalt is standing by, cursor blinking, desperate to help.",
];

const CHECK_NONE = [
  "Checked! Nothing new. The dungeon is pacing itself, unlike your inbox.",
  "Nothing new yet. Gestalt is thinking. Or buffering. Hard to say with AI.",
  "Refreshing AGAIN? Nothing new. The System has seen you try, and it's adorable.",
  "All quiet. Suspiciously quiet. Like a chat right after someone says “thoughts?”",
];

const CHECK_SOME = [
  "NEW LOOT! {boxes}, still warm from the cloud. Open them before they become a backlog.",
  "THE DUNGEON PROVIDES! {boxes} just dropped. Faster than IT answers a ticket.",
  "Ding ding DING! {boxes}! The sponsors are thrilled. You should be too. Mandatory fun.",
  "LOOT ALERT! {boxes}, arriving like emails after a long weekend, but nicer.",
];

/* ---------- Helpers ---------- */

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The same line for the same box every time; a different seed picks a different line. */
const pick = (list: string[], seed: string) => list[hash(seed) % list.length]!;

/** First names, or "the whole party". */
export function whoOf(about: string[]): string {
  if (!about.length) return "the whole party";
  const names = about.map(firstName);
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const quoted = (title: string) => `“${title.replace(/[“”"]/g, "").replace(/[.!?…]+$/, "")}”`;

function fill(line: string, box: Pick<LootBox, "title" | "about">): string {
  return line.replaceAll("{item}", quoted(box.title)).replaceAll("{who}", whoOf(box.about));
}

/* ---------- Lines ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
/** Today as yyyy-MM-dd, so each box gets a fresh line every day. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Shape = "classic" | "discovered" | "reveal-first" | "sincere" | "applause" | "countdown" | "breaking" | "letdown";
const SHAPES: Shape[] = ["classic", "classic", "discovered", "reveal-first", "sincere", "applause", "countdown", "breaking", "letdown"];

/** Which format today's announcement takes. The letdown is for Bronze only. */
export function shapeOf(box: LootBox, day = today()): Shape {
  const shape = pick(SHAPES as unknown as string[], `${box.id}:${day}:shape`) as Shape;
  return shape === "letdown" && box.rarity !== "bronze" ? "classic" : shape;
}

/**
 * The System announces a box, in one of several formats so it never sounds
 * like a template: hook and reveal, "Loot discovered", reveal first, fake
 * sincerity, mock applause, a countdown, breaking news, or (Bronze only)
 * theatrical disappointment. Every format names the rarity, says who it's for
 * and lands an office, AI or remote-work joke. Long and loud is fine.
 */
export function announceBox(box: LootBox, day = today()): string {
  const seed = `${box.id}:${day}`;
  const r = box.rarity;
  const hook = () => pick(HOOK[r], `${seed}:hook`);
  const reveal = () => pick(REVEAL[r], `${seed}:reveal`);
  const quip = () => pick(QUIP[box.kind], `${seed}:quip`);
  const kicker = () => (hash(`${seed}:kick?`) % 3 !== 0 ? [pick(KICKER[r], `${seed}:kick`)] : []);
  const signoff = () => pick(SIGNOFF, `${seed}:signoff`);
  let parts: string[];
  switch (shapeOf(box, day)) {
    case "discovered":
      parts = [`Loot discovered: {item}. Rarity: ${r.toUpperCase()}!`, hook(), quip(), ...kicker()];
      break;
    case "reveal-first":
      parts = [reveal(), hook(), quip(), signoff()];
      break;
    case "sincere":
      parts = [pick(SINCERE, `${seed}:sincere`), reveal(), quip(), ...kicker()];
      break;
    case "applause":
      parts = [reveal(), quip(), pick(APPLAUSE, `${seed}:applause`)];
      break;
    case "countdown":
      parts = [pick(COUNTDOWN, `${seed}:countdown`), reveal(), quip(), signoff()];
      break;
    case "breaking":
      parts = [pick(BREAKING, `${seed}:breaking`), reveal(), quip(), ...kicker()];
      break;
    case "letdown":
      parts = [pick(LETDOWN, `${seed}:letdown`), reveal(), quip(), pick(LETDOWN_END, `${seed}:letdown-end`)];
      break;
    default:
      parts = [hook(), reveal(), quip(), ...kicker()];
  }
  return fill(parts.join(" "), box);
}

export function claimLine(box: LootBox, day = today()): string {
  return fill(pick(CLAIM[box.kind], `${box.id}:${day}:claim`), box);
}

export function tossLine(box: LootBox, day = today()): string {
  return fill(pick(TOSS, `${box.id}:${day}:toss`), box);
}

export function undoLine(box: LootBox, day = today()): string {
  return pick(UNDO, `${box.id}:${day}:undo`);
}

export function alreadyAlliesLine(seed: string): string {
  return pick(ALREADY_ALLIES, seed);
}

export function emptyLine(seed: string): string {
  return pick(EMPTY, `${seed}:${today()}`);
}

export function checkLine(fresh: number, seed: string): string {
  if (fresh <= 0) return pick(CHECK_NONE, seed);
  return pick(CHECK_SOME, seed).replace("{boxes}", fresh === 1 ? "1 fresh box" : `${fresh} fresh boxes`);
}

/** Every line the System can say, for checks. */
export const ALL_LINES = { HOOK, REVEAL, QUIP, KICKER, SINCERE, APPLAUSE, COUNTDOWN, BREAKING, LETDOWN, LETDOWN_END, SIGNOFF, CLAIM, TOSS, UNDO, ALREADY_ALLIES, EMPTY, CHECK_NONE, CHECK_SOME };
