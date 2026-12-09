import { Briefcase, Castle, Crosshair, Dices, Flag, Handshake, House, Puzzle, Shield, Swords, Target, User, Users, type LucideIcon } from "lucide-react";

// The icons a Skin may choose from, and the one place they're listed. A Skin names an icon (its look's `logo` and `icons`);
// it never supplies one, and only a name listed here draws: the navigation looks the name up in this map, never in
// lucide-react as a whole. Adding an icon here lets any Skin pick it, and names no Skin.

/** The lucide icon for each name a Skin may choose. */
export const SKIN_ICONS = { Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle, Briefcase } as const satisfies Record<string, LucideIcon>;

/** A name a Skin may give an icon slot. */
export type IconName = keyof typeof SKIN_ICONS;
