import type { ReactNode } from "react";
import { useGuilds } from "@/hooks/use-guilds";
import { useRoster } from "@/hooks/use-team-data";
import { GuildsContext } from "@/lib/guilds-context";

/**
 * Works out every guild once (directory lookups included) and shares it with
 * the whole app, instead of each panel recomputing it. Keeps large parties fast.
 */
export function GuildsProvider({ children }: { children: ReactNode }) {
  const roster = useRoster();
  const value = useGuilds(roster.data);
  return <GuildsContext.Provider value={value}>{children}</GuildsContext.Provider>;
}
