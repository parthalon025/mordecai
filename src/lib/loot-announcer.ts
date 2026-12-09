import { firstName } from "@/lib/roster";
import type { LootBox } from "@/lib/loot";
import { activeSkin, fill as inSkin, fromSkin, skinFlourishes, type AnnouncerLines } from "@/lib/skin";

// The Skin's announcer ({theSystem}, in a Skin with flourishes), announcing your loot: a smug, theatrical host
// who finds modern office life (meetings, Teams, AI, inboxes, remote work) hilarious.
// It needles the manager and the workday, never the crawler a box is about:
// crawlers only ever appear as the lucky recipients. Every line is original.
// Shown only while the extras switch is on; plain wording otherwise.
//
// An announcement is built from parts, so it stays lively: an opening hook,
// the reveal, a quip about that kind of loot, and (most of the time) a closing
// jab. Each box keeps the same line for the day and gets a new one tomorrow.
// Placeholders: {item} the box title in quotes, {who} the crawlers it's about,
// {RARITY} its rarity as the Skin names it, in capitals.
// Common loot is announced as suspiciously important; the top rarity as
// dangerously inconvenient. No sentence starts with {who}, which can be
// "the whole party".

// The announcer's lines come from the Skin in use. They are only read while
// the extras switch is on, which a Skin without flourishes never is.
const lines = <K extends keyof AnnouncerLines>(k: K): AnnouncerLines[K] => fromSkin(() => skinFlourishes().announcer[k] ?? ([] as unknown as AnnouncerLines[K]));
const HOOK = lines("hook");
const REVEAL = lines("reveal");
const QUIP = lines("quip");
const KICKER = lines("kicker");
const SINCERE = lines("sincere");
const APPLAUSE = lines("applause");
const COUNTDOWN = lines("countdown");
const BREAKING = lines("breaking");
const LETDOWN = lines("letdown");
const LETDOWN_END = lines("letdownEnd");
const SIGNOFF = lines("signoff");
const DISCOVERED = lines("discovered");
const CLAIM = lines("claim");
const TOSS = lines("toss");
const UNDO = lines("undo");
const ALREADY_ALLIES = lines("alreadyAllies");
const EMPTY = lines("empty");
const CHECK_NONE = lines("checkNone");
const CHECK_SOME = lines("checkSome");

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

/** First names, or "the whole party" in the Skin's words. */
export function whoOf(about: string[]): string {
  if (!about.length) return inSkin("the whole {party}");
  const names = about.map(firstName);
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const quoted = (title: string) => `“${title.replace(/[“”"]/g, "").replace(/[.!?…]+$/, "")}”`;

function fill(line: string, box: Pick<LootBox, "title" | "about" | "rarity">): string {
  return line
    .replaceAll("{item}", quoted(box.title))
    .replaceAll("{who}", whoOf(box.about))
    .replaceAll("{RARITY}", activeSkin().labels.rarities[box.rarity].toUpperCase());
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
      parts = [pick(DISCOVERED, `${seed}:discovered`), hook(), quip(), ...kicker()];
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
