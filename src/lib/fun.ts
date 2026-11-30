import { create } from "zustand";

// Dungeon-crawl easter eggs: one-time achievements and game-guide quips.
// Purely for fun; managers can switch it off in the footer. Kept in this
// browser only (nothing is saved to OneDrive).

const FUN_KEY = "mordecai.fun";
const SEEN_KEY = "mordecai.achievements";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in embedded players; fall back to this session only.
  }
}

export interface Banner {
  id: number;
  kind: "achievement" | "quip";
  title: string;
  text: string;
  reward?: string;
}

export interface Achievement {
  title: string;
  text: string;
  reward: string;
}

export const ACHIEVEMENTS = {
  "first-crawler": { title: "Party Starter", text: "You recruited your first crawler.", reward: "Bronze Recruitment Box" },
  "first-quest": { title: "Quest Giver", text: "You set your first quest.", reward: "Silver Quest Box" },
  "first-alliance": { title: "Better Together", text: "You formed an alliance.", reward: "Bronze Friendship Box" },
  "first-guild": { title: "Guild Master", text: "You raised your first guild banner.", reward: "Silver Banner Box" },
  "first-note": { title: "Scribe of the Safe Room", text: "You logged your first duel (1:1).", reward: "Bronze Quill Box" },
  "first-recognition": { title: "Morale Boost", text: "You recognized a crawler. The audience approves.", reward: "Gold Fan Box" },
  "first-path": { title: "Pathfinder", text: "You asked a crawler what they want next, and wrote it down.", reward: "Silver Compass Box" },
  "first-campaign": { title: "Campaign Begins", text: "A 90-day campaign is underway. Three floors to clear.", reward: "Gold Map Box" },
  "full-combo": { title: "Full Combo", text: "Solo, Assist and Combo, all recognized for one crawler.", reward: "Platinum Combo Box" },
  "loot-goblin": { title: "Loot Goblin", text: "You claimed your first loot box from Gestalt.", reward: "Sponsor's Gratitude Box" },
  konami: { title: "Cheat Code Detected", text: "The System noticed. It's… impressed?", reward: "Legendary Box of Absolutely Nothing" },
  "nat-20": { title: "Natural 20", text: "Critical success! Your next duel (1:1) goes perfectly.", reward: "Gold Dice Box" },
  "nat-1": { title: "Critical Fumble", text: "Your duel (1:1) runs forty minutes over. Again.", reward: "Participation Box" },
  "annoy-guide": { title: "Annoy the Game Guide", text: "Mordecai would like a word.", reward: "Box of Patience" },
  "off-the-map": { title: "Off the Map", text: "You found a floor that doesn't exist.", reward: "Cartographer's Box" },
  "first-boss-room": { title: "First Boss Room", text: "Your Party cleared its first Boss Room. The loadout is in.", reward: "Gold Boss Key Box" },
  "hive-mind": { title: "Hive Mind", text: "Strong agreement. The Party read the room the same way.", reward: "Silver Synapse Box" },
  "full-clear": { title: "Full Clear", text: "You ran a room in every category of your pack.", reward: "Platinum Floor Box" },
  "called-shot": { title: "Called Shot", text: "Five Matchups logged as went well. Your reads are landing.", reward: "Gold Scope Box" },
  counterpunch: { title: "Counterpunch", text: "The boss pushed back twice, and the Party played both turns.", reward: "Legendary Gauntlet Box" },
  "night-shift": { title: "Night Shift", text: "It's late. Even crawlers need a safe room. Go rest.", reward: "Celestial Pillow Box" },
} satisfies Record<string, Achievement>;

export type AchievementId = keyof typeof ACHIEVEMENTS;

export const QUIPS = [
  "Mordecai here. Rule one of the dungeon: talk to your people before the boss fight.",
  "Pro tip from your game guide: recognition is a free buff. Use it often.",
  "Roll for initiative… or just schedule the duel (1:1).",
  "Every party needs someone who reads the map. Check your Stat sheet.",
  "Safe rooms exist for a reason. So does time off.",
  "The crawlers who survive ask good questions. Try the Coaching tool.",
  "Your party passed its Wisdom check. Probably.",
  "Don't split the party. Unless it's for an alliance.",
  "A good game guide never plays the game for you. Ask before you advise.",
  "No title needed. Every crawler has leadership proficiencies. Check how they lead.",
  "Assists win raids. Recognize the crawler who helped someone else succeed.",
  "Skip session zero and the boss fight gets weird. Align before you act.",
];

