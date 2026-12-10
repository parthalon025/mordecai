// Crawler sheet: what the crawler page shows about one person, worked out from their
// profile, the roster and what's on file. Pure: the page renders the result.
import { COMPANY_MODEL } from "@/lib/company-model";
import { PRINCIPLE_DOT, leadWithThemes, naturalLeadership, practiceWithThemes } from "@/lib/practices";
import { synergies } from "@/lib/synergy";
import { parseRecipients, type SheetExtras } from "@/lib/email";
import type { PersonInsights } from "@/lib/insights-store";
import { firstSentence } from "@/lib/report-sections";
import { STATUS_LABEL, formatDate, type DevelopmentPlan } from "@/lib/development";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { pairInsights } from "@/lib/partners";
import type { Resolution } from "@/lib/directory";
import { namesMatch } from "@/lib/names";
import type { LinkResult } from "@/lib/roster-write";
import type { QuestDraft } from "@/lib/store";
import { domainCounts, entraOf, firstName, isPartialProfile, type Domain, type Person, type RankedTheme, type Roster } from "@/lib/roster";
import { onSkin, fill } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";

/** Signature themes: the natural Top 5. */
export const SIGNATURE = 5;
/** Ranks a quest may lead with, and the window the domain stats count. */
export const TOP_TEN = 10;
/** How many ally suggestions the sheet lists. */
export const MAX_ALLIES = 3;

/* ---------- Header ---------- */

export interface SheetHeader {
  /** Job title, department and office from the directory, or "". */
  directoryLine: string;
  /**
   * For a Crawler not linked to Entra ID: why (no one, several people or someone already linked has their name, or Entra ID couldn't be
   * reached) and what that costs, with "Pick in Entra ID" as `action` ("" while Entra ID can't be reached). Null for a linked Crawler.
   */
  pickOffer: { text: string; action: string } | null;
  /** "Top N only" when part of their ranking is on file, else "". */
  partialBadge: string;
  consent: string;
  /** More than one crawler, so the switcher shows. */
  canSwitch: boolean;
}

/** The words on "Pick in Entra ID". */
export const PICK_ACTION = "Pick in Entra ID";

function pickOffer(person: Person, roster: Roster, resolution: Resolution | undefined, unreachable: boolean): SheetHeader["pickOffer"] {
  if (person.identity) return null;
  const until = fill("Until you pick who this {crawler} is, their email isn't filled in and Remove can't find their {bossRoom} answers.");
  if (unreachable && !resolution)
    return { text: fill("Couldn't reach Entra ID to find who this {crawler} is. Until they're linked, their email isn't filled in and Remove can't find their {bossRoom} answers."), action: "" };
  if (!resolution) return null;
  if (resolution.status === "ambiguous") return { text: `${resolution.candidates} people in Entra ID have this name. ${until}`, action: PICK_ACTION };
  const exact = resolution.status === "found" && namesMatch(resolution.person.displayName, person.name) ? resolution.person : null;
  if (!exact) return { text: `No one in Entra ID has this name. ${until}`, action: PICK_ACTION };
  // One exact match: the match on read links them, unless another Crawler already holds that person.
  const held = roster.people.some((p) => !namesMatch(p.name, person.name) && entraOf(p)?.id === exact.id);
  return held ? { text: `${fill("The one person in Entra ID with this name is already another {crawler} in your {party}.")} ${until}`, action: PICK_ACTION } : null;
}

/** Why the page's pick wasn't stored, or "" when it was. It never renames the Crawler. */
export function pickRefusal(result: LinkResult, picked: string): string {
  if (result === "taken") return fill`${picked} is already linked to another {crawler} in your {party}.`;
  if (result === "already-linked") return fill("This {crawler} is already linked to Entra ID. Refresh to see who.");
  if (result === "not-found") return fill("This {crawler} is no longer on the roster. Refresh and try again.");
  return "";
}

