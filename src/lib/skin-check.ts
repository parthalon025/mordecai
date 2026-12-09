import type { BossMoment } from "@/lib/boss-voice";
import type { TeamStage, TeamingPhase } from "@/lib/coaching";
import type { Rapport } from "@/lib/flex";
import type { Achievement, AchievementId } from "@/lib/fun";
import type { LootKind, Rarity } from "@/lib/loot";
import type { PathId } from "@/lib/paths";
import { DOMAINS } from "@/lib/roster";
import { TEXT_LIMIT, isObj, lengthProblems, placeholderProblems, problem } from "@/lib/file-problems";
import { BADGE_NAMES, COLOR_TOKENS, DIE_FACES, FIXED_BADGE_LABELS, ICON_SLOTS, hasPlaceholder } from "@/lib/skin";
import type { AnnouncerLines, Flourishes, FlourishLines, Labels, Look, Pair, Skin, Word } from "@/lib/skin";
import { SKIN_ICONS } from "@/lib/skin-icons";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";
import { listOf } from "@/lib/text";

// The one check every Skin goes through: the built-in Skins (tests/gen/skin.ts runs it on each registered
// one) and a company file's own Skins (readCompanyFile runs it on each). It walks the whole shape the app
// reads (skin.ts's Skin) and lists every problem in plain words, naming each place by its path in the
// Skin ("look.tokens.primary"); a Skin with any problem is never used. The problems a company file has too
// (a missing or unknown field, text that isn't text, too long or with a placeholder no Skin fills in) are
// worded by file-problems.ts, the same as the company file's reader words them.

export type SkinRead = { ok: true; skin: Skin } | { ok: false; problems: string[] };

/** Collects the problems of one Skin, named by `owner` ("the Skin "Castle"", or its place in a company file). */
class Problems {
  list: string[] = [];
  constructor(readonly owner: string) {}
  /** The value at `at`, as a sentence's subject: `"look.scheme" of the Skin "Castle"`. */
  of(at: string) {
    return `"${at}" of ${this.owner}`;
  }
  /** A problem with the value at `at`, as the sentence's subject: `"look.scheme" of the Skin "Castle" …`. */
  at(at: string, rest: string) {
    this.add(`${this.of(at)} ${rest}`);
  }
  missing(at: string) {
    this.add(problem.missing(this.owner, at));
  }
  add(...problems: string[]) {
    this.list.push(...problems);
  }
}

/** Checks the value at a path of the Skin. */
type Check = (v: unknown, at: string, p: Problems) => void;

const join = (at: string, key: string) => (at ? `${at}.${key}` : key);

/**
 * Every key of a union, listed once for the check to walk: the typecheck fails when the list misses one,
 * or names one the union doesn't have.
 */
const every =
  <K extends string>() =>
  <const L extends readonly K[]>(list: L & ([K] extends [L[number]] ? unknown : "lists every key")): readonly string[] =>
    list;

/** What the text may hold in braces: nothing (it's shown as it is), the glossary's terms (filled in when it's read), or a count's own. */
type Braces = "none" | "terms" | "count";

/** What a count of the top rarity fills in (this-week's rarityCount): the count, the rarity's name, and it lower-cased. */
const COUNT_OWN = ["{n}", "{name}", "{lower}"];

// A Skin's text is untrusted (a company file's Skins), and every screen shows it as text. It is words only:
// no tag (an angle bracket opens or closes one) and no link (a scheme's "//", a script or data address, a web address).
const MARKUP = /[<>]/;
const LINK = /\b[a-z][a-z0-9+.-]*:\/\/|\b(?:javascript|vbscript|data|file|blob|mailto|tel):(?=\S)|\bwww\.[a-z0-9]/i;
const WORDS_ONLY = "A Skin's text is words only: no links, markup or code.";

