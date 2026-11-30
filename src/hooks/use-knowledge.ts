import { useCallback } from "react";
import { useMyProfile } from "@/hooks/use-directory";
import { useInsights, useNotes, usePlans, useRoster } from "@/hooks/use-team-data";
import { insightsFor } from "@/lib/insights-store";
import { knowledgeOf, type Knowledge } from "@/lib/knowledge";
import { notesFor } from "@/lib/manager-notes";
import type { Person } from "@/lib/roster";

const EMPTY = { people: [], pairingHistory: [] };

/** Everything on file about each person (report depth, their report, your notes), plus your own profile. */
export function useKnowledge(): { of: (p: Person) => Knowledge; me: Person | undefined; loading: boolean } {
  const roster = useRoster();
  const plans = usePlans();
  const notes = useNotes();
  const insights = useInsights();
  const me = useMyProfile(roster.data ?? EMPTY);
  const of = useCallback(
    (p: Person) =>
      knowledgeOf(p, {
        plans: plans.data ?? [],
        notes: notesFor(notes.data, p.name),
        insights: insightsFor(insights.data, p.name),
        pairings: roster.data?.pairingHistory ?? [],
      }),
    [plans.data, notes.data, insights.data, roster.data],
  );
  return { of, me, loading: plans.isPending || notes.isPending || insights.isPending };
}
