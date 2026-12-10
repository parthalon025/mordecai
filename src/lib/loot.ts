import { namedIn, nameKey, namesMatch } from "@/lib/names";
import { fromModel } from "@/lib/company-model";
import { mutateJson, readJson } from "@/lib/drive";
import { THEME_DOMAIN, type Person } from "@/lib/roster";
import { fromSkin, fill } from "@/lib/skin";
import { localDay } from "@/lib/day";

// Loot boxes (Gestalt's suggestions). Gestalt, the Copilot Studio agent, drops
// suggestions into gestalt-loot.json in the manager's OneDrive. Mordecai shows
// them where they belong; the manager claims or tosses each one, and those
// decisions go to loot-claims.json. Each side writes only its own file, so the
// two never overwrite each other; the one exception is Remove, which deletes
// the boxes that name a Crawler who leaves (ADR 0013). Everything here is
// private to the manager.
//
// Gestalt's file is untrusted input: every field is checked, trimmed and
// capped, names must match the roster, and the text only ever shows as text.

export const LOOT_PATH = "/Team Strengths Tracker/gestalt-loot.json";
export const CLAIMS_PATH = "/Team Strengths Tracker/loot-claims.json";

export const LOOT_LIMITS = { title: 90, text: 600, boxes: 300, idLength: 80 } as const;

export type LootKind = "insight" | "synergy" | "tactic" | "quest" | "alliance" | "duel" | "recognition";
export type Rarity = "bronze" | "silver" | "gold" | "legendary";
export type SheetPlace = "lead" | "grow" | "duel";

export interface LootKindInfo {
  id: LootKind;
  label: string;
  /** What it is, for Gestalt and the handbook. */
  means: string;
  /** Where it shows on a crawler's sheet. */
  place: SheetPlace;
  claim: string;
  /** What claiming does. */
  claimDoes: string;
}

/** Each kind of Loot box, labelled in the Skin in use. */
export const LOOT_KINDS: LootKindInfo[] = fromSkin(({ labels: { lootKinds: KIND_WORDS } }) => [
  { id: "insight", label: KIND_WORDS.insight, means: "Something worth knowing about how they tend to work.", place: "lead", claim: "Keep", claimDoes: "Keeps it on their sheet." },
  { id: "synergy", label: KIND_WORDS.synergy, means: fill("How two strengths work together, in one {crawler} or between {crawler:many}."), place: "lead", claim: "Keep", claimDoes: "Keeps it on their sheet." },
  { id: "tactic", label: KIND_WORDS.tactic, means: "A specific way to lead them in a situation.", place: "lead", claim: "Keep", claimDoes: "Keeps it on their sheet." },
  { id: "quest", label: KIND_WORDS.quest, means: "A growth goal they could lead with one of their top themes.", place: "grow", claim: fill("Start as {quest}"), claimDoes: fill("Opens their {quest} with the idea filled in; it's claimed when you save.") },
  { id: "alliance", label: KIND_WORDS.alliance, means: fill("Two {crawler:many} who could partner, and why."), place: "grow", claim: fill("Form {alliance}"), claimDoes: fill("Records the {alliance} in the roster.") },
  { id: "duel", label: KIND_WORDS.duel, means: fill("A question to ask in your next {duel:plain}."), place: "duel", claim: fill("Add to next {duel}"), claimDoes: fill("Lists it for your next {duel} until you log one.") },
  { id: "recognition", label: KIND_WORDS.recognition, means: "A way to recognize them that fits their strengths.", place: "duel", claim: "Plan it", claimDoes: "Lists it until you log a recognition." },
]);

export const KIND: Record<LootKind, LootKindInfo> = fromSkin(() => Object.fromEntries(LOOT_KINDS.map((k) => [k.id, k])) as Record<LootKind, LootKindInfo>);

export interface RarityInfo {
  id: Rarity;
  label: string;
  rule: string;
}

/** Rarity comes from what a box is, never from what Gestalt says it is. */
export const RARITIES: RarityInfo[] = fromSkin(({ labels: { rarities } }) => [
  { id: "legendary", label: rarities.legendary, rule: fill("About two or more {crawler:many}, or the whole {party}.") },
  { id: "gold", label: rarities.gold, rule: fill("{Quest:a} idea for one {crawler}.") },
  { id: "silver", label: rarities.silver, rule: fill("Something to do with one {crawler} this week: {duel:a,plain} question, a recognition idea or a tactic.") },
  { id: "bronze", label: rarities.bronze, rule: fill("Something to know about one {crawler}: an insight or {synergy:a}.") },
]);

export function rarityOf(kind: LootKind, about: string[]): Rarity {
  if (about.length !== 1) return "legendary";
  if (kind === "quest") return "gold";
  if (kind === "duel" || kind === "recognition" || kind === "tactic") return "silver";
  return "bronze";
}