/** Text up to `limit` characters, holding `braces`; blank text is missing. */
function text(limit: number, braces: Braces = "none", own: readonly string[] = []): Check {
  return (v, at, p) => {
    if (typeof v !== "string") return p.add(problem.notText(p.of(at)));
    if (!v.trim()) return p.missing(at);
    p.add(...lengthProblems(v, p.of(at), limit));
    if (MARKUP.test(v)) p.at(at, `has markup in it. ${WORDS_ONLY}`);
    if (LINK.test(v)) p.at(at, `has a link in it. ${WORDS_ONLY}`);
    if (braces === "none" && hasPlaceholder(v)) p.at(at, "has a placeholder. A Skin's words and labels are shown as they are, so they hold none.");
    if (braces === "terms") p.add(...placeholderProblems(v, p.of(at), own));
    if (braces === "count") {
      if (!v.includes("{n}")) p.at(at, "doesn't say {n}, where the count goes.");
      for (const [ph] of v.matchAll(/\{[^{}]*\}/g))
        if (!COUNT_OWN.includes(ph)) p.at(at, `has ${ph}, which a count doesn't fill in. It can say ${listOf(COUNT_OWN)}.`);
    }
  };
}

const NAME = text(TEXT_LIMIT.name);

/** Whether a name is words only and fits (no markup, link or placeholder): the check a Skin's own name goes through, for text shown in the app's voice. */
export function isSkinName(name: string): boolean {
  const p = new Problems("");
  NAME(name, "name", p);
  return p.list.length === 0;
}
const LINE = text(TEXT_LIMIT.text, "terms");
const TITLE = text(TEXT_LIMIT.name, "terms");

const bool: Check = (v, at, p) => {
  if (typeof v !== "boolean") p.at(at, "should be true or false.");
};

function oneOf(values: readonly string[]): Check {
  return (v, at, p) => {
    if (typeof v !== "string" || !values.includes(v)) p.at(at, `should be ${listOf(values.map((x) => `"${x}"`), "or")}.`);
  };
}

/** An id, up to the limit every id in a company file has. */
const id: Check = (v, at, p) => {
  if (typeof v !== "string") return p.add(problem.notText(p.of(at)));
  if (!v.trim()) return p.missing(at);
  p.add(...lengthProblems(v, p.of(at), TEXT_LIMIT.id));
  if (!/^[a-z][a-z0-9-]*$/.test(v)) p.at(at, "should be a lower-case id: letters, digits and hyphens, starting with a letter.");
};

const ICON_NAMES = Object.keys(SKIN_ICONS);
const icon: Check = (v, at, p) => {
  // The allow-list's own names only: a name the map inherits ("constructor") is no icon.
  if (typeof v !== "string" || !Object.hasOwn(SKIN_ICONS, v)) p.at(at, `isn't one of the icons a Skin may use: ${listOf(ICON_NAMES)}.`);
};

// A colour is the one thing of a Skin that reaches the page's styles, so it is an oklch colour in range,
// written the ways CSS writes one, and nothing else: no other function, no url(), no second declaration.
const NUM = String.raw`(\d+(?:\.\d*)?|\.\d+)`;
const OKLCH = new RegExp(String.raw`^oklch\(\s*${NUM}(%?)\s+${NUM}\s+${NUM}(?:deg)?\s*(?:\/\s*${NUM}(%?)\s*)?\)$`);
/** A number up to `max`, or up to 100 when it's a percentage; one left out is fine. */
const upTo = (n: string | undefined, max: number, percent = "") => n === undefined || Number(n) <= (percent ? 100 : max);
const colour: Check = (v, at, p) => {
  const m = typeof v === "string" ? OKLCH.exec(v) : null;
  if (!m || !upTo(m[1], 1, m[2]) || !upTo(m[3], 0.5) || !upTo(m[4], 360) || !upTo(m[5], 1, m[6]))
    p.at(at, "isn't an oklch colour like oklch(0.62 0.13 230): lightness 0 to 1 (or 0% to 100%), chroma 0 to 0.5, hue 0 to 360, and an opacity after a slash if it needs one.");
};