/** `unreachable`: their lookup failed, so no answer came. */
export function sheetHeader(person: Person, roster: Roster, resolution: Resolution | undefined, unreachable = false): SheetHeader {
  const dir = resolution?.status === "found" ? resolution.person : undefined;
  const consentOn = formatDate(person.consentDate, "MMM d, yyyy");
  return {
    directoryLine: dir && (dir.jobTitle || dir.department) ? [dir.jobTitle, dir.department, dir.office].filter(Boolean).join(" · ") : "",
    pickOffer: pickOffer(person, roster, resolution, unreachable),
    partialBadge: isPartialProfile(person) ? `Top ${person.themes.length} only` : "",
    consent: person.consentDate ? `Shared with consent${consentOn ? ` · ${consentOn}` : ""}` : "No consent recorded",
    canSwitch: roster.people.length > 1,
  };
}

export interface DraftEmail {
  title: string;
  description: string;
  subject: string;
  note: string;
}

/** Asking a crawler with part of their ranking for their full report. */
export function askAll34Email(person: Person, signOff: string): DraftEmail {
  const first = firstName(person.name);
  return {
    title: `Ask ${first} for their full 34`,
    description: `${person.name} has ${person.themes.length} of 34 themes · sent from your Outlook`,
    subject: "Could you share your full CliftonStrengths 34?",
    note: `Hi ${first},\n\nThanks for sharing your Top ${person.themes.length}. If you have your full CliftonStrengths 34 report (or can take it), I'd love to add it so I can match partners and ${fill("{quest:many}", PLAIN)} more precisely.\n\n${signOff}`,
  };
}

/** Their own summary (character sheet), in everyday words. */
export function summaryEmail(person: Person, signOff: string): DraftEmail & { label: string } {
  const first = firstName(person.name);
  return {
    label: `Email ${first}`,
    title: fill`Email ${first} their summary ({characterSheet})`,
    description: `${person.name} · sent from your Outlook`,
    subject: `${first}, your CliftonStrengths development summary`,
    // wording-ok: email to other people
    note: `Hi ${first},\n\nHere's a summary of your top strengths and the development plan we talked about. Let's use it in our next 1:1.\n\n${signOff}`,
  };
}

/** Their own character sheet, in plain words whatever the Skin (it leaves the app): how they lead, how their top themes work together, partnerships. */
export function sheetExtras(person: Person, roster: Roster, path: { label: string; detail: string } | null): SheetExtras {
  return onSkin(PLAIN, () => ({
    practices: naturalLeadership(person, 3).map((f) => leadWithThemes(f)),
    synergies: synergies(person).map((x) => ({ pair: `${x.a} + ${x.b}`, text: x.best })),
    alliances: roster.pairingHistory
      .filter((h) => h.status === "active" && h.names.includes(person.name))
      .map((h) => `${h.names.filter((n) => n !== person.name).join(" and ")}${h.date ? `, since ${formatDate(h.date, "MMMM yyyy")}` : ""}`),
    ...(path ? { path: { label: path.label, detail: path.detail } } : {}),
  }));
}

/* ---------- Lead them ---------- */

/** One way they lead, as a chip: "Speak plainly (Command, Self-Assurance)". */
export interface LeadChip {
  id: string;
  text: string;
  /** "Principle: how it looks day to day", for the chip's tooltip. */
  title: string;
  /** The colour class of its Principle. */
  dot: string;
}

/** One of the company's Principles as it shows for them. */
export interface PrincipleRow {
  id: string;
  label: string;
  dot: string;
  /** It has no Proficiencies: it shows their Themes behind it directly. */
  flat: boolean;
  /** Their Proficiencies under it with the Themes behind each, strongest first; for a flat Principle, their Themes behind it. Empty when nothing on file carries it. */
  carries: string[];
}

export interface LeadershipView {
  /** Their strongest ways to lead, a flat Principle counting as one. */
  natural: LeadChip[];
  /** With more than three Principles: their three strongest first, the rest for "show more". Null when the company has three or fewer (the chips say it). */
  principles: { first: PrincipleRow[]; rest: PrincipleRow[] } | null;
}

