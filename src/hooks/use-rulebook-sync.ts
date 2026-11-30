import { useEffect } from "react";
import { useRoster, useTeamSettings } from "@/hooks/use-team-data";
import { createRulebookSync } from "@/lib/party-data";

const syncWhenReady = createRulebookSync();

export function useRulebookSync(): void {
  const settings = useTeamSettings();
  const roster = useRoster();
  const settingsLoaded = settings.isSuccess;
  const introCompleted = !!settings.data?.introCompleted;
  const rosterLoaded = roster.isSuccess;
  useEffect(() => {
    syncWhenReady({ settingsLoaded, introCompleted, rosterLoaded });
  }, [settingsLoaded, introCompleted, rosterLoaded]);
}
