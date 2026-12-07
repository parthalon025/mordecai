import { useMemo } from "react";
import { Gift } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRoster } from "@/hooks/use-team-data";
import { useBossChanges, useBossRooms } from "@/hooks/use-boss";
import { CLAIMS_KEY, LOOT_KEY, useClaims } from "@/hooks/use-loot";
import { fetchLootRaw, setClaim } from "@/lib/loot";
import { BOSS_LOOT_KINDS, parseBossLoot, type BossLootBox } from "@/lib/boss-loot";
import { todayIso } from "@/lib/development";
import { saveImportedRaid } from "@/lib/raid-store";
import { treeFromLoot } from "@/lib/raid-tree";
import type { Room } from "@/lib/boss-types";
import { W } from "@/lib/boss-words";
import { activeSkin } from "@/lib/skin";

/** Gestalt's Boss Rooms loot: room drafts, reference drafts, inject lists and reviews to claim or toss. */
export function BossLoot({ onDraft }: { onDraft: (r: Room) => void }) {
  const raw = useQuery({ queryKey: LOOT_KEY, queryFn: fetchLootRaw });
  const claims = useClaims();
  const roster = useRoster();
  const { rooms } = useBossRooms();
  const changes = useBossChanges();
  const qc = useQueryClient();
  const boxes = useMemo(
    () => (raw.data !== undefined && roster.data ? parseBossLoot(raw.data, roster.data.people.map((p) => p.name), todayIso()) : []),
    [raw.data, roster.data],
  );
  const fresh = boxes.filter((b) => !claims.data?.[b.id]);
  if (!fresh.length) return null;
  const decide = async (b: BossLootBox, status: "claimed" | "tossed") => {
    await setClaim(b.id, { status, on: todayIso() });
    void qc.invalidateQueries({ queryKey: CLAIMS_KEY });
  };
  const claim = async (b: BossLootBox) => {
    const room = rooms.find((r) => r.key === b.room);
    if (b.kind === "room-draft" && b.draft) {
      onDraft({ ...b.draft, key: rooms.some((r) => r.key === b.draft!.key) ? `${b.draft.key}-${b.id}` : b.draft.key });
    } else if (!room) {
      return void toast.error("That room isn't in your library anymore.");
    } else if (b.kind === "reference-draft" && b.reference) {
      await changes.room.mutateAsync({ ...room, referenceType: "judgment", reference: b.reference });
    } else if (b.kind === "inject-list" && b.raid) {
      await changes.room.mutateAsync({ ...room, type: "raid" });
      await saveImportedRaid(room.key, treeFromLoot(room, b.raid));
      void qc.invalidateQueries({ queryKey: ["raid-trees", room.key] });
      toast.success("Injects attached, unlocked. Edit them, then lock the list.");
    } else if (b.kind === "room-review" && b.review) {
      await changes.room.mutateAsync({ ...room, review: b.review });
    }
    await decide(b, "claimed");
  };
  return (
    <section aria-labelledby="boss-loot" className="rounded-lg border border-primary/40 p-3">
      <h4 id="boss-loot" className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Gift aria-hidden="true" className="size-4 text-primary" /> {W("lootBox", true)} for your rooms <span className="rounded bg-amber-500/20 px-1 text-xs">{activeSkin().labels.rarities.legendary}</span>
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
              <Button size="sm" onClick={() => void claim(b)}>
                {k.claim}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void decide(b, "tossed")}>
                Toss
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
