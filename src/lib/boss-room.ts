import { newId } from "@/lib/boss-store";
import { todayIso } from "@/lib/development";
import { DOMAINS } from "@/lib/roster";
import { APPROACH_IDS, type Room } from "@/lib/boss-types";

// Room helpers shared by the editor and loot claiming.

const SCENARIO_FIELDS = ["title", "happening", "involved", "stakes", "success", "constraints"] as const;

export function blankRoom(): Room {
  return {
    key: newId("room"),
    source: "custom",
    title: "",
    category: "customer-escalation",
    role: "general",
    pressures: [],
    happening: "",
    involved: "",
    stakes: "",
    success: "",
    constraints: "",
    approaches: APPROACH_IDS.map((id, i) => ({ id, text: "", domain: DOMAINS[i] })),
    type: "single",
    referenceType: "none",
    updated: todayIso(),
  };
}

/** Editing a starter room's scenario makes the manager's own copy, so comparisons with other Parties stay fair. */
export function forkIfNeeded(original: Room, edited: Room): Room {
  if (original.source !== "starter") return edited;
  const changed = SCENARIO_FIELDS.some((f) => original[f] !== edited[f]) || JSON.stringify(original.approaches) !== JSON.stringify(edited.approaches);
  if (!changed) return edited;
  return { ...edited, key: newId("room"), source: "custom", basedOn: original.key };
}

