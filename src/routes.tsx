import type { ReactElement } from "react";
import { Castle, Crosshair, Dices, Flag, Shield, Swords, type LucideIcon } from "lucide-react";
import type { IconSlot, TermId } from "@/lib/skin";
import { HomePage } from "@/pages/home";
import { PersonPage } from "@/pages/person";
import { PartnershipsPage } from "@/pages/partnerships";
import { TacticsPage } from "@/pages/tactics";
import { EncountersPage } from "@/pages/encounters";
import { HandoffPage } from "@/pages/handoff";
import { GuildsPage } from "@/pages/guilds";
import { HandbookPage } from "@/pages/handbook";
import { BossSessionPage } from "@/pages/boss-session";
import { BossMatchupPage } from "@/pages/boss-matchup";
import { CompanyFilePage } from "@/pages/company-file";

export interface AppRoute {
  /** "/" is the index route; others are paths under the shell. */
  path: string;
  element: ReactElement;
  /** Set only for routes that appear in the top navigation. */
  label?: string;
  icon?: LucideIcon;
  /** The glossary term the navigation names it by, in the Skin's words (plural); `label` when it has none. */
  term?: TermId;
  /** Where the Skin's icon choice applies; `icon` is Dungeon's. */
  slot?: IconSlot;
}

// Single source of truth for routes; the shell's nav maps over entries with a
// label. Pages follow Gallup's three levels of strengths-based teamwork:
// the team, the individual, and partnerships.
export const routes: AppRoute[] = [
  { path: "/", element: <HomePage />, label: "Party", icon: Castle, term: "party", slot: "party" },
  { path: "/guilds", element: <GuildsPage />, label: "Guilds", icon: Flag, term: "guild", slot: "guilds" },
  { path: "/people", element: <PersonPage />, label: "Crawlers", icon: Shield, term: "crawler", slot: "crawlers" },
  { path: "/people/:name", element: <PersonPage /> },
  { path: "/partnerships", element: <PartnershipsPage />, label: "Alliances", icon: Swords, term: "alliance", slot: "alliances" },
  { path: "/tactics", element: <TacticsPage />, label: "Tactics", icon: Crosshair, slot: "tactics" },
  { path: "/encounters", element: <EncountersPage />, label: "Encounters", icon: Dices, term: "encounters", slot: "encounters" },
  { path: "/handoff", element: <HandoffPage /> },
  { path: "/boss/:id", element: <BossSessionPage /> },
  { path: "/boss/:id/matchup", element: <BossMatchupPage /> },
  { path: "/handbook", element: <HandbookPage /> },
  { path: "/company", element: <CompanyFilePage /> },
];
