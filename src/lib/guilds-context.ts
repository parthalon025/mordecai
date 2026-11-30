import { createContext } from "react";
import type { Guild, TagGuild } from "@/lib/guilds";

/** Guilds resolved once for the whole app (see GuildsProvider). */
export interface GuildsValue {
  guilds: Guild[];
  tagFile: TagGuild[];
  isPending: boolean;
  error: Error | null;
  orgTruncated: boolean;
}

export const GuildsContext = createContext<GuildsValue | null>(null);
