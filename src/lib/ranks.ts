// Rank bands from a Gallup ranking, in one place so copy and checks agree.

/** Natural themes: ranks 1 to NATURAL_TOP (the Top 5). */
export const NATURAL_TOP = 5;
/** Growth zone: ranks GROWTH_FROM to GROWTH_TO. */
export const GROWTH_FROM = 6;
export const GROWTH_TO = 17;
/** Themes that count toward a Proficiency fit: ranks 1 to FIT_TOP. Below it a Theme is unknown, not weak. */
export const FIT_TOP = 10;

export const NATURAL_LABEL = `Top ${NATURAL_TOP}`;
export const GROWTH_RANGE = `${GROWTH_FROM}–${GROWTH_TO}`;

export const isNatural = (rank: number) => rank <= NATURAL_TOP;
export const isGrowth = (rank: number) => rank >= GROWTH_FROM && rank <= GROWTH_TO;
