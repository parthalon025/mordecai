import { LOOT_LIMITS, entriesOf, kindWritten, lootDay, partyBoxOf, takeId, type LootBox } from "@/lib/loot";
import { bossBoxOf, bossKindOf, type BossLootBox } from "@/lib/boss-loot";
import { nameKey } from "@/lib/names";
import type { Person } from "@/lib/roster";

// The one reader of Gestalt's Loot file, for ordinary boxes and the four kinds for rooms alike. It sits above loot.ts (what
// an ordinary entry is) and boss-loot.ts (what a Boss Room entry is) so neither imports the other. Everything it reads is
// untrusted: each entry is checked by its kind's rules, then the valid ones are ordered and capped together.

export interface LootRead {
  /** The Party's boxes, newest first. */
  boxes: LootBox[];
  /** The boxes for rooms, newest first. */
  boss: BossLootBox[];
  /** Entries left out: unreadable, failing their kind's checks, or past the 300-box limit. */
  skipped: number;
}

/**
 * Gestalt's boxes, checked against the party. Every entry is checked, the valid ones sorted newest first (by day, then later
 * in the file), the newest 300 kept across both kinds, and only then split by kind. An entry that fails its checks, or falls
 * past the limit, is counted; a valid box of either kind is not.
 */
export function readLoot(raw: unknown, people: Person[], today: string): LootRead {
  const party = new Map(people.map((p) => [nameKey(p.name), p.name]));
  const names = people.map((p) => p.name);
  const seen = new Set<string>();
  const valid: { box: LootBox | BossLootBox; boss: boolean; order: number }[] = [];
  let skipped = 0;
  entriesOf(raw).forEach((entry, order) => {
    if (!entry || typeof entry !== "object") {
      skipped++;
      return;
    }
    const o = entry as Record<string, unknown>;
    const kind = bossKindOf(kindWritten(o));
    if (!kind) {
      const box = partyBoxOf(o, party, seen, order);
      if (box) valid.push({ box, boss: false, order });
      else skipped++;
      return;
    }
    const box = bossBoxOf(o, kind, names, today, lootDay(o));
    if (!box) {
      skipped++;
      return;
    }
    valid.push({ box: { ...box, id: takeId(box.id, ["room", kind, box.room, box.title, box.created], seen, order) }, boss: true, order });
  });
  valid.sort((a, b) => b.box.created.localeCompare(a.box.created) || b.order - a.order);
  const kept = valid.slice(0, LOOT_LIMITS.boxes);
  skipped += valid.length - kept.length;
  return {
    boxes: kept.filter((x) => !x.boss).map((x) => x.box as LootBox),
    boss: kept.filter((x) => x.boss).map((x) => x.box as BossLootBox),
    skipped,
  };
}