/** An object with exactly these fields; the ones in `optional` may be left out. */
function obj(fields: Record<string, Check>, optional: readonly string[] = []): Check {
  return (v, at, p) => {
    if (!isObj(v)) return p.add(problem.notObject(p.of(at)));
    for (const k of Object.keys(v)) if (!Object.hasOwn(fields, k)) p.add(problem.unknownField(p.owner, join(at, k)));
    for (const [k, check] of Object.entries(fields)) {
      if (v[k] === undefined) {
        if (!optional.includes(k)) p.missing(join(at, k));
      } else check(v[k], join(at, k), p);
    }
  };
}

/** An object with one field for each key, each checked the same way. */
const record = (keys: readonly string[], check: Check): Check => obj(Object.fromEntries(keys.map((k) => [k, check])));

/** A list of lines: at least one, or exactly `count`. */
function lines(check: Check, count?: number): Check {
  return (v, at, p) => {
    if (!Array.isArray(v)) return p.add(problem.notList(p.of(at)));
    if (count !== undefined && v.length !== count) p.at(at, `has ${v.length} lines. It needs ${count}, one for each face of the die.`);
    else if (!v.length) p.at(at, "has no lines. Give it at least one.");
    v.forEach((x, i) => check(x, `${at}[${i}]`, p));
  };
}

const WORD = obj({ one: NAME, many: NAME, proper: bool } satisfies Record<keyof Word, Check>, ["proper"]);
const PAIR = obj({ game: NAME, plain: NAME } satisfies Record<keyof Pair, Check>);

const RARITIES = every<Rarity>()(["legendary", "gold", "silver", "bronze"]);
const LOOT_KINDS = every<LootKind>()(["insight", "synergy", "tactic", "quest", "alliance", "duel", "recognition"]);

/** The names the picker gives its other icons, lower-cased: a Skin's own name for an icon can't be one of them. */
const FIXED_NAMES = new Set(Object.values(FIXED_BADGE_LABELS).map((n) => n.toLowerCase()));

/** A name for each badge icon the Skin words. Each is its own, and none is a fixed icon's: two with one name would show one choice twice in the picker. */
const BADGES: Check = (v, at, p) => {
  const before = p.list.length;
  record(BADGE_NAMES, NAME)(v, at, p);
  if (p.list.length > before || !isObj(v)) return;
  // Told apart in any case, so "Flag" and "flag" are one name; the first spelling is the one reported.
  const byName = new Map<string, string[]>();
  for (const k of BADGE_NAMES) {
    const name = (v[k] as string).trim();
    // name-ok: a badge icon name, not a person
    if (FIXED_NAMES.has(name.toLowerCase())) p.at(join(at, k), `is "${name}", which the picker already gives another icon. Give each badge its own name.`);
    // name-ok: a badge icon name, not a person
    byName.set(name.toLowerCase(), [...(byName.get(name.toLowerCase()) ?? []), name]);
  }
  for (const [first, ...more] of byName.values()) if (more.length) p.at(at, `gives more than one badge the name "${first}". Give each badge its own name.`);
};

const LABELS = obj({
  paths: record(every<PathId>()(["specialist", "lead", "guide", "crossroads"]), PAIR),
  rapport: record(every<Rapport>()(["natural", "complement", "flex"]), PAIR),
  stages: record(every<TeamStage>()(["forming", "storming", "norming", "performing"]), NAME),
  teaming: record(every<TeamingPhase>()(["align", "act", "adapt"]), PAIR),
  ruleStack: obj({ culture: PAIR, values: PAIR } satisfies Record<keyof Labels["ruleStack"], Check>),
  lootKinds: record(LOOT_KINDS, NAME),
  rarities: record(RARITIES, NAME),
  badges: BADGES,
  branch: NAME,
  rarityCount: text(TEXT_LIMIT.name, "count"),
} satisfies Record<keyof Labels, Check>);

const LOOK = obj({
  scheme: oneOf(["light", "dark"]),
  tokens: record(COLOR_TOKENS, colour),
  announcer: obj({ font: oneOf(["mono", "sans"]), caps: bool } satisfies Record<keyof Look["announcer"], Check>),
  logo: icon,
  icons: record(ICON_SLOTS, icon),
} satisfies Record<keyof Look, Check>);