/** The ids of the company's Principles, the only ones a Loot box may name. */
export const PRINCIPLE_IDS: string[] = fromModel((m) => m.principles.map((p) => p.id));
/** A Principle id from the Company model. */
export type LootPrinciple = string;

export interface LootBox {
  id: string;
  /** yyyy-MM-dd, or "" if Gestalt didn't say. */
  created: string;
  /** Crawler names exactly as in the roster. Empty means the whole party. */
  about: string[];
  kind: LootKind;
  title: string;
  text: string;
  themes: string[];
  principle: LootPrinciple | "";
  rarity: Rarity;
}

/* ---------- Reading Gestalt's file ---------- */

// wording-ok: words Gestalt may write for "everyone", read and never shown
const PARTY_WORDS = new Set(["party", "everyone", "all", "whole party", "the party"]);
/** A word Gestalt writes for the whole Party ("everyone", "Party"), in any case and spacing: never a person's name. */
const isPartyWord = (n: string) => PARTY_WORDS.has(nameKey(n));

const KIND_ALIASES: Record<string, LootKind> = {
  insight: "insight",
  observation: "insight",
  synergy: "synergy",
  combo: "synergy",
  tactic: "tactic",
  tip: "tactic",
  quest: "quest",
  goal: "quest",
  alliance: "alliance",
  pairing: "alliance",
  partnership: "alliance",
  duel: "duel",
  question: "duel",
  "1:1": "duel",
  recognition: "recognition",
  recognize: "recognition",
};

// Control characters, zero-width marks and text-direction overrides never show.
const unsafe = (c: number) => c < 9 || (c > 10 && c < 32) || c === 127 || (c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069);

/** Plain, single-spaced text: no control characters, no markdown markers, no links. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const t = Array.from(v)
    .filter((ch) => !unsafe(ch.codePointAt(0)!))
    .join("")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/^\s*(#{1,6}|[-*•])\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A box's date: a day Gestalt wrote, kept as written, or the Manager's local day of a timestamp; "" for anything else. */
const isoDay = (v: unknown): string => (typeof v === "string" ? localDay(v) : "");

/** The one date rule, for every kind of box: the day under `created`, `date` or `createdOn`; "" when there is none. */
export const lootDay = (o: Record<string, unknown>): string => isoDay(o.created ?? o.date ?? o.createdOn);

/** What kind an entry says it is, in any case, under `kind` or `type`; "" when it says none. */
export const kindWritten = (o: Record<string, unknown>): string => (typeof o.kind === "string" ? o.kind : typeof o.type === "string" ? o.type : "").trim().toLowerCase();

// Stable id for a box without a usable one, so a claim sticks to the same box.
function derivedId(parts: string[]): string {
  let h = 0x811c9dc5;
  const s = parts.join("\u0001");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `auto-${(h >>> 0).toString(16).padStart(8, "0")}`;
}

/** What an id an entry wrote must look like to be kept: letters, digits and . _ : -, up to LOOT_LIMITS.idLength long. */
const WRITTEN_ID = new RegExp(`^[A-Za-z0-9._:-]{1,${LOOT_LIMITS.idLength}}$`);

/** The id an entry wrote, as written ("" when it wrote none). takeId decides whether it is usable. */
export const idWritten = (o: Record<string, unknown>): string => (typeof o.id === "string" ? o.id : "");

/**
 * The one id rule, for every kind of box: the id an entry wrote is kept when it is usable (WRITTEN_ID, after trimming) and no
 * earlier box in the file took it; otherwise the box gets one made from its parts, so a claim sticks to the same box. A box
 * without a usable id is read, not left out, whichever kind it is. Marks the id taken.
 */
export function takeId(written: string, parts: string[], seen: Set<string>, order: number): string {
  const w = written.trim();
  let id = WRITTEN_ID.test(w) ? w : "";
  if (!id || seen.has(id)) id = derivedId(parts);
  while (seen.has(id)) id = `${id}-${order}`;
  seen.add(id);
  return id;
}

const THEME_BY_LOWER: Record<string, string> = Object.fromEntries(Object.keys(THEME_DOMAIN).map((t) => [t.toLowerCase(), t]));

const LIST_KEYS = ["boxes", "loot", "suggestions", "items"];

/** The key an object-shaped file keeps its boxes under: the first of LIST_KEYS that holds a list. */
const listKey = (raw: unknown): string | undefined =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? LIST_KEYS.find((k) => Array.isArray((raw as Record<string, unknown>)[k])) : undefined;

/** The entries of Gestalt's file, whatever shape it took: a bare list, or an object holding one. */
export function entriesOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const key = listKey(raw);
  return key ? ((raw as Record<string, unknown>)[key] as unknown[]) : [];
}

