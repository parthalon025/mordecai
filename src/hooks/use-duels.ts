import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCrawlerResolutions, useMe } from "@/hooks/use-directory";
import { useRoster } from "@/hooks/use-team-data";
import { fetchCalendarWindow, matchDuels, type DuelInfo } from "@/lib/duels";
import type { Person } from "@/lib/roster";

const NO_PEOPLE: Person[] = [];

export const DUELS_KEY = ["calendar-duels"] as const;

/**
 * Duels (1:1s) per crawler from your Outlook calendar. If the calendar can't be
 * read, `available` is false and everything falls back to your duel notes.
 */
export function useDuels(): { byName: Record<string, DuelInfo>; available: boolean; loading: boolean } {
  const roster = useRoster();
  const me = useMe();
  const names = useMemo(() => (roster.data?.people ?? []).map((p) => p.name), [roster.data]);
  const dir = useCrawlerResolutions(roster.data?.people ?? NO_PEOPLE);
  const q = useQuery({ queryKey: DUELS_KEY, queryFn: () => fetchCalendarWindow(new Date()), staleTime: 5 * 60 * 1000, retry: 0 });
  // One stable string for "who has which email", so the match reruns only when it changes.
  const key = names
    .map((n) => {
      const r = dir.get(n);
      return `${n}\u0000${r?.status === "found" ? r.person.mail : ""}`;
    })
    .join("\u0001");
  const byName = useMemo(() => {
    if (!q.data || !me.data?.mail || !key) return {};
    const mails = key.split("\u0001").map((x) => {
      const [name, mail] = x.split("\u0000");
      return { name: name ?? "", mail: mail ?? "" };
    });
    return matchDuels(q.data, me.data.mail, mails, new Date());
  }, [q.data, me.data?.mail, key]);
  return { byName, available: q.isSuccess && !!me.data?.mail, loading: q.isPending };
}