export function leadershipView(person: Person): LeadershipView {
  const label = (id: string) => COMPANY_MODEL.principles.find((p) => p.id === id)?.label ?? "";
  const natural = naturalLeadership(person, 3).map((f) => ({
    id: f.id,
    text: leadWithThemes(f),
    title: `${label(f.principle)}: ${f.how}`,
    dot: PRINCIPLE_DOT[f.principle] ?? "",
  }));
  const { first, rest } = COMPANY_MODEL.strongestFirst(COMPANY_MODEL.principleScores(person));
  if (!rest.length) return { natural, principles: null };
  const fits = COMPANY_MODEL.principleFits(person);
  const prof = COMPANY_MODEL.proficiencyFits(person);
  const row = (id: string): PrincipleRow => {
    const fit = fits.find((f) => f.principle.id === id)!;
    const own = prof.filter((f) => f.proficiency.principle === id);
    return {
      id,
      label: fit.principle.label,
      dot: PRINCIPLE_DOT[id] ?? "",
      flat: !own.length,
      carries: own.length
        ? own
            .filter((f) => f.score > 0)
            .sort((a, b) => b.score - a.score)
            .map((f) => practiceWithThemes({ practice: f.proficiency, themes: f.themes }))
        : fit.themes,
    };
  };
  return { natural, principles: { first: first.map((p) => row(p.id)), rest: rest.map((p) => row(p.id)) } };
}

/** The Remove dialog's own words (ADR 0013); what will go, counted from the files, comes from close-out. */
export function removeConfirm(person: Person) {
  return {
    title: fill`Remove ${person.name} from the {party}?`,
    description: "Everything that names them is deleted from your files. It can't be undone.",
    smallPrint: fill("Nothing is kept as an archive. Copies you already exported or emailed are outside {product} and stay where they are. If they come back, add them again with their consent."),
  };
}

/* ---------- Name it, claim it ---------- */

export function signatureThemes(person: Person): { top5: RankedTheme[]; top10: Record<Domain, number> } {
  return { top5: person.themes.filter((t) => t.rank <= SIGNATURE), top10: domainCounts(person.themes, TOP_TEN) };
}

export interface ClaimRow {
  theme: string;
  domain: Domain;
  best: string;
  watch: string;
}

/** At its best and what to watch for, from their own report where imported, otherwise the theme guide. */
export function claimRows(person: Person, insights: PersonInsights | undefined): ClaimRow[] {
  return signatureThemes(person).top5.map((t) => {
    const mine = insights?.themes[t.theme];
    return {
      theme: t.theme,
      domain: t.domain,
      best: mine?.succeed ? firstSentence(mine.succeed) : (THEME_GUIDE[t.theme]?.best ?? ""),
      watch: mine?.blindSpots[0] ? firstSentence(mine.blindSpots[0]) : (THEME_GUIDE[t.theme]?.watch ?? ""),
    };
  });
}

/** Themes past the Top 5, and the toggle's range ("themes 6–34"), or null when there are none. */
export function fullRanking(person: Person): { count: number; rest: RankedTheme[]; range: string } {
  const rest = person.themes.filter((t) => t.rank > SIGNATURE);
  return { count: person.themes.length, rest, range: rest.length ? `themes ${SIGNATURE + 1}–${rest[rest.length - 1]!.rank}` : "" };
}

/* ---------- Aim it ---------- */

export interface QuestForm {
  leadOptions: RankedTheme[];
  partners: Person[];
  emailError: string | null;
  canSave: boolean;
}

export function questForm(person: Person, roster: Roster, draft: DevelopmentPlan, before: DevelopmentPlan, saving: boolean): QuestForm {
  const emailCheck = parseRecipients(draft.email);
  const emailError = draft.email.trim() && (emailCheck.invalid.length > 0 || emailCheck.valid.length !== 1) ? "Enter one valid email address." : null;
  const dirty = JSON.stringify({ ...draft, updatedAt: "" }) !== JSON.stringify({ ...before, updatedAt: "" });
  return {
    leadOptions: person.themes.filter((t) => t.rank <= TOP_TEN),
    partners: roster.people.filter((p) => p.name !== person.name),
    emailError,
    canSave: dirty && draft.goal.trim().length > 0 && !emailError && !saving,
  };
}