/** The names a box says it is about, as Gestalt wrote them, under any of the field names it has used. */
function askedNames(o: Record<string, unknown>): string[] {
  const aboutRaw = o.about ?? o.crawlers ?? o.people ?? o.names ?? o.crawler ?? o.person;
  return (Array.isArray(aboutRaw) ? aboutRaw : typeof aboutRaw === "string" ? [aboutRaw] : []).filter((n): n is string => typeof n === "string" && !!n.trim());
}

const aboutAnyOf = (entry: unknown, names: readonly string[]) =>
  !!entry && typeof entry === "object" && askedNames(entry as Record<string, unknown>).some((n) => names.some((x) => namesMatch(x, n)));

/** Fields that hold a label, a date or a theme name, never words about a person: a Theme can share a first name ("Harmony"), so they are not read for names. */
const NOT_WORDS = new Set(["id", "kind", "type", "created", "date", "createdOn", "themes", "theme", "rarity", "principle", "room", "domain"]);

/** Every string in a value as written, under any field name but NOT_WORDS, however deep: Gestalt's words arrive under several field names, a Boss Room box keeps its own in a payload. */
function stringsIn(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) stringsIn(x, out);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!NOT_WORDS.has(k)) stringsIn(x, out);
  return out;
}

/**
 * Whether a box names any of these people (ADR 0013): in the names it says it is about, or anywhere in its words, by Remove's text rule
 * (names.ts). `stay` is everyone who stays: their names are never found alone. Party-wide boxes that name no one stay.
 */
const namesAnyOf = (entry: unknown, names: readonly string[], stay: readonly string[]) =>
  aboutAnyOf(entry, names) || (!!entry && typeof entry === "object" && stringsIn(entry).some((s) => namedIn(s, names, { keep: stay })));

/** Every person Gestalt's file (read raw, any shape) says its boxes are about: names only, never the words it writes for the whole Party. */
export function lootNamesIn(raw: unknown): string[] {
  return entriesOf(raw).flatMap((e) => (e && typeof e === "object" ? askedNames(e as Record<string, unknown>).filter((n) => !isPartyWord(n)) : []));
}

/** How many boxes in Gestalt's file (read raw, any shape) name any of these people, in what they are about or anywhere in their words. `stay` is everyone who stays (required: leaving it out would delete a stayer's boxes). */
export function lootNaming(raw: unknown, names: readonly string[], stay: readonly string[]): number {
  return entriesOf(raw).filter((e) => namesAnyOf(e, names, stay)).length;
}

/**
 * Remove (ADR 0013): Gestalt's file without the boxes that name these people, in what they are about or anywhere in their words (a box
 * about two people goes whole). Gestalt's file is Gestalt's: this is the one write the app makes to it, and only when a box names one of
 * them. Every other field and box is kept. `stay` is everyone who stays.
 */
export async function removeLootNaming(names: readonly string[], stay: readonly string[] = []): Promise<void> {
  if (lootNaming(await fetchLootRaw(), names, stay) === 0) return;
  return mutateJson<unknown>(LOOT_PATH, { boxes: [] }, (cur) => {
    const withoutLeavers = (xs: unknown[]) => xs.filter((e) => !namesAnyOf(e, names, stay));
    if (Array.isArray(cur)) return withoutLeavers(cur);
    const key = listKey(cur);
    return key ? { ...(cur as Record<string, unknown>), [key]: withoutLeavers((cur as Record<string, unknown>)[key] as unknown[]) } : cur;
  });
}

/** A box one entry makes, before the reader gives it its final id: the id the entry wrote and what a derived id is made from. */
export interface Checked<B extends { id: string }> {
  box: Omit<B, "id">;
  written: string;
  parts: string[];
}

/**
 * One ordinary entry of Gestalt's file, checked against the party: the box it makes, or null when it is unreadable, about
 * someone who isn't in the party, names a Principle the company doesn't have, or is a partnership of other than two people.
 * A pure check of the one entry: the reader (loot-reader.ts) decides which kind an entry is, gives every box its id, sorts,
 * caps and counts what is left out.
 */
