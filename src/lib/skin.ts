import type { BossMoment } from "@/lib/boss-voice";
import type { TeamStage, TeamingPhase } from "@/lib/coaching";
import type { Achievement, AchievementId } from "@/lib/fun";
import type { Rapport } from "@/lib/flex";
import type { LootKind, Rarity } from "@/lib/loot";
import type { PathId } from "@/lib/paths";
import type { Domain } from "@/lib/roster";
import { follow } from "@/lib/follow";
import type { IconName } from "@/lib/skin-icons";
import { SKINS, START_SKIN } from "@/lib/skins";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";
import { capitalize } from "@/lib/text";

// The Skin: the fiction a Manager sees, as data. A Skin gives its word for
// every glossary term, the labels screens show for fixed sets (Paths, rapport,
// stages, Co-op phases, the rule stack, Loot labels), its look, and
// optionally its flourishes (classes, achievements, quips, the announcer's lines).
// Callers ask here and never write a game word themselves. Each Skin is one
// folder in skins/, listed by the registry (skins/index.ts); this module names
// none of them. The plain words (skins/plain-words.ts) are the reference
// vocabulary: the term ids, and the meaning a Skin's word is glossed with. The
// Skin in use can switch while the app runs (runOnSkin), so read it when it's needed.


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

/**
 * The Guild badge icons a Skin names, by the id a badge is saved under ("icon:flag"). The id names the icon and
 * never changes; the Skin gives the name the picker shows. The picker's other icons keep one name in every Skin.
 */
export const BADGE_NAMES = ["flag", "shield", "crown", "castle"] as const;
export type BadgeName = (typeof BADGE_NAMES)[number];

/** The picker's other icons, by id, with the one name each has in every Skin. */
export const FIXED_BADGE_LABELS = {
  swords: "Crossed swords",
  axe: "Axe",
  hammer: "Hammer",
  skull: "Skull",
  ghost: "Ghost",
  bomb: "Bomb",
  flame: "Flame",
  zap: "Lightning",
  wand: "Wand",
  sparkles: "Sparkles",
  gem: "Gem",
  diamond: "Diamond",
  key: "Key",
  trophy: "Trophy",
  star: "Star",
  target: "Target",
  rocket: "Rocket",
  compass: "Compass",
  map: "Map",
  mountain: "Mountain",
  anchor: "Anchor",
  globe: "Globe",
  sun: "Sun",
  moon: "Moon",
  snowflake: "Snowflake",
  leaf: "Leaf",
  feather: "Feather",
  bird: "Bird",
  heart: "Heart",
  handshake: "Handshake",
  brain: "Brain",
  lightbulb: "Lightbulb",
  flask: "Flask",
  briefcase: "Briefcase",
  building: "Building",
  network: "Org chart",
} as const;
export type FixedBadge = keyof typeof FIXED_BADGE_LABELS;
export type BadgeKey = BadgeName | FixedBadge;

/**
 * Every icon the Guild badge picker offers, in its order: the Skin's four named icons and the fixed ones.
 * The picker (guild-badge.tsx) lists these and shows an icon for each; readSkin keeps a Skin's names off
 * the fixed ones, so no two radios share an accessible name. tests/gen/skin.ts pins that this lists each key once.
 */
export const BADGE_KEYS: readonly BadgeKey[] = [
  "flag", "shield", "swords", "axe", "hammer", "crown", "castle", "skull", "ghost", "bomb", "flame", "zap", "wand", "sparkles", "gem", "diamond",
  "key", "trophy", "star", "target", "rocket", "compass", "map", "mountain", "anchor", "globe", "sun", "moon", "snowflake", "leaf", "feather",
  "bird", "heart", "handshake", "brain", "lightbulb", "flask", "briefcase", "building", "network",
];

/** The name the picker gives an icon: the Skin's word for one it words, else the fixed one. */
export const badgeLabel = (key: BadgeKey, badges: Labels["badges"]): string => (key in FIXED_BADGE_LABELS ? FIXED_BADGE_LABELS[key as FixedBadge] : badges[key as BadgeName]);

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
  /** What the Guild badge picker calls the icons a Skin names, each its own. */
  badges: Record<BadgeName, string>;
  /** One branch of a Raid walked in its after-action review, as Paths not taken name them. */
  branch: string;
  /** How This week counts fresh boxes of the top rarity: {n} the count, {name} the rarity's label as it is, {lower} in lower case. */
  rarityCount: string;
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
  /** "Loot discovered": {RARITY} is the rarity, in capitals. */
  discovered: string[];
  claim: Record<LootKind, string[]>;
  toss: string[];
  undo: string[];
  alreadyAllies: string[];
  empty: string[];
  checkNone: string[];
  checkSome: string[];
}

