import { useMemo } from "react";
import { useBossRooms, useBossSessions, useBossSettings, useGroupContext } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { usePlans, useRoster } from "@/hooks/use-team-data";
import { bestiary, demandWindow, developmentPlan, gapMap, type Bestiary } from "@/lib/boss-engine";
import { todayIso } from "@/lib/development";
import type { RoomCategory, Session } from "@/lib/boss-types";

// Boss Rooms analysis for the group in view, shared by the hub, the Party page,
// This week, Lead this week and the character sheet.

/** The Bestiary for the group in view (the Guild being viewed, or the whole Party). */
export function useBestiary(opts: { category?: RoomCategory | ""; role?: string; biasAdjusted?: boolean } = {}): Bestiary | null {
  const sessions = useBossSessions();
  const { guild } = useScope();
  const group = useGroupContext();
  const { th } = useBossSettings();
  return useMemo(
    () =>
      sessions.data
        ? bestiary({ sessions: sessions.data, today: todayIso(), profileOf: group.profileOf, biasAdjusted: opts.biasAdjusted, filter: { category: opts.category, role: opts.role, group: guild?.key }, th })
        : null,
    [sessions.data, group.profileOf, opts.biasAdjusted, opts.category, opts.role, guild?.key, th],
  );
}

/** Average want-to-lead a crawler gave in rooms whose top 3 included the theme. */
export function wantFor(sessions: Session[], mailOf: (n: string) => string) {
  return (name: string, theme: string): number | null => {
    const mail = mailOf(name);
    if (!mail) return null;
    const vals: number[] = [];
    for (const s of sessions) {
      const wid = demandWindow(s);
      const mine = s.loadouts.find((l) => l.window === wid && l.voter === mail);
      if (mine?.want != null && s.loadouts.some((l) => l.window === wid && l.picks.includes(theme))) vals.push(mine.want);
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
}

export function useGapData(wholeParty: boolean) {
  const b = useBestiary();
  const roster = useRoster();
  const plans = usePlans();
  const { guild } = useScope();
  const { th } = useBossSettings();
  const people = useMemo(() => {
    const all = roster.data?.people ?? [];
    return guild && !wholeParty ? all.filter((p) => guild.members.includes(p.name)) : all;
  }, [roster.data, guild, wholeParty]);
  return useMemo(() => {
    if (!b) return null;
    const developedBy: Record<string, string[]> = {};
    for (const p of plans.data ?? [])
      if (p.status === "done" && p.leadTheme && people.some((x) => x.name === p.person)) (developedBy[p.leadTheme] ??= []).push(p.person);
    return { b, people, ...gapMap(b, people, developedBy, th) };
  }, [b, people, plans.data, th]);
}


/** Everything the rest of Mordecai needs from Boss Rooms, for the group in view. */
export function useBossSignals() {
  const data = useGapData(false);
  const sessions = useBossSessions();
  const { rooms } = useBossRooms();
  const group = useGroupContext();
  const plan = useMemo(() => (data ? developmentPlan(data.rows, data.people, wantFor(sessions.data ?? [], group.mailOf)) : []), [data, sessions.data, group.mailOf]);
  return { data, plan, sessions: sessions.data ?? [], rooms, ready: !!data && !!sessions.data };
}