export function partyBoxOf(o: Record<string, unknown>, party: ReadonlyMap<string, string>): Checked<LootBox> | null {
  const text = cleanText(o.text ?? o.detail ?? o.body ?? o.suggestion, LOOT_LIMITS.text);
  if (!text) return null;
  const kind: LootKind = KIND_ALIASES[kindWritten(o)] ?? "insight";

  const asked = askedNames(o);
  const partyWide = asked.length === 0 || asked.some(isPartyWord);
  const about = partyWide ? [] : [...new Set(asked.map((n) => party.get(nameKey(n))).filter((n): n is string => !!n))];
  // Boxes about people who aren't in the party (any more) stay out.
  if (!partyWide && about.length === 0) return null;
  if (kind === "alliance" && about.length !== 2) return null;
  const title = cleanText(o.title ?? o.name ?? o.headline, LOOT_LIMITS.title) || cleanText(text.split(/(?<=[.!?])\s/)[0], LOOT_LIMITS.title);
  const themes = [
    ...new Set(
      (Array.isArray(o.themes) ? o.themes : typeof o.themes === "string" ? o.themes.split(",") : [])
        .map((t) => (typeof t === "string" ? THEME_BY_LOWER[t.trim().toLowerCase()] : undefined))
        .filter((t): t is string => !!t),
    ),
  ].slice(0, 6);
  // A Principle the company's model doesn't have is invalid input: the box is held back.
  const named = o.principle !== undefined && o.principle !== null && o.principle !== "";
  const pr = typeof o.principle === "string" ? o.principle.trim().toLowerCase() : "";
  const principle = PRINCIPLE_IDS.find((id) => id.toLowerCase() === pr);
  if (named && !principle) return null;
  const created = lootDay(o);
  return { box: { created, about, kind, title, text, themes, principle: principle ?? "", rarity: rarityOf(kind, about) }, written: idWritten(o), parts: [kind, about.join("|"), title, text, created] };
}

export async function fetchLootRaw(): Promise<unknown> {
  return readJson<unknown>(LOOT_PATH, { boxes: [] });
}

/* ---------- The manager's decisions ---------- */

export type ClaimStatus = "claimed" | "tossed";

export interface Claim {
  status: ClaimStatus;
  /** yyyy-MM-dd */
  on: string;
}

export type Claims = Record<string, Claim>;

function normalizeClaims(raw: unknown): Claims {
  const out: Claims = {};
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>).claims : undefined;
  if (!src || typeof src !== "object") return out;
  for (const [id, v] of Object.entries(src as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const c = v as Record<string, unknown>;
    if ((c.status === "claimed" || c.status === "tossed") && typeof c.on === "string") out[id] = { status: c.status, on: isoDay(c.on) };
  }
  return out;
}

export async function fetchClaims(): Promise<Claims> {
  return normalizeClaims(await readJson<unknown>(CLAIMS_PATH, {}));
}

/** Set or clear (null) the decision on one box. */
export function setClaim(id: string, claim: Claim | null): Promise<void> {
  return mutateJson<Record<string, unknown>>(CLAIMS_PATH, { version: 1, claims: {} }, (cur) => {
    const claims = { ...normalizeClaims(cur) };
    if (claim) claims[id] = claim;
    else delete claims[id];
    return { ...cur, version: 1, claims };
  });
}

/* ---------- What to show where ---------- */

export interface LootView {
  /** Unopened: not yet claimed or tossed. */
  fresh: LootBox[];
  /** Claimed and still useful: kept insights, a duel question before the next duel, a recognition still to give. */
  kept: (LootBox & { claimedOn: string })[];
}

export interface LootContext {
  /** Last duel note date per crawler (yyyy-MM-dd). */
  lastDuel: (name: string) => string;
  /** Last recognition date per crawler (yyyy-MM-dd). */
  lastRecognition: (name: string) => string;
}

/** Whether a claimed box still belongs on screen. */
function stillUseful(b: LootBox, on: string, ctx: LootContext): boolean {
  if (b.kind === "quest" || b.kind === "alliance") return false;
  if (b.kind === "duel") return b.about.some((n) => !(ctx.lastDuel(n) >= on));
  if (b.kind === "recognition") return b.about.some((n) => !(ctx.lastRecognition(n) >= on));
  return true;
}

/**
 * Boxes for one place. `person` limits it to boxes about them; without it,
 * `inScope` limits party-wide views to the crawlers on screen.
 */
export function lootView(
  boxes: LootBox[],
  claims: Claims,
  ctx: LootContext,
  opts: { person?: string; kinds?: LootKind[]; inScope?: (name: string) => boolean; partyWideOnly?: boolean },
): LootView {
  const fits = (b: LootBox) => {
    if (opts.kinds && !opts.kinds.includes(b.kind)) return false;
    if (opts.person) return b.about.includes(opts.person);
    if (opts.partyWideOnly) return b.about.length === 0;
    return b.about.length === 0 || !opts.inScope || b.about.some(opts.inScope);
  };
  const fresh: LootBox[] = [];
  const kept: (LootBox & { claimedOn: string })[] = [];
  for (const b of boxes) {
    if (!fits(b)) continue;
    const c = claims[b.id];
    if (!c) fresh.push(b);
    else if (c.status === "claimed" && stillUseful(b, c.on, ctx)) kept.push({ ...b, claimedOn: c.on });
  }
  return { fresh, kept };
}

/** The theme to lead a quest idea with: the first one it names from their top 10. */
export function questLeadTheme(b: LootBox, p: Person): string {
  return b.themes.find((t) => p.themes.some((x) => x.theme === t && x.rank <= 10)) ?? "";
}