/** One-off lines screens show in the Skin's voice, only while the extras switch is on; each has a plain stand-in on the screen. */
export interface FlourishLines {
  /** The intake wizard's last button ("Get started" without). */
  start: string;
  /** What's new's close button ("Back to {product}" without). */
  back: string;
  /** What the handbook's subtitle calls the game layer (the product's name without). */
  world: string;
  /** This week with nothing to do. */
  quietWeek: string;
  /** The footer's note on where the Skin's theme comes from. */
  story: string;
  /** The footer, late at night. */
  lateNight: string;
  /** While the Party's strengths load. */
  loading: string;
  /** The top bar logo's title (the product's name without). */
  logoTitle: string;
  /** The toast after checking Gestalt's file, with new boxes and without (no toast title without). */
  newLoot: string;
  noNewLoot: string;
  /** After the System's line on an empty Loot card: where boxes drop. */
  lootDrops: string;
  /** The handbook glossary's entry for the System, in a Skin that has one. */
  announcer: string;
}

/** The faces of the d20 the extras switch rolls: a Skin with flourishes gives a dice line for each. */
export const DIE_FACES = 20;

/** The game layer's extras, heard only while the extras switch is on. */
export interface Flourishes {
  /** A light-hearted class for the Domain someone leads with. */
  classes: Record<Domain, { cls: string; why: string }>;
  achievements: Record<AchievementId, Achievement>;
  quips: string[];
  /** A comment for every face of the d20, DIE_FACES of them (index 0 = a roll of 1). */
  dice: string[];
  /** The System on Loot boxes. */
  announcer: AnnouncerLines;
  /** The System hosting a Boss Room. */
  boss: Record<BossMoment, string[]>;
  lines: FlourishLines;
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

/** Where the navigation shows an icon; a Skin names one for each. */
export const ICON_SLOTS = ["party", "guilds", "crawlers", "alliances", "tactics", "encounters"] as const;
export type IconSlot = (typeof ICON_SLOTS)[number];

export interface Look {
  scheme: "light" | "dark";
  tokens: Record<ColorToken, string>;
  /** How the System's banners are set. */
  announcer: { font: "mono" | "sans"; caps: boolean };
  /** The icon in the top bar's logo, beside the product's name. */
  logo: IconName;
  icons: Record<IconSlot, IconName>;
}

export interface Skin {
  id: string;
  name: string;
  /** The product's name as this Skin shows it: the top bar, the page title, What's new, and {product} in prose. */
  product: string;
  words: Record<TermId, Word>;
  labels: Labels;
  look: Look;
  /**
   * Absent for a Skin with no game layer. Its text may name the Skin's words with {term} placeholders
   * ({theSystem}, {crawler:many}), filled in when it's read (flourishesOf, skinFlourishes).
   */
  flourishes?: Flourishes;
  /** The fiction's voice, as Gestalt's rulebook names it ("a D&D voice"). Absent for a Skin in plain words. */
  voice?: string;
  /**
   * For the wording checks, which keep a Skin's own words (where it differs from the plain Skin's words and
   * labels, its classes and its product name) out of every other Skin's text (tests/wording/game-words.mjs).
   * They read those from the Skin itself; this says only what they can't tell. Absent for a Skin with nothing to add.
   */
  wording?: {
    /**
     * The fiction's words, said in its flourishes or anywhere else ("loot", "safe room"). One written with a
     * capital is a name ("Platinum", "The System"): it counts only as written or in capitals ("PLATINUM"), like the product's name.
     */
    fiction?: string[];
    /** Its words that are ordinary English in lower case, and its own only with their capital ("Path": "a path forward" is everyday English). */
    capitalOnly?: string[];
  };
}

/** The built-in Skin with this id (the registry's, skins/index.ts), or undefined when the app has none. */
export function builtInSkin(id: string): Skin | undefined {
  return SKINS.find((s) => s.id === id);
}

let COMPANY_SKINS: readonly Skin[] = [];

/** Records the company file's own Skins, as read (company-store, with each file it loads). */
export function knowCompanySkins(skins: readonly Skin[]): void {
  COMPANY_SKINS = skins;
}

/**
 * Every Skin the app knows: the built-in ones, then the company file's own (none until it loads). Text
 * saved in a Skin's words (a campaign's quest) may have been saved in any of them, not only the one in use.
 */
export function knownSkins(): readonly Skin[] {
  return [...SKINS, ...COMPANY_SKINS];
}

let SKIN: Skin = START_SKIN;
const listeners = new Set<() => void>();

/**
 * The Skin the Manager sees: the registry's start Skin until their choice is read with the company file
 * (company-store), then whatever runOnSkin last set. Read it when it's needed; a value kept from when a
 * module first loaded wouldn't follow a switch (use fromSkin).
 */
export function activeSkin(): Skin {
  return SKIN;
}

/** Makes this the Skin the Manager sees, and tells everyone who subscribed. */
export function runOnSkin(skin: Skin): void {
  if (skin === SKIN) return;
  SKIN = skin;
  for (const l of [...listeners]) l();
}

/**
 * What `read` gives with `skin` in use, without switching: for text that leaves the app (emails,
 * Character sheet downloads, Copilot briefs), read on the plain Skin whatever Skin the Manager is on.
 * Nobody hears a switch, and the Skin in use is back when it returns.
 */
export function onSkin<T>(skin: Skin, read: () => T): T {
  const was = SKIN;
  SKIN = skin;
  try {
    return read();
  } finally {
    SKIN = was;
  }
}

/** Hears every switch of Skin (for React, with useSyncExternalStore). Returns how to stop. */
export function subscribeSkin(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A module-level list or record worked out from the Skin in use, which follows runOnSkin (see follow). */
export function fromSkin<T extends object>(read: (skin: Skin) => T): T {
  return follow(() => [SKIN], () => read(SKIN));
}

/** A Skin without flourishes has these: every list and record empty. */
const NO_FLOURISHES = { classes: {}, achievements: {}, quips: [], dice: [], announcer: {}, boss: {}, lines: {} } as unknown as Flourishes;

/** The flourishes of the Skin in use, or empty ones when it has none. Only read while the extras switch is on, which a Skin without flourishes never is. */
export function skinFlourishes(): Flourishes {
  return filled(activeSkin()) ?? NO_FLOURISHES;
}

/** The extras switch: a Skin's flourishes while it is on, none while it is off or when the Skin has none. */
export function flourishesOf(skin: Skin, extrasOn: boolean): Flourishes | null {
  return extrasOn ? filled(skin) : null;
}

const FILLED = new WeakMap<Skin, Flourishes>();

/**
 * A Skin's flourishes with its words filled in, once per Skin, or null when it has none. Their own
 * placeholders ({item}, {who}, {boxes}, {RARITY}) name no glossary term, so they're left for whoever says the line.
 */
function filled(skin: Skin): Flourishes | null {
  if (!skin.flourishes) return null;
  let f = FILLED.get(skin);
  if (!f) {
    f = mapStrings(skin.flourishes, (s) => fillText(s, skin, false));
    FILLED.set(skin, f);
  }
  return f;
}

/**
 * Every string in a list or record (any depth) put through `each`, which also gets where the string sits
 * (".a[2].b"); the shape is kept. The one walk over prose in lists and records (fillAll, the flourishes,
 * the logic suites' scans).
 */
export function mapStrings<T>(o: T, each: (s: string, where: string) => string, where = ""): T {
  if (typeof o === "string") return each(o, where) as T;
  if (Array.isArray(o)) return o.map((x, i) => mapStrings(x, each, `${where}[${i}]`)) as T;
  if (o && typeof o === "object" && !(o instanceof Map) && !(o instanceof Set))
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, mapStrings(v, each, `${where}.${k}`)])) as T;
  return o;
}

