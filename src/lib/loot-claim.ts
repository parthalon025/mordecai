import { alreadyAlliesLine, claimLine, tossLine, undoLine } from "@/lib/loot-announcer";
import { questLeadTheme, type Claim, type Claims, type ClaimStatus, type LootBox } from "@/lib/loot";
import { localToday } from "@/lib/day";
import { personHref, type Roster } from "@/lib/roster";
import { BOSS_LOOT_KINDS, type BossLootBox } from "@/lib/boss-loot";
import type { Room } from "@/lib/boss-types";
import type { QuestDraft } from "@/lib/store";
import { fill } from "@/lib/skin";

// What claiming or tossing a Loot box does, and the note shown with it: the
// announcer's voice while the extras switch is on, plain words otherwise. The
// useLootActions hook carries out the step (navigation, saves, toasts) for the Party's
// boxes, and useBossLootActions for Boss Rooms boxes.

export interface LootNote {
  title: string;
  description: string;
}

export type ClaimStep =
  /** A Quest idea about one Crawler: open their Quest with it filled in; it's claimed when the Quest is saved. */
  | { kind: "quest"; draft: QuestDraft; href: string }
  /** An Alliance idea for two Crawlers already allied: claim it, no second Alliance. */
  | { kind: "already-allies"; note: LootNote }
  /** An Alliance idea for two Crawlers: record the Alliance, then claim it. */
  | { kind: "ally"; a: string; b: string; formed: LootNote; failed: string }
  /** Anything else: claim it. */
  | { kind: "claim"; note: LootNote };

const pairKey = (xs: string[]) => [...xs].map((x) => x.toLowerCase()).sort().join("|");

export function claimStep(box: LootBox, roster: Roster | undefined, voice: boolean): ClaimStep {
  if (box.kind === "quest" && box.about.length === 1) {
    const name = box.about[0]!;
    const person = roster?.people.find((p) => p.name === name);
    return {
      kind: "quest",
      draft: { person: name, goal: box.title, approach: box.text, leadTheme: person ? questLeadTheme(box, person) : "", lootId: box.id, box },
      href: `${personHref(name)}#crawler-grow`,
    };
  }
  if (box.kind === "alliance" && box.about.length === 2) {
    const [a, b] = box.about as [string, string];
    const already = (roster?.pairingHistory ?? []).some((h) => h.status === "active" && pairKey(h.names) === pairKey([a, b]));
    if (already) return { kind: "already-allies", note: { title: "Already allies", description: voice ? alreadyAlliesLine(box.id) : fill`${a} and ${b} have an active {alliance}.` } };
    return {
      kind: "ally",
      a,
      b,
      formed: { title: fill("{Alliance} formed"), description: voice ? claimLine(box) : `${a} and ${b}` },
      failed: fill("Couldn't save the {alliance} to OneDrive. Try again."),
    };
  }
  return { kind: "claim", note: { title: fill("{LootBox} claimed"), description: voice ? claimLine(box) : box.title } };
}

export type BossClaimStep =
  /** A room draft: open the editor with it. The box is claimed when the room is saved; `failed` is shown if that claim can't be written. */
  | { kind: "open-editor"; room: Room; failed: string }
  /** A room draft whose room is already in the library (a save whose claim failed): claim it, no second copy. */
  | { kind: "already-saved"; note: LootNote }
  /** A reference draft, inject list or room review: change this room, then claim. */
  | { kind: "change-room"; room: Room }
  /** Nothing to claim it against. */
  | { kind: "refuse"; message: string };

/** The room key a room draft opens under: from the box id alone, so the same box always makes the same room. */
export const draftRoomKey = (boxId: string) => `gestalt-${boxId}`;

/**
 * What claiming a Boss Rooms box does, given the room library. Nothing is written here: a room draft is claimed when its
 * room is saved, and the other three kinds change a saved room, so useBossLootActions carries each step out in that order.
 */
export function bossClaimStep(box: BossLootBox, rooms: Room[]): BossClaimStep {
  if (box.kind === "room-draft") {
    if (!box.draft) return { kind: "refuse", message: "That room draft can't be opened." };
    const key = draftRoomKey(box.id);
    if (rooms.some((r) => r.key === key)) {
      return { kind: "already-saved", note: { title: "Room already saved", description: "That room is already in your library, so its draft is claimed." } };
    }
    return {
      kind: "open-editor",
      room: { ...box.draft, key },
      // No article or possessive before the Skin's word for a box (Plain's is "Gestalt's suggestion"), so the sentence says "draft".
      failed: `The room is saved, but its draft couldn't be marked claimed. It's still listed: press "${BOSS_LOOT_KINDS.find((k) => k.id === "room-draft")!.claim}" on it again to claim it.`,
    };
  }
  const room = rooms.find((r) => r.key === box.room);
  if (!room) return { kind: "refuse", message: "That room isn't in your library anymore." };
  return { kind: "change-room", room };
}

export function tossNote(box: LootBox, voice: boolean): LootNote {
  return { title: fill("{LootBox} tossed"), description: voice ? tossLine(box) : box.title };
}

/** Shown when a toss is undone; only the System says anything. */
export function restoreNote(box: LootBox, voice: boolean): LootNote | null {
  return voice ? { title: fill("{LootBox} restored"), description: undoLine(box) } : null;
}

/** Shown when a Quest started from a box is saved; only the System says anything. */
export function questNote(box: LootBox, voice: boolean): LootNote | null {
  return voice ? { title: fill("{Quest} accepted"), description: claimLine(box) } : null;
}

/** A claim or toss, dated today. */
export function decided(status: ClaimStatus): Claim {
  return { status, on: localToday() };
}

/** The claims with one decision set, or cleared (null), as a new copy. */
export function withClaim(claims: Claims | undefined, id: string, claim: Claim | null): Claims {
  const next = { ...(claims ?? {}) };
  if (claim) next[id] = claim;
  else delete next[id];
  return next;
}
