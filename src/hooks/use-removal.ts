import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";
import { SESSIONS_KEY } from "@/hooks/use-boss";
import { GUILDS_KEY } from "@/hooks/use-guilds";
import { LOOT_KEY } from "@/hooks/use-loot";
import { INSIGHTS_KEY, NOTES_KEY, PLANS_KEY, ROSTER_KEY } from "@/hooks/use-team-data";
import { exactMail, leaversOf, planLeftovers, planRemoval, runLeftovers, runRemoval, type FileId, type Leavers, type MailOf, type RemovalPlan, type RemovalRun } from "@/lib/close-out";
import { resolvePerson } from "@/lib/directory";
import { nameLookupKey } from "@/hooks/use-directory";
import type { Person } from "@/lib/roster";

// Remove and Clear leftovers in the app (ADR 0013). Each dialog counts from a fresh read every time it opens, and after a run every
// query that reads a file the removal may have changed is read again. Its own module because it reads the query keys of the hooks
// that own each file, and those hooks import use-team-data.

/** The query that reads each file a removal may change. A file added to close-out's FileId needs its key here, or this doesn't compile. */
const FILE_KEYS: Record<FileId, readonly unknown[]> = {
  notes: NOTES_KEY,
  insights: INSIGHTS_KEY,
  guilds: GUILDS_KEY,
  quests: PLANS_KEY,
  sessions: SESSIONS_KEY,
  loot: LOOT_KEY,
  roster: ROSTER_KEY,
};

/** Every removal dialog's count, so none shows what was there before a run. */
const PLAN_KEY = ["removal-plan"] as const;

/** One removal in a dialog: what it would take, and running it (resolves with every file's result, also when one failed). */
export interface Removal {
  plan: UseQueryResult<RemovalPlan>;
  run: UseMutationResult<RemovalRun, Error, void>;
}

function useRemovalOf(key: readonly unknown[], plan: () => Promise<RemovalPlan>, run: () => Promise<RemovalRun>, enabled: boolean): Removal {
  const qc = useQueryClient();
  return {
    plan: useQuery({ queryKey: [...PLAN_KEY, ...key], queryFn: plan, enabled, gcTime: 0, staleTime: 0 }),
    run: useMutation({
      mutationFn: run,
      onSettled: () => {
        for (const queryKey of [...Object.values(FILE_KEYS), PLAN_KEY]) void qc.invalidateQueries({ queryKey });
      },
    }),
  };
}

/** Remove for one Crawler: what it would take, counted once `enabled` (once who leaves is known), and the run. */
export function useRemoval(who: Leavers, enabled: boolean): Removal {
  return useRemovalOf(["crawler", who.names, who.mails], () => planRemoval(who), () => runRemoval(who), enabled);
}

/**
 * Remove for one Crawler, with who leaves worked out first (close-out's `leaversOf`): a linked Crawler's stored sign-in address, with no
 * lookup, so counting starts at once and works while Entra ID is unreachable; otherwise the cached name lookup, only when it finds exactly them.
 */
export function useCrawlerRemoval(person: Person): Removal & { who: Leavers | undefined } {
  const qc = useQueryClient();
  const lookup = (name: string) => qc.fetchQuery({ queryKey: nameLookupKey(name), queryFn: () => resolvePerson(name), staleTime: 30 * 60 * 1000 });
  const who = useQuery({ queryKey: ["leavers", person.name, person.identity ?? null], queryFn: () => leaversOf(person, lookup), gcTime: 0, staleTime: 0 });
  const removal = useRemoval(who.data ?? { names: [person.name], mails: [] }, !!who.data);
  return { ...removal, who: who.data };
}

/** A leftover person's sign-in address from the directory, when it finds exactly them; their Boss Room votes carry it. */
const mailOf: MailOf = async (name) => exactMail(name, await resolvePerson(name));

/** Clear leftovers from earlier removals: what it would take, and the run. */
export function useLeftovers(enabled: boolean): Removal {
  return useRemovalOf(["leftovers"], () => planLeftovers(mailOf), () => runLeftovers(mailOf), enabled);
}