/** The product's name in the Skin in use (see Skin.product). */
export function productName(skin: Skin = activeSkin()): string {
  return skin.product;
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

/** A label pair as screens name it: "Guide (explore people management)", or the word once when both say the same. */
export function pairName(game: string, plain: string): string {
  return plain.toLowerCase() === game.toLowerCase() ? game : `${game} (${plain.charAt(0).toLowerCase()}${plain.slice(1)})`;
}

const PLACEHOLDER = /\{([A-Za-z0-9]+)((?: [a-z][a-z-]*)*)(?::([a-z,]+))?\}/g;

/**
 * Prose written once, in the Skin's words: each {term} placeholder becomes the Skin's word for that
 * glossary term. {crawler} is the word mid-sentence and {Crawler} starts a sentence; after a colon,
 * "many" gives the plural, "plain" adds the plain word in parentheses (a game word's "duel (1:1)"), "a"
 * puts "a" or "an" ahead of it ({Crawler:a} starts a sentence: "A crawler"), and "own" makes it
 * possessive ({crawler:many,own}: "crawlers'", "people's"). Words after the term, inside the braces, come
 * before the plain word ({Duel prep:plain}: "Duel prep (1:1)", or "1:1 prep" with the plain word). {product} (or {Product},
 * {product:own}) is the product's name, which is the Skin's too (Skin.product). An unknown term throws: a placeholder is
 * never shown. As a tag (fill`Ask each {crawler} about ${goal}.`) it fills
 * only the text written here, never a value put into it: names and notes are never read as placeholders.
 */
export function fill(text: string, skin?: Skin): string;
export function fill(text: TemplateStringsArray, ...values: unknown[]): string;
export function fill(text: string | TemplateStringsArray, ...rest: unknown[]): string {
  if (typeof text !== "string") return text.reduce((out, s, i) => out + fillText(s, activeSkin()) + (i < rest.length ? String(rest[i]) : ""), "");
  return fillText(text, (rest[0] as Skin | undefined) ?? activeSkin());
}

const possessive = (w: string, own: boolean) => (own ? `${w}${w.endsWith("s") ? "'" : "'s"}` : w);

/** Term ids renamed since company files could use them, by old id: a file written before a rename still reads. */
const RENAMED: Record<string, TermId> = { dungeonExtras: "extras" };

/** The term a placeholder's name means, its first letter lowered and an old id mapped to its new one. */
const termOf = (name: string): string => {
  const t = name.charAt(0).toLowerCase() + name.slice(1);
  return Object.hasOwn(RENAMED, t) ? RENAMED[t]! : t;
};

/** Fills text in a Skin's words; `strict` throws on a placeholder that names no term, otherwise it's left as written. */
function fillText(text: string, skin: Skin, strict = true): string {
  return text.replace(PLACEHOLDER, (whole: string, name: string, after: string, mods = "") => {
    const term = termOf(name) as TermId;
    const opts = mods.split(",");
    if ((term as string) === "product") return possessive(`${skin.product}${after}`, opts.includes("own"));
    // The Skin's own words only: a name every object has ("{constructor}") is no term.
    if (!Object.hasOwn(skin.words, term)) {
      if (!strict) return whole;
      throw new Error(`No glossary term "${name}" to fill in: ${text}`);
    }
    const a = opts.includes("a");
    const how = { many: opts.includes("many"), lower: a || name.charAt(0) === name.charAt(0).toLowerCase() };
    const shown = word(term, how, skin);
    const both = word(term, { ...how, plain: opts.includes("plain") }, skin);
    // "Duel (1:1)" with "prep" after it reads "Duel prep (1:1)".
    const w = both === shown ? shown + after : `${shown}${after}${both.slice(shown.length)}`;
    const own = possessive(w, opts.includes("own"));
    return a ? withArticle(own, name.charAt(0) !== name.charAt(0).toLowerCase()) : own;
  });
}

/** "a crawler", "an org"; with `capital`, "A crawler", "An org" to start a sentence. */
export function withArticle(text: string, capital = false): string {
  const article = /^[aeiou]/i.test(text) ? "an" : "a";
  return `${capital ? capitalize(article) : article} ${text}`;
}

/** Every string in a list or record of prose, filled in (see fill). */
export function fillAll<T>(o: T, skin: Skin = activeSkin()): T {
  return mapStrings(o, (s) => fillText(s, skin));
}

/** The placeholders in this text that name no glossary term ("{player}"), which fill would refuse; none when every one is known. */
export function unknownPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].filter(([, name]) => {
    const term = termOf(name!);
    return term !== "product" && !Object.hasOwn(PLAIN_WORDS, term);
  }).map((m) => m[0]);
}

