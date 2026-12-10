import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ROSTER_KEY, useRoster } from "@/hooks/use-team-data";
import { useCrawlerLookups } from "@/hooks/use-directory";
import { createMatchOnRead } from "@/lib/party-data";
import type { Person } from "@/lib/roster";

const matchWhenReady = createMatchOnRead();
const NO_PEOPLE: Person[] = [];

/** Links each still-unlinked Crawler who has exactly one exact match in Entra ID, once per app load, beside the rulebook check. */
export function useMatchOnRead(): void {
  const qc = useQueryClient();
  const roster = useRoster();
  const people = roster.data?.people ?? NO_PEOPLE;
  const { resolved, settled } = useCrawlerLookups(people);
  const rosterLoaded = roster.isSuccess;
  const answered = [...resolved.values()].filter((r) => r !== undefined).length;
  const latest = useRef(resolved);
  latest.current = resolved;
  useEffect(() => {
    void matchWhenReady({ rosterLoaded, settled, people, resolved: latest.current }).then((stored) => {
      if (stored.length) void qc.invalidateQueries({ queryKey: ROSTER_KEY });
    });
  }, [qc, rosterLoaded, settled, people, answered]);
}
