import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRoster, ROSTER_KEY } from "@/hooks/use-team-data";
import { achieve, useFun } from "@/lib/fun";
import { raidTreesKey, useBossChanges, useBossRooms } from "@/hooks/use-boss";
import { fetchClaims, fetchLootRaw, setClaim, type Claim, type Claims, type ClaimStatus, type LootBox } from "@/lib/loot";
import type { BossLootBox } from "@/lib/boss-loot";
import type { Room } from "@/lib/boss-types";
import { saveImportedRaid } from "@/lib/raid-store";
import { treeFromLoot } from "@/lib/raid-tree";
import { readLoot } from "@/lib/loot-reader";
import { bossClaimStep, claimStep, decided, questNote, restoreNote, tossNote, withClaim } from "@/lib/loot-claim";
import { recordPairing } from "@/lib/roster-write";
import { localToday } from "@/lib/day";
import { useAppStore } from "@/lib/store";

export const LOOT_KEY = ["gestalt-loot"] as const;
export const CLAIMS_KEY = ["loot-claims"] as const;

/** Gestalt's loot boxes (the Party's and the ones for rooms), read once and checked against the current party. */
export function useLoot() {
  const raw = useQuery({ queryKey: LOOT_KEY, queryFn: fetchLootRaw });
  const roster = useRoster();
  const people = roster.data?.people;
  const parsed = useMemo(() => (raw.data !== undefined && people ? readLoot(raw.data, people) : null), [raw.data, people]);
  return { ...raw, loot: parsed };
}

export function useClaims() {
  return useQuery({ queryKey: CLAIMS_KEY, queryFn: fetchClaims });
}

/** Claim or toss a box. Decisions show at once and save in order. */
export function useLootActions() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const roster = useRoster();
  const setQuestDraft = useAppStore((s) => s.setQuestDraft);
  const decide = useMutation({
    scope: { id: "loot-claims" },
    mutationFn: (v: { id: string; claim: Claim | null }) => setClaim(v.id, v.claim),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: CLAIMS_KEY });
      const prev = qc.getQueryData<Claims>(CLAIMS_KEY);
      qc.setQueryData(CLAIMS_KEY, withClaim(prev, v.id, v.claim));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(CLAIMS_KEY, ctx.prev);
      toast.error("Couldn't save to OneDrive. Try again.");
    },
    onSettled: () => {
      if (qc.isMutating({ predicate: (m) => m.options.scope?.id === "loot-claims" }) <= 1) void qc.invalidateQueries({ queryKey: CLAIMS_KEY });
    },
  });
  const ally = useMutation({
    mutationFn: (v: { a: string; b: string }) => recordPairing(v.a, v.b, localToday()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  });

  // The announcer's voice while the extras switch is on; plain words otherwise.
  const voice = () => useFun.getState().enabled;
  const claimed = (box: LootBox) => {
    decide.mutate({ id: box.id, claim: decided("claimed") });
    achieve("loot-goblin");
  };

  return {
    pending: decide.isPending || ally.isPending,
    claim(box: LootBox) {
      const step = claimStep(box, roster.data, voice());
      switch (step.kind) {
        case "quest":
          setQuestDraft(step.draft);
          navigate(step.href);
          return;
        case "already-allies":
          toast.message(step.note.title, { description: step.note.description });
          claimed(box);
          return;
        case "ally":
          ally.mutate(
            { a: step.a, b: step.b },
            {
              onSuccess: () => {
                toast.success(step.formed.title, { description: step.formed.description });
                claimed(box);
              },
              onError: () => toast.error(step.failed),
            },
          );
          return;
        case "claim":
          claimed(box);
          toast.success(step.note.title, { description: step.note.description });
      }
    },
    /** Called when a quest started from a box is saved. */
    claimQuest(box: LootBox) {
      claimed(box);
      const note = questNote(box, voice());
      if (note) toast.success(note.title, { description: note.description });
    },
    toss(box: LootBox) {
      decide.mutate({ id: box.id, claim: decided("tossed") });
      const note = tossNote(box, voice());
      toast(note.title, {
        description: note.description,
        action: {
          label: "Undo",
          onClick: () => {
            decide.mutate({ id: box.id, claim: null });
            const back = restoreNote(box, voice());
            if (back) toast(back.title, { description: back.description });
          },
        },
      });
    },
    remove(box: LootBox) {
      decide.mutate({ id: box.id, claim: decided("tossed") });
    },
  };
}

/**
 * Claim or toss one of Gestalt's Boss Rooms boxes. A room draft opens in the editor and is claimed when its room is saved;
 * the other three kinds change a saved room and are claimed at once (the step is bossClaimStep's).
 */
export function useBossLootActions() {
  const qc = useQueryClient();
  const { rooms } = useBossRooms();
  const changes = useBossChanges();
  /** Writes the decision to the claims file; a write that fails shows `failed` and leaves the box listed. */
  const decide = async (box: BossLootBox, status: ClaimStatus, failed = "Couldn't save to OneDrive. Try again.") => {
    try {
      await setClaim(box.id, decided(status));
      void qc.invalidateQueries({ queryKey: CLAIMS_KEY });
    } catch {
      toast.error(failed);
    }
  };
  return {
    toss: (box: BossLootBox) => decide(box, "tossed"),
    /** `openEditor` is given the room to edit and what to call once that room is saved. */
    async claim(box: BossLootBox, openEditor: (room: Room, saved: () => void) => void) {
      const step = bossClaimStep(box, rooms);
      switch (step.kind) {
        case "refuse":
          toast.error(step.message);
          return;
        case "open-editor":
          openEditor(step.room, () => void decide(box, "claimed", step.failed));
          return;
        case "already-saved":
          toast.message(step.note.title, { description: step.note.description });
          await decide(box, "claimed");
          return;
        case "change-room": {
          const { room } = step;
          if (box.kind === "reference-draft" && box.reference) {
            await changes.room.mutateAsync({ ...room, referenceType: "judgment", reference: box.reference });
          } else if (box.kind === "inject-list" && box.raid) {
            await changes.room.mutateAsync({ ...room, type: "raid" });
            await saveImportedRaid(room.key, treeFromLoot(room, box.raid));
            void qc.invalidateQueries({ queryKey: raidTreesKey(room.key) });
            toast.success("Injects attached, unlocked. Edit them, then lock the list.");
          } else if (box.kind === "room-review" && box.review) {
            await changes.room.mutateAsync({ ...room, review: box.review });
          }
          await decide(box, "claimed");
        }
      }
    },
  };
}
