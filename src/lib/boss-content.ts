import type { Pressure, RoleId, RoomCategory } from "@/lib/boss-types";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { STARTER_ROOMS } from "@/lib/boss-content-rooms";
import { midWord } from "@/lib/skin";

export { STARTER_ROOMS };

export const ROLE_LABEL: Record<RoleId, string> = {
  "customer-success": "Customer success",
  sales: "Sales",
  engineering: "Engineering",
  operations: "Support and operations",
  program: "Program and product management",
  people: "People leadership",
  general: "General",
};

export const ROLE_IDS = Object.keys(ROLE_LABEL) as RoleId[];

export const CATEGORY_LABEL: Record<RoomCategory, string> = {
  "customer-escalation": "Customer escalation",
  "renewal-and-growth": "Renewal and growth",
  "planning-and-priorities": "Planning and priorities",
  "change-and-adoption": "Change and adoption",
  "conflict-and-alignment": "Conflict and alignment",
  "delivery-under-pressure": "Delivery under pressure",
  "people-and-growth": "People and growth",
  "ethics-and-trust": "Ethics and trust",
};

export const CATEGORY_IDS = Object.keys(CATEGORY_LABEL) as RoomCategory[];

export const PRESSURE_LABEL: Record<Pressure, string> = {
  time: "Time",
  ambiguity: "Ambiguity",
  conflict: "Conflict",
  resources: "Resource limits",
  failure: "Failure and recovery",
  opportunity: "Opportunity",
  ethics: "Ethics",
  change: "Change",
};

/** One line per theme for the shared theme board. */
export function themeLine(theme: string): string {
  const s = THEME_GUIDE[theme]?.summary ?? "";
  const first = s.split(/(?<=[.!?])\s/)[0] ?? "";
  return first.length > 110 ? `${first.slice(0, 107).trimEnd()}…` : first;
}

/** The Boss Rooms template form, as plain words (it's seen outside the app). */
export const FORM_QUESTIONS = {
  first: "Strength #1",
  second: "Strength #2",
  third: "Strength #3",
  why: "Why? (one line)",
  want: "Want to lead this? (optional)",
  most: "Most like me (optional)",
  least: "Least like me (optional)",
  next: "What will this situation test next? (optional)",
  sure: "How sure are you? (optional)",
  useful: "Most useful strength today (optional)",
  change: "One thing to change (optional)",
} as const;

/** Titles forms set up before v1.6.0 used for the approach questions; their workbooks still read. */
export const OLD_FORM_QUESTIONS = { most: "Most likely to do (optional)", least: "Least likely to do (optional)" } as const; // wording-ok: old form titles, read from workbooks, never shown

/** The form's description, which voters read: in the Skin's words, worked out when it's shown. */
export const formIntro = () =>
  `Pick the three strengths this situation calls on most, in order. The room sees totals and why lines without names. Your manager sees your answers and may use them to help match people to work; the manager keeps these answers until they delete them, including the original form responses. Your manager also has a private view of patterns in how the ${midWord("party")} reads situations. Results are not used for performance reviews, hiring, promotion or pay.`;

/** The test vote the manager sends once, so Mordecai can learn which question is which. */
export const CALIBRATION = {
  first: "Achiever",
  second: "Activator",
  third: "Adaptability",
  why: "setup check",
  want: 1,
  most: "A",
  least: "B",
  next: "Strategic Thinking",
  sure: 3,
  useful: "Analytical",
  change: "change check",
} as const;
