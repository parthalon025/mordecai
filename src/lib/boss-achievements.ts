import { achieve } from "@/lib/fun";
import { STARTER_ROOMS } from "@/lib/boss-content";
import type { RaidMetrics, Reveal } from "@/lib/boss-engine";
import type { Session } from "@/lib/boss-types";

/** Achievements earned at a reveal. achieve() is quiet when the extras switch is off. */
export function celebrateReveal(s: Session, rv: Reveal, all: Session[], raid: RaidMetrics | null): void {
  if (rv.votes > 0) achieve("first-boss-room");
  if (rv.agreement === "Strong") achieve("hive-mind");
  // K7: earned by playing through both turns of a Raid, never by a share moving.
  if (raid && s.moves.some((m) => m.id === "counter-2")) achieve("counterpunch");
  const role = s.room.role;
  const packCats = new Set(STARTER_ROOMS.filter((r) => r.role === role).map((r) => r.category));
  const ran = new Set([...all, s].filter((x) => x.revealedAt || x.id === s.id).filter((x) => x.room.role === role).map((x) => x.room.category));
  if (packCats.size > 0 && [...packCats].every((c) => ran.has(c))) achieve("full-clear");
}