/** The plan as saved: trimmed, stamped. */
export function cleanQuest(draft: DevelopmentPlan, now: string): DevelopmentPlan {
  return { ...draft, goal: draft.goal.trim(), approach: draft.approach.trim(), email: draft.email.trim(), keyResult: draft.keyResult.trim(), updatedAt: now };
}

/**
 * The campaign log records events, not every save: a new quest, a status
 * change, or a new goal. Editing the approach or the date adds no line ("").
 */
export function questLogLine(before: DevelopmentPlan, plan: DevelopmentPlan): string {
  const isNew = !before.updatedAt;
  if (!isNew && before.status === plan.status && before.goal.trim() === plan.goal) return "";
  const what = isNew ? "Set" : before.status !== plan.status ? STATUS_LABEL[plan.status] : "Goal changed";
  return `${what}: ${plan.goal}`;
}

/** What the quest form opens with: what's on file, or a loot-box idea laid over it. */
export function questStart(person: Person, plan: DevelopmentPlan | undefined, empty: DevelopmentPlan, directoryMail: string, prefill: QuestDraft | null) {
  const base = plan ?? { ...empty, email: directoryMail };
  const initial = prefill
    ? { ...base, goal: prefill.goal, approach: prefill.approach, leadTheme: prefill.leadTheme || base.leadTheme, status: plan && plan.status === "done" ? ("not-started" as const) : base.status }
    : base;
  const lead = plan?.leadTheme ? person.themes.find((t) => t.theme === plan.leadTheme) : undefined;
  return { base, initial, lead };
}

/* ---------- Allies and tactics ---------- */

export interface AllySuggestions {
  /** Shown instead of the list, when there's nothing to suggest. */
  empty: string;
  items: { key: string; other: Person; detail: string }[];
}

export function allySuggestions(person: Person, roster: Roster): AllySuggestions {
  if (roster.people.length < 2) return { empty: `Partner suggestions need at least two profiles; the roster has ${roster.people.length}.`, items: [] };
  const mine = pairInsights(roster.people, roster.pairingHistory)
    .filter((p) => p.a.name === person.name || p.b.name === person.name)
    .slice(0, MAX_ALLIES);
  if (mine.length === 0) return { empty: `No complementary match for ${firstName(person.name)} on the current roster.`, items: [] };
  return {
    empty: "",
    items: mine.map((s) => {
      const isA = s.a.name === person.name;
      const fits = s.fits.map((f) => (isA ? `${f.a.theme} + ${f.b.theme}` : `${f.b.theme} + ${f.a.theme}`)).join(", ");
      return {
        key: s.key,
        other: isA ? s.b : s.a,
        detail: `${s.axis ? s.axis.label : "Theme fit"}${s.fits.length > 0 ? ` · ${fits}` : ""}${s.timesPaired > 0 ? " · paired before" : ""}`,
      };
    }),
  };
}

export function tacticsLinks(person: Person, roster: Roster): { to: string; label: string }[] {
  const first = firstName(person.name);
  const q = encodeURIComponent(person.name);
  const many = roster.people.length > 1;
  return [
    { to: `/tactics?tab=coaching&person=${q}`, label: `Coaching conversation with ${first}` },
    { to: `/tactics?tab=feedback&person=${q}`, label: `Plan feedback for ${first}` },
    ...(many ? [{ to: `/tactics?tab=friction&a=${q}`, label: `Work through friction with ${first}` }] : []),
    ...(many ? [{ to: `/tactics?tab=newcomer&person=${q}`, label: `${first}'s fit and onboarding buddy` }] : []),
  ];
}
