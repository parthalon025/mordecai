import { Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBossRooms } from "@/hooks/use-boss";
import { useBossLootActions, useClaims, useLoot } from "@/hooks/use-loot";
import { BOSS_LOOT_KINDS } from "@/lib/boss-loot";
import type { Room } from "@/lib/boss-types";
import { activeSkin, labelWord } from "@/lib/skin";

/** Gestalt's Boss Rooms loot: room drafts, reference drafts, inject lists and reviews to claim or toss. */
export function BossLoot({ onDraft }: { onDraft: (room: Room, saved: () => void) => void }) {
  const { loot } = useLoot();
  const claims = useClaims();
  const { rooms } = useBossRooms();
  const actions = useBossLootActions();
  const fresh = (loot?.boss ?? []).filter((b) => !claims.data?.[b.id]);
  if (!fresh.length) return null;
  return (
    <section aria-labelledby="boss-loot" className="rounded-lg border border-primary/40 p-3">
      <h4 id="boss-loot" className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Gift aria-hidden="true" className="size-4 text-primary" /> {labelWord("lootBox", true)} for your rooms <span className="rounded bg-amber-500/20 px-1 text-xs">{activeSkin().labels.rarities.legendary}</span>
      </h4>
      <ul className="space-y-2">
        {fresh.map((b) => {
          const k = BOSS_LOOT_KINDS.find((x) => x.id === b.kind)!;
          const room = rooms.find((r) => r.key === b.room);
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{k.label}:</span>
              <span className="min-w-0 flex-1">
                {b.title || b.draft?.title}
                {room ? ` · ${room.title}` : ""}
                {b.review ? ` · ${b.review.pass ? "passes" : "needs changes"}` : ""}
                {b.reference ? ` · ${b.reference.top.map((t) => t.theme).join(", ")}` : ""}
              </span>
              <Button size="sm" onClick={() => void actions.claim(b, onDraft)}>
                {k.claim}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void actions.toss(b)}>
                Toss
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
