import type { ReactElement } from "react";
import { Castle, Crosshair, Dices, Flag, Shield, Swords, type LucideIcon } from "lucide-react";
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
}

// Single source of truth for routes; the shell's nav maps over entries with a
// label. Pages follow Gallup's three levels of strengths-based teamwork:
// the team, the individual, and partnerships.
export const routes: AppRoute[] = [
  { path: "/", element: <HomePage />, label: "Party", icon: Castle },
  { path: "/guilds", element: <GuildsPage />, label: "Guilds", icon: Flag },
  { path: "/people", element: <PersonPage />, label: "Crawlers", icon: Shield },
  { path: "/people/:name", element: <PersonPage /> },
  { path: "/partnerships", element: <PartnershipsPage />, label: "Alliances", icon: Swords },
  { path: "/tactics", element: <TacticsPage />, label: "Tactics", icon: Crosshair },
  { path: "/encounters", element: <EncountersPage />, label: "Encounters", icon: Dices },
  { path: "/handoff", element: <HandoffPage /> },
  { path: "/boss/:id", element: <BossSessionPage /> },
  { path: "/boss/:id/matchup", element: <BossMatchupPage /> },
  { path: "/handbook", element: <HandbookPage /> },
  { path: "/company", element: <CompanyFilePage /> },
];