/** True when this text has a {term} placeholder, known or not. */
export function hasPlaceholder(text: string): boolean {
  return new RegExp(PLACEHOLDER.source).test(text);
}

/** True when the Skin has a game word of its own for some term; the plain Skin, whose words are all the plain ones, has none. */
export function hasGameWords(skin: Skin = activeSkin()): boolean {
  return (Object.keys(skin.words) as TermId[]).some((t) => !isPlainWord(t, skin));
}

/**
 * A label that says what a game word means, where the Skin's word needs it: "Buff (at their best)"
 * with a game word, "At its best" with the plain word, which already says it.
 */
export function glossed(term: TermId, text: string, gloss: string, skin: Skin = activeSkin()): string {
  return isPlainWord(term, skin) ? text : `${text} (${gloss})`;
}

/** True when the Skin's word for this term is the plain word, so a gloss that explains it would repeat it. */
export function isPlainWord(term: TermId, skin: Skin = activeSkin()): boolean {
  return skin.words[term].one === PLAIN_WORDS[term].one;
}

/**
 * Short forms of word() for text built from parts. Read them when the text is built, never when a
 * module loads: the Skin can switch while the app runs.
 */
/** The Skin's word mid-sentence: "loadout", "Boss Room" (proper words keep their capitals), "work scenarios". */
export const midWord = (term: TermId, many = false) => word(term, { lower: true, many });
/** The Skin's word starting a sentence or a label: "Loadout", "Boss Rooms", "Top-3 votes". */
export const labelWord = (term: TermId, many = false) => word(term, { many });
/** The Skin's word all in lower case, even where it keeps its capitals: "vote 1", "first vote". */
export const lowerWord = (term: TermId, many = false) => word(term, { many }).toLowerCase();
/** A number of a term, mid-sentence: "1 crawler", "3 crawlers", "3 people". */
export const termCount = (n: number, term: TermId) => `${n} ${midWord(term, n !== 1)}`;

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
