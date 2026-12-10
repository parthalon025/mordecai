import { cleanText, idWritten, lootDay, type Checked } from "@/lib/loot";
import { themeFrom } from "@/lib/boss-engine";
import { CATEGORY_IDS } from "@/lib/boss-content";
import { DOMAINS, type Domain } from "@/lib/roster";
import { APPROACH_IDS, type ApproachId, type ApproachOption, type Pressure, type RaidPlan, type ReferenceSummary, type Room, type RoomCategory } from "@/lib/boss-types";
import { PRESSURES } from "@/lib/boss-engine";
import { fromSkin, labelWord, midWord } from "@/lib/skin";

// Gestalt's Boss Rooms loot: four kinds, each tied to a room key, in the same
// gestalt-loot.json as other loot. Everything here is untrusted input: text
// only, capped, and checked before it reaches the editor.

export type BossLootKind = "room-draft" | "reference-draft" | "inject-list" | "room-review";

/** Gestalt's kinds of loot for rooms, described in the Skin's words. */
export const BOSS_LOOT_KINDS: { id: BossLootKind; label: string; means: string; claim: string }[] = fromSkin(() => [
  { id: "room-draft", label: "Room draft", means: `A new ${midWord("bossRoom")} in the template's fields.`, claim: "Open in the editor" },
  { id: "reference-draft", label: "Reference draft", means: "Top 3 strengths with one-line reasons and a phase note, for a Judgment reference.", claim: "Attach as reference" },
  { id: "inject-list", label: "Inject list", means: `${labelWord("reaction", true)} for a ${midWord("raid")}, each in a ${midWord("normal")} and a ${midWord("heroic")} version, per approach.`, claim: `Attach to the ${midWord("raid")}` },
  { id: "room-review", label: "Room review", means: "Pass or fail on the judgment rules (no right answer; doesn't point to one strength), with notes.", claim: "Show on the room" },
]);

export interface BossLootBox {
  id: string;
  created: string;
  kind: BossLootKind;
  room: string;
  title: string;
  draft?: Room;
  reference?: ReferenceSummary;
  raid?: Partial<RaidPlan>;
  review?: NonNullable<Room["review"]>;
}

const o = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const a = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const dom = (v: unknown): Domain | null => (DOMAINS as string[]).includes(String(v)) ? (v as Domain) : null;

function namesIn(text: string, names: string[]): boolean {
  const t = text.toLowerCase();
  return names.some((n) => n.trim().length > 2 && t.includes(n.toLowerCase()));
}

/** The Boss Room kind an entry's written kind (lower-cased, trimmed) names, or null when it is not one of the four. */
export const bossKindOf = (written: string): BossLootKind | null => BOSS_LOOT_KINDS.find((k) => k.id === written)?.id ?? null;

/**
 * One Boss Room entry of Gestalt's file, checked: the box it makes, or null when its payload is unusable or it names a
 * Crawler. A pure check of the one entry: the reader (loot-reader.ts) decides which entries come here, gives every box its id
 * (bossBoxWithId finishes a room draft's key from it), sorts, caps and counts what is left out. The day is lootDay's, as for
 * every kind; a box that wrote no usable id is read and gets a derived one, as an ordinary box does.
 */
