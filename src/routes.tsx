import type { ReactElement } from "react";
import type { LucideIcon } from "lucide-react";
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
  /** The navigation's name for a top-bar route that names no glossary term (a route with a `term` is named by the Skin). */
  label?: string;
  icon?: LucideIcon;
  /** Set only for top-bar routes: the glossary term the navigation names it by, in the Skin's words (plural); `label` when it has none. */
  term?: TermId;
  /** The navigation slot whose icon the Skin picks (its look); `icon` is only for a route without one. */
  slot?: IconSlot;
}

// Single source of truth for routes; the shell's nav maps over entries with a
// label. Pages follow Gallup's three levels of strengths-based teamwork:
// the team, the individual, and partnerships.
export const routes: AppRoute[] = [
  { path: "/", element: <HomePage />, term: "party", slot: "party" },
  { path: "/guilds", element: <GuildsPage />, term: "guild", slot: "guilds" },
  { path: "/people", element: <PersonPage />, term: "crawler", slot: "crawlers" },
  { path: "/people/:name", element: <PersonPage /> },
  { path: "/partnerships", element: <PartnershipsPage />, term: "alliance", slot: "alliances" },
  { path: "/tactics", element: <TacticsPage />, label: "Tactics", slot: "tactics" },
  { path: "/encounters", element: <EncountersPage />, term: "encounters", slot: "encounters" },
  { path: "/handoff", element: <HandoffPage /> },
  { path: "/boss/:id", element: <BossSessionPage /> },
  { path: "/boss/:id/matchup", element: <BossMatchupPage /> },
  { path: "/handbook", element: <HandbookPage /> },
  { path: "/company", element: <CompanyFilePage /> },
];
