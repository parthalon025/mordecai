import { alreadyAlliesLine, claimLine, tossLine, undoLine } from "@/lib/loot-announcer";
import { questLeadTheme, type Claim, type Claims, type ClaimStatus, type LootBox } from "@/lib/loot";
import { todayIso } from "@/lib/development";
import { personHref, type Roster } from "@/lib/roster";
import type { QuestDraft } from "@/lib/store";
import { fill } from "@/lib/skin";

// What claiming or tossing a Loot box does, and the note shown with it: the
// announcer's voice while the extras switch is on, plain words otherwise. The
// useLootActions hook carries out the step (navigation, saves, toasts).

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
  return { status, on: todayIso() };
}

/** The claims with one decision set, or cleared (null), as a new copy. */
export function withClaim(claims: Claims | undefined, id: string, claim: Claim | null): Claims {
  const next = { ...(claims ?? {}) };
  if (claim) next[id] = claim;
  else delete next[id];
  return next;
}