/** A light-hearted tabletop class for the domain someone leads with. */
export const DOMAIN_CLASS: Record<string, { cls: string; why: string }> = {
  "Strategic Thinking": { cls: "Wizard", why: "Sees patterns, plans ahead and solves puzzles others can't." },
  Executing: { cls: "Fighter", why: "Shows up, holds the line and gets it done." },
  Influencing: { cls: "Bard", why: "Rallies the party and wins over the crowd." },
  "Relationship Building": { cls: "Cleric", why: "Keeps the party together and everyone standing." },
};

/** A comment for every face of the d20 (index 0 = a roll of 1). */
export const DICE_LINES: string[] = [
  "Critical fumble. You tripped over your own calendar invite, and the audience loved it.",
  "You opened the loot box. It contained one slightly used sticky note.",
  "The goblin in accounting saw that. He's not mad, just disappointed.",
  "You swung a strongly worded email. It was not very effective.",
  "Perception check failed. Someone's been trying to tell you something for weeks. Ask them.",
  "The mimic was a battle (meeting) that could have been an email. Again.",
  "Lucky number, unlucky floor. Take the stairs and keep crawling.",
  "You found a potion of mild competence. Drink responsibly.",
  "Not great, not terrible. Very reply-all energy.",
  "Perfectly average. The System yawns and moves on.",
  "Solid roll. Your party nods approvingly but says nothing.",
  "You disarmed the trap: a double-booked calendar. Nicely done.",
  "Thirteen. The bard insists that's lucky. The bard is wrong a lot.",
  "Insight check passed: the quiet one has the best ideas. Ask them first.",
  "Respectable. The sponsors are starting to notice you.",
  "The dungeon door opened on the first try. Suspicious, but welcome.",
  "Your duel (1:1) lands. Someone actually says \"that's really helpful.\"",
  "Strong roll! The party levels up. Nobody knows how, but the numbers went up.",
  "So close. The audience gasps and the sponsors reach for their wallets.",
  "Natural 20! Critical success. Your next duel (1:1) goes perfectly.",
];

let nextId = 1;

interface FunState {
  enabled: boolean;
  banners: Banner[];
  seen: string[];
  setEnabled: (on: boolean) => void;
  dismiss: (id: number) => void;
  /** Shows an achievement the first time only. */
  achieve: (id: AchievementId) => void;
  /** Shows an achievement every time (dice rolls). */
  announce: (a: Achievement) => void;
  quip: (text?: string, title?: string) => void;
}

function push(set: (fn: (s: FunState) => Partial<FunState>) => void, b: Omit<Banner, "id">) {
  const banner = { ...b, id: nextId++ };
  set((s) => ({ banners: [...s.banners.slice(-2), banner] }));
}

export const useFun = create<FunState>((set, get) => ({
  enabled: read(FUN_KEY) !== "off",
  banners: [],
  seen: (read(SEEN_KEY) ?? "").split(",").filter(Boolean),
  setEnabled: (on) => {
    write(FUN_KEY, on ? "on" : "off");
    set({ enabled: on, banners: on ? get().banners : [] });
  },
  dismiss: (id) => set((s) => ({ banners: s.banners.filter((b) => b.id !== id) })),
  achieve: (id) => {
    const s = get();
    if (!s.enabled || s.seen.includes(id)) return;
    const seen = [...s.seen, id];
    write(SEEN_KEY, seen.join(","));
    set({ seen });
    const a = ACHIEVEMENTS[id];
    push(set, { kind: "achievement", title: a.title, text: a.text, reward: a.reward });
  },
  announce: (a) => {
    if (!get().enabled) return;
    push(set, { kind: "achievement", title: a.title, text: a.text, reward: a.reward });
  },
  quip: (text, title) => {
    if (!get().enabled) return;
    push(set, { kind: "quip", title: title ?? "Your game guide", text: text ?? QUIPS[Math.floor(Math.random() * QUIPS.length)]! });
  },
}));

/** Achievement for a real action, plus the late-night nudge. Safe to call from anywhere. */
export function achieve(id: AchievementId) {
  useFun.getState().achieve(id);
  const h = new Date().getHours();
  if (h >= 22 || h < 5) useFun.getState().achieve("night-shift");
}
