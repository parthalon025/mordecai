import type { BossMoment } from "@/lib/boss-voice";
import type { TeamStage, TeamingPhase } from "@/lib/coaching";
import type { Achievement, AchievementId } from "@/lib/fun";
import type { Rapport } from "@/lib/flex";
import type { LootKind, Rarity } from "@/lib/loot";
import type { PathId } from "@/lib/paths";
import type { Domain } from "@/lib/roster";
import { DUNGEON_LABELS, DUNGEON_LOOK, DUNGEON_WORDS } from "@/lib/skins/dungeon";
import { DUNGEON_FLOURISHES } from "@/lib/skins/dungeon-flourishes";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";

// The Skin: the fiction a Manager sees, as data. A Skin gives its word for
// every glossary term, the labels screens show for fixed sets (Paths, rapport,
// stages, Co-op phases, the rule stack, Loot labels), its look, and
// optionally its flourishes (classes, achievements, quips, the System's lines).
// Callers ask here and never write a game word themselves. The plain words
// live in skins/plain-words.ts; the Dungeon Skin in skins/dungeon*.ts.

/** A Skin's word for one term, as it starts a sentence. */
export interface Word {
  one: string;
  many: string;
  /** Keeps its capital letter mid-sentence ("Boss Room", "Top 5"). */
  proper?: boolean;
}

export type TermId = keyof typeof PLAIN_WORDS;

/** A Skin's word for something, and what it means at work. */
export interface Pair {
  game: string;
  plain: string;
}

/** The labels screens show for fixed sets of things, in this Skin's words. */
export interface Labels {
  // Circles of impact are named by the Company model, not the Skin.
  paths: Record<PathId, Pair>;
  rapport: Record<Rapport, Pair>;
  /** Party stages. */
  stages: Record<TeamStage, string>;
  /** Co-op phases. */
  teaming: Record<TeamingPhase, Pair>;
  /** The culture and values every principle sits on. */
  ruleStack: { culture: Pair; values: Pair };
  lootKinds: Record<LootKind, string>;
  rarities: Record<Rarity, string>;
}

/**
 * The System's lines about Loot boxes. {item} is the box title in quotes,
 * {who} the Crawlers it's about, {boxes} a count of fresh boxes.
 */
export interface AnnouncerLines {
  hook: Record<Rarity, string[]>;
  reveal: Record<Rarity, string[]>;
  quip: Record<LootKind, string[]>;
  kicker: Record<Rarity, string[]>;
  sincere: string[];
  applause: string[];
  countdown: string[];
  breaking: string[];
  /** Bronze only. */
  letdown: string[];
  letdownEnd: string[];
  signoff: string[];
  claim: Record<LootKind, string[]>;
  toss: string[];
  undo: string[];
  alreadyAllies: string[];
  empty: string[];
  checkNone: string[];
  checkSome: string[];
}

/** The game layer's extras, heard only while Dungeon extras are on. */
export interface Flourishes {
  /** A light-hearted class for the Domain someone leads with. */
  classes: Record<Domain, { cls: string; why: string }>;
  achievements: Record<AchievementId, Achievement>;
  quips: string[];
  /** A comment for every face of the d20 (index 0 = a roll of 1). */
  dice: string[];
  /** The System on Loot boxes. */
  announcer: AnnouncerLines;
  /** The System hosting a Boss Room. */
  boss: Record<BossMoment, string[]>;
}

/** The colour tokens src/index.css defines; a Skin sets a value for each. */
export const COLOR_TOKENS = [
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
  "primary", "primary-foreground", "secondary", "secondary-foreground", "muted", "muted-foreground",
  "accent", "accent-foreground", "destructive", "destructive-foreground", "border", "input", "ring",
  "chart-1", "chart-2", "chart-3", "chart-4", "chart-5",
  "sidebar", "sidebar-foreground", "sidebar-primary", "sidebar-primary-foreground",
  "sidebar-accent", "sidebar-accent-foreground", "sidebar-border", "sidebar-ring",
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

/** The icons a Skin may choose from. A Skin names an icon; it never supplies one. */
export const ICONS = ["Castle", "Flag", "Shield", "Swords", "Crosshair", "Dices", "House", "Users", "User", "Handshake", "Target", "Puzzle"] as const;
export type IconName = (typeof ICONS)[number];

/** Where the navigation shows an icon. */
export type IconSlot = "party" | "guilds" | "crawlers" | "alliances" | "tactics" | "encounters";

export interface Look {
  scheme: "light" | "dark";
  tokens: Record<ColorToken, string>;
  /** How the System's banners are set. */
  announcer: { font: "mono" | "sans"; caps: boolean };
  icons: Record<IconSlot, IconName>;
}

export interface Skin {
  id: string;
  name: string;
  words: Record<TermId, Word>;
  labels: Labels;
  look: Look;
  /** Absent for a Skin with no game layer. */
  flourishes?: Flourishes;
}

export const DUNGEON: Skin = { id: "dungeon", name: "Dungeon", words: DUNGEON_WORDS, labels: DUNGEON_LABELS, look: DUNGEON_LOOK, flourishes: DUNGEON_FLOURISHES };

/** Every Skin built into the app, besides Plain. */
export const BUILT_IN_SKINS: readonly Skin[] = [DUNGEON];

/** Plain, the Skin with no game layer: always allowed, whatever the company file lists. */
export const PLAIN = { id: "plain", name: "Plain" } as const;

/** The Skin the Manager sees. */
export function activeSkin(): Skin {
  return DUNGEON;
}

/** A Skin without flourishes has these: every list and record empty. */
const NO_FLOURISHES = { classes: {}, achievements: {}, quips: [], dice: [], announcer: {}, boss: {} } as unknown as Flourishes;

/** The flourishes of the Skin in use, or empty ones when it has none. Only read while Dungeon extras are on, which a Skin without flourishes never is. */
export function skinFlourishes(): Flourishes {
  return activeSkin().flourishes ?? NO_FLOURISHES;
}

/** The Dungeon extras switch: a Skin's flourishes while it is on, none while it is off or when the Skin has none. */
export function flourishesOf(skin: Skin, extrasOn: boolean): Flourishes | null {
  return extrasOn ? (skin.flourishes ?? null) : null;
}

export interface WordOptions {
  /** The plural. */
  many?: boolean;
  /** Mid-sentence: a lower-case first letter unless the word is proper. */
  lower?: boolean;
  /** The plain word follows in parentheses, unless it is the same word. */
  plain?: boolean;
}

const lowerFirst = (w: Word, s: string) => (w.proper ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** "Duel", "Duels", "duel (1:1)", "Battles (meetings)". */
export function word(term: TermId, opts: WordOptions = {}, skin: Skin = activeSkin()): string {
  const w = skin.words[term];
  const p = PLAIN_WORDS[term];
  const pick = (x: Word) => (opts.many ? x.many : x.one);
  const shown = opts.lower ? lowerFirst(w, pick(w)) : pick(w);
  if (!opts.plain) return shown;
  const plain = lowerFirst(p, pick(p));
  return plain.toLowerCase() === shown.toLowerCase() ? shown : `${shown} (${plain})`;
}
