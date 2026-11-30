import { activeSkin } from "@/lib/skin";

// The System, hosting a Boss Room: the same smug dungeon host who finds office
// life hilarious. It needles the room, the boss and the workday, never a
// crawler. Shown only while Dungeon extras are on; plain wording otherwise.
// Lines pick by a seed (the session and the day), so a moment keeps its line.

export type BossMoment = "open" | "vote" | "countdown" | "reveal" | "close" | "contested" | "scattered" | "reaction" | "moved";

// Only read while Dungeon extras are on, which a Skin without flourishes never is.
export const BOSS_LINES: Record<BossMoment, string[]> = activeSkin().flourishes?.boss ?? ({} as Record<BossMoment, string[]>);

export function pickLine(moment: BossMoment, seed: string): string {
  const pool = BOSS_LINES[moment];
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}
