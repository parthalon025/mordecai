// The Raids tab on Encounters (#77): the library's active Raids in the chosen pack. A view onto the Room library, not a
// move: editing, duplicating, archiving and deleting stay there. Each row sets up a Session with the Sessions form's
// defaults in one click, and the example Raid is one click away while it isn't an active room (ADR 0019).
import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Loader2, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { raidTreesKey, useBossChanges, useBossRooms, useBossSessions, useBossSettings, useSetUpSession } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { useRoster } from "@/hooks/use-team-data";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { inPack } from "@/lib/boss-store";
import { raidStartCheck, whoPlays } from "@/lib/boss-session";
import { whoPlaysLine } from "@/lib/boss-session-view";
import { EXAMPLE_RAID_TITLE, exampleActive, fetchRaidTrees, type AddExampleResult } from "@/lib/raid-store";
import type { RaidTree } from "@/lib/raid-tree";
import { ENCOUNTER_TABS } from "@/lib/features";
import { fill, midWord } from "@/lib/skin";

/** A row's tree state, from its tree versions: "locked version 2", or "not locked yet". */
function treeState(history: RaidTree[] | undefined, failed: boolean): string {
  if (failed) return `the ${midWord("raid")} tree could not be read`;
  if (!history) return `checking the ${midWord("raid")} tree…`;
  const latest = history.at(-1);
  return latest?.locked ? `locked version ${latest.version}` : "not locked yet";
}

const ADDED: Record<Exclude<AddExampleResult, "added unlocked">, () => string> = {
  added: () => `The example ${midWord("raid")} is in your library, locked and ready to run.`,
  restored: () => `The example ${midWord("raid")} is back from the archive.`,
  "already there": () => `The example ${midWord("raid")} is already in your library.`,
};

export function RaidsTab() {
  const { rooms, isPending } = useBossRooms();
  const sessions = useBossSessions();
  const { boss, source } = useBossSettings();
  const roster = useRoster();
  const { guild } = useScope();
  const changes = useBossChanges();
  const { setUp, busy } = useSetUpSession();
  const [unlocked, setUnlocked] = useState(false);
  const raids = inPack(rooms, boss.role).filter((r) => r.type === "raid" && !r.archived);
  // The names check runs against every Crawler, as the room editor's lock does; who plays follows the Guild in view.
  const party = (roster.data?.people ?? []).map((p) => p.name);
  const group = whoPlays(guild, party);
  const trees = useQueries({ queries: raids.map((r) => ({ queryKey: raidTreesKey(r.key), queryFn: () => fetchRaidTrees(r.key) })) });
  const runs = (key: string) => (sessions.data ?? []).filter((s) => s.roomKey === key).length;

  const addExample = () =>
    changes.example.mutate(party, {
      onSuccess: (result) => {
        setUnlocked(result === "added unlocked");
        if (result !== "added unlocked") toast.success(ADDED[result]());
      },
    });

  if (isPending) return <p className="text-sm text-muted-foreground">Loading your {midWord("raid", true)}…</p>;
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm">
        <p>
          <span className="font-medium">Who plays: </span>
          {whoPlaysLine(group)}
        </p>
        {!source && <p className="text-xs text-muted-foreground">Link a vote source first.</p>}
      </div>
      {unlocked && (
        <p role="status" className="rounded-lg border p-3 text-sm">
          The example {midWord("raid")} arrived unlocked: a word in it matches the name of someone in your {midWord("party")}. Check and lock it in the Room library before you run it.
        </p>
      )}
      {raids.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {midWord("raid", true)} in this pack yet.</p>
      ) : (
        <ul aria-label={ENCOUNTER_TABS.find((t) => t.id === "raids")!.label} className="divide-y rounded-lg border">
          {raids.map((r, i) => {
            const q = trees[i];
            const check = q?.data ? raidStartCheck(q.data) : null;
            const n = runs(r.key);
            return (
              <li key={r.key} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {CATEGORY_LABEL[r.category]} · {treeState(q?.data, !!q?.isError)} · {n ? `run ${n}×` : "not run yet"}
                  </p>
                  {check && !check.tree && (
                    <ul aria-label={`Before ${r.title} can run`} className="list-disc pl-5 text-xs text-destructive">
                      {check.problems.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  )}
                </div>
                {!(check && !check.tree) && !q?.isError && (
                  <Button size="sm" onClick={() => check?.tree && void setUp({ room: r, group, tree: check.tree })} disabled={!check?.tree || !source || group.members.length === 0 || busy !== null}>
                    {busy === r.key ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Play aria-hidden="true" className="size-4" />}
                    Set up the session
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!exampleActive(rooms) && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm">
          <p className="min-w-0 flex-1 text-muted-foreground">
            "{EXAMPLE_RAID_TITLE}" {fill("is {raid:a} you can run on day one: it arrives as your own room, its tree locked once it passes the names check.")}
          </p>
          <Button size="sm" variant="outline" onClick={addExample} disabled={changes.example.isPending}>
            {changes.example.isPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
            Add the example {midWord("raid")}
          </Button>
        </div>
      )}
    </div>
  );
}
