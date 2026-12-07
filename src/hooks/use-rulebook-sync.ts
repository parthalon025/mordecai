import { useEffect, useSyncExternalStore } from "react";
import { useRoster, useTeamSettings } from "@/hooks/use-team-data";
import { createRulebookSync } from "@/lib/party-data";
import { activeSkin, subscribeSkin } from "@/lib/skin";

const syncWhenReady = createRulebookSync();

export function useRulebookSync(): void {
  const settings = useTeamSettings();
  const roster = useRoster();
  const settingsLoaded = settings.isSuccess;
  const introCompleted = !!settings.data?.introCompleted;
  const rosterLoaded = roster.isSuccess;
  const skin = useSyncExternalStore(subscribeSkin, activeSkin).id;
  useEffect(() => {
    syncWhenReady({ settingsLoaded, introCompleted, rosterLoaded, skin });
  }, [settingsLoaded, introCompleted, rosterLoaded, skin]);
}
