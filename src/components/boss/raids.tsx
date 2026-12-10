// The Raids tab on Encounters (#77): the library's active Raids in the chosen pack. A view onto the Room library, not a
// move: editing, duplicating, archiving and deleting stay there. Each row sets up a Session with the Sessions form's
// defaults in one click, and the example Raid is one click away while it isn't an active room (ADR 0019).
import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Loader2, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WhoPlays } from "@/components/boss/hub";
import { raidTreesKey, useBossChanges, useBossRooms, useBossSessions, useBossSettings, useSetUpSession } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { raidsInPack } from "@/lib/boss-store";
import { raidStartCheck, whoPlays } from "@/lib/boss-session";
import { raidRowLine, runsOf } from "@/lib/boss-session-view";
import { EXAMPLE_RAID_TITLE, exampleActive, fetchRaidTrees, type AddExampleResult } from "@/lib/raid-store";
import { ENCOUNTER_TABS } from "@/lib/features";
import type { Person } from "@/lib/roster";
import { fill, midWord } from "@/lib/skin";

const ADDED: Record<Exclude<AddExampleResult, "added unlocked">, () => string> = {
  added: () => `The example ${midWord("raid")} is in your library, locked and ready to run.`,
  restored: () => `The example ${midWord("raid")} is back from the archive.`,
  "already there": () => `The example ${midWord("raid")} is already in your library.`,
};

/** `people`: the roster in view (Encounters' WithRoster), the whole Party when no Guild is in view. */
export function RaidsTab({ people }: { people: Person[] }) {
  const { rooms, isPending } = useBossRooms();
  const sessions = useBossSessions();
  const { boss, source } = useBossSettings();
  const { guild } = useScope();
  const changes = useBossChanges();
  const { setUp, busy } = useSetUpSession();
  const [unlocked, setUnlocked] = useState(false);
  const raids = raidsInPack(rooms, boss.role);
  const group = whoPlays(guild, people.map((p) => p.name));
  const trees = useQueries({ queries: raids.map((r) => ({ queryKey: raidTreesKey(r.key), queryFn: () => fetchRaidTrees(r.key) })) });

  // The names check runs inside the mutation, against every Crawler in the roster (use-boss), never this tab's list.
  const addExample = () =>
    changes.example.mutate(undefined, {
      onSuccess: (result) => {
        setUnlocked(result === "added unlocked");
        if (result !== "added unlocked") toast.success(ADDED[result]());
      },
    });

  if (isPending) return <p className="text-sm text-muted-foreground">Loading your {midWord("raid", true)}…</p>;
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm">
        <WhoPlays group={group} />
        {!source && <p className="text-xs text-muted-foreground">Link a vote source first.</p>}
      </div>
      {/* Mounted empty, so screen readers announce the sentence when it arrives. */}
      <p role="status" className={unlocked ? "rounded-lg border p-3 text-sm" : "sr-only"}>
        {unlocked
          ? `The example ${midWord("raid")} arrived unlocked: a word in it matches the name of someone in your ${midWord("party")}. Check and lock it in the Room library before you run it.`
          : ""}
      </p>
      {raids.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {midWord("raid", true)} in this pack yet.</p>
      ) : (
        <ul aria-label={ENCOUNTER_TABS.find((t) => t.id === "raids")!.label} className="divide-y rounded-lg border">
          {raids.map((r, i) => {
            const q = trees[i];
            const check = q?.data ? raidStartCheck(q.data) : null;
            return (
              <li key={r.key} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{raidRowLine(r, q?.data, !!q?.isError, runsOf(sessions.data ?? [], r.key).length)}</p>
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
