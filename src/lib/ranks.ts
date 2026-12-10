// Rank bands from a Gallup ranking, in one place so copy and checks agree.

import type { Person } from "@/lib/roster";
import { labelWord } from "@/lib/skin";

/** Natural themes: ranks 1 to NATURAL_TOP (the Top 5). */
export const NATURAL_TOP = 5;
/** Growth zone: ranks GROWTH_FROM to GROWTH_TO. */
export const GROWTH_FROM = 6;
export const GROWTH_TO = 17;
/** Themes that count toward a Proficiency fit: ranks 1 to FIT_TOP. Below it a Theme is unknown, not weak. */
export const FIT_TOP = 10;

/** The natural themes' label: the Skin's Top 5 word, read when it is used so it follows a Skin switch. */
export const naturalLabel = () => labelWord("top5");
export const GROWTH_RANGE = `${GROWTH_FROM}–${GROWTH_TO}`;

/** A Theme's rank when it is in this Crawler's top FIT_TOP; undefined otherwise, since below that it is unknown, not weak. */
export function fitRank(p: Person, theme: string): number | undefined {
  const r = p.themes.find((t) => t.theme === theme)?.rank;
  return r && r <= FIT_TOP ? r : undefined;
}

export const isNatural = (rank: number) => rank <= NATURAL_TOP;
export const isGrowth = (rank: number) => rank >= GROWTH_FROM && rank <= GROWTH_TO;

/** 4 for the signature #1 theme, 3 for 2–5, 2 for 6–10, 1 for 11–17 (the "growth zone"), else 0. */
export function weight(rank: number | undefined): number {
  if (!rank) return 0;
  return rank === 1 ? 4 : rank <= NATURAL_TOP ? 3 : rank <= FIT_TOP ? 2 : rank <= GROWTH_TO ? 1 : 0;
}