export function bossBoxOf(box: Record<string, unknown>, kind: BossLootKind, rosterNames: string[], today: string): Checked<BossLootBox> | null {
  const created = lootDay(box);
  const room = cleanText(box.room, 120);
  const title = cleanText(box.title, 120);
  const p = o(box.payload);
  const base = { created, kind, room, title };
  const checked = (made: Omit<BossLootBox, "id">): Checked<BossLootBox> => ({ box: made, written: idWritten(box), parts: ["room", kind, room, title, created] });
  // A box that names a crawler is left out: Boss Rooms loot is about rooms, never people.
  if (namesIn(JSON.stringify(box), rosterNames)) return null;
  if (kind === "room-draft") {
    const approaches: ApproachOption[] = a(p.approaches)
      .slice(0, 4)
      .map((x, i) => ({ id: APPROACH_IDS[i], text: cleanText(o(x).text, 200), domain: dom(o(x).domain) ?? DOMAINS[i] }));
    if (approaches.length !== 4 || !cleanText(p.happening, 1200)) return null;
    const category = (CATEGORY_IDS as string[]).includes(String(p.category)) ? (p.category as RoomCategory) : "customer-escalation";
    return checked({
      ...base,
      draft: {
        // A draft with no room key gets one from its final id (bossBoxWithId): the id is not known here.
        key: room,
        source: "gestalt",
        title: cleanText(p.title, 120) || title,
        category,
        role: "general",
        pressures: a(p.pressures).filter((x): x is Pressure => (PRESSURES as readonly string[]).includes(String(x))).slice(0, 3),
        happening: cleanText(p.happening, 1200),
        involved: cleanText(p.involved, 300),
        stakes: cleanText(p.stakes, 300),
        success: cleanText(p.success, 300),
        constraints: cleanText(p.constraints, 300),
        approaches,
        type: "single",
        referenceType: "none",
        updated: today,
      },
    });
  }
  if (kind === "reference-draft") {
    const top = a(p.top)
      .slice(0, 3)
      .map((x) => ({ theme: themeFrom(o(x).theme), reason: cleanText(o(x).reason, 200) }))
      .filter((x) => x.theme);
    if (top.length !== 3 || new Set(top.map((x) => x.theme)).size !== 3 || !room) return null;
    return checked({ ...base, reference: { points: Object.fromEntries(top.map((x, i) => [x.theme, 3 - i])), top, phaseNote: cleanText(p.phaseNote, 300), label: "gestalt" } });
  }
  if (kind === "inject-list") {
    if (!room) return null;
    const reactions = a(p.reactions)
      .slice(0, 3)
      .map((x, i) => {
        const r = o(x);
        const set = (v: unknown) => ({ inject: cleanText(o(v).inject, 400), source: cleanText(o(v).source, 80) || "An email", presses: dom(o(v).presses) ?? DOMAINS[i] });
        return { id: `r${i + 1}`, approaches: a(r.approaches).map(String).filter((z): z is ApproachId => (APPROACH_IDS as string[]).includes(z)), likely: set(r.likely), dangerous: set(r.dangerous) };
      })
      .filter((r) => r.likely.inject && r.dangerous.inject);
    if (!reactions.length) return null;
    const map = Object.fromEntries(APPROACH_IDS.map((ap) => [ap, reactions.find((r) => r.approaches.includes(ap))?.id ?? reactions[0].id])) as Record<ApproachId, string>;
    const counter = a(p.counterOptions)
      .slice(0, 4)
      .map((x, i) => ({ id: APPROACH_IDS[i], text: cleanText(o(x).text, 200), domain: dom(o(x).domain) ?? DOMAINS[i] }));
    return checked({
      ...base,
      raid: {
        map,
        reactions: reactions.map(({ id: rid, likely, dangerous }) => ({ id: rid, likely, dangerous })),
        ...(counter.length === 4 ? { counterOptions: counter } : {}),
        ...(cleanText(p.merge, 400) ? { merge: cleanText(p.merge, 400) } : {}),
        locked: false,
      },
    });
  }
  if (kind === "room-review") {
    if (!room) return null;
    const notes = a(p.rules)
      .slice(0, 6)
      .map((x) => ({ rule: cleanText(o(x).rule, 80), pass: o(x).pass === true, note: cleanText(o(x).note, 300) }))
      .filter((x) => x.rule);
    if (!notes.length) return null;
    return checked({ ...base, review: { pass: notes.every((n) => n.pass), notes, date: created || today } });
  }
  return null;
}

/** The box once the reader has given it its final id: a room draft that has no room key opens under `gestalt-` and that id. */
export function bossBoxWithId(box: Omit<BossLootBox, "id">, id: string): BossLootBox {
  const draft = box.draft && !box.draft.key ? { ...box.draft, key: `gestalt-${id}` } : box.draft;
  return { ...box, id, ...(draft ? { draft } : {}) };
}