/** The placeholders the System's Loot lines fill in themselves (loot-announcer), besides the glossary's terms. */
const ANNOUNCER_OWN = ["{item}", "{who}", "{boxes}", "{RARITY}"];
const ANNOUNCED = lines(text(TEXT_LIMIT.text, "terms", ANNOUNCER_OWN));
const BY_RARITY = record(RARITIES, ANNOUNCED);
const BY_KIND = record(LOOT_KINDS, ANNOUNCED);
const ANNOUNCER = obj({
  hook: BY_RARITY,
  reveal: BY_RARITY,
  quip: BY_KIND,
  kicker: BY_RARITY,
  sincere: ANNOUNCED,
  applause: ANNOUNCED,
  countdown: ANNOUNCED,
  breaking: ANNOUNCED,
  letdown: ANNOUNCED,
  letdownEnd: ANNOUNCED,
  signoff: ANNOUNCED,
  discovered: ANNOUNCED,
  claim: BY_KIND,
  toss: ANNOUNCED,
  undo: ANNOUNCED,
  alreadyAllies: ANNOUNCED,
  empty: ANNOUNCED,
  checkNone: ANNOUNCED,
  checkSome: ANNOUNCED,
} satisfies Record<keyof AnnouncerLines, Check>);

const ACHIEVEMENT = obj({ title: TITLE, text: LINE, reward: TITLE } satisfies Record<keyof Achievement, Check>);
const FLOURISHES = obj({
  classes: record(DOMAINS, obj({ cls: TITLE, why: LINE })),
  achievements: record(
    every<AchievementId>()([
      "first-crawler", "first-quest", "first-alliance", "first-guild", "first-note", "first-recognition", "first-path", "first-campaign", "full-combo", "loot-goblin",
      "konami", "nat-20", "nat-1", "annoy-guide", "off-the-map", "first-boss-room", "hive-mind", "full-clear", "called-shot", "counterpunch", "night-shift",
    ]),
    ACHIEVEMENT,
  ),
  quips: lines(LINE),
  dice: lines(LINE, DIE_FACES),
  announcer: ANNOUNCER,
  boss: record(every<BossMoment>()(["open", "vote", "countdown", "reveal", "close", "contested", "scattered", "reaction", "moved"]), lines(LINE)),
  lines: record(
    every<keyof FlourishLines>()(["start", "back", "world", "quietWeek", "story", "lateNight", "loading", "logoTitle", "newLoot", "noNewLoot", "lootDrops", "announcer"]),
    LINE,
  ),
} satisfies Record<keyof Flourishes, Check>);

const SKIN = obj(
  {
    id,
    name: NAME,
    product: NAME,
    words: record(Object.keys(PLAIN_WORDS), WORD),
    labels: LABELS,
    look: LOOK,
    flourishes: FLOURISHES,
    voice: NAME,
    wording: obj({ fiction: lines(NAME), capitalOnly: lines(NAME) } satisfies Record<keyof NonNullable<Skin["wording"]>, Check>, ["fiction", "capitalOnly"]),
  } satisfies Record<keyof Skin, Check>,
  ["flourishes", "voice", "wording"],
);

/**
 * Reads a Skin: a built-in one, or one a company file defines (all of its text untrusted). Lists every
 * problem in plain words, naming the Skin by its name, or by `place` when it has none it can be named by
 * ("Skin 2 of "skins""); a Skin with any problem gives none. The Skin it gives is a copy, all data.
 */
export function readSkin(raw: unknown, place = "the Skin"): SkinRead {
  if (!isObj(raw)) return { ok: false, problems: [problem.notObject(place)] };
  // Named by its name only when the name itself has no problem.
  const name = new Problems(place);
  NAME(raw.name, "name", name);
  const p = new Problems(name.list.length ? place : `the Skin "${raw.name as string}"`);
  SKIN(raw, "", p);
  return p.list.length ? { ok: false, problems: p.list } : { ok: true, skin: structuredClone(raw) as unknown as Skin };
}
