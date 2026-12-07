import { connectorErrorMessage } from "@/lib/connector-error";
import { diagnosticsText, ingestText, type IngestResult } from "@/lib/ingest";
import type { PersonInsights } from "@/lib/insights-store";
import { compactName } from "@/lib/report-import";
import { THEME_DOMAIN, personHref, type Domain, type RankedTheme } from "@/lib/roster";
import { checkTypedThemes, dominantDomains, type TypedCheck } from "@/lib/theme-parse";
import { plural } from "@/lib/text";
import { fill } from "@/lib/skin";

// Rules of the Add/Edit crawler form: what an import, a pasted list or hand-placed
// ranks become, when the form can save, and what a save writes. The form keeps the
// draft and renders; ingest reads reports, roster-write writes the roster.

/** Slots in rank order; "" is a rank not placed yet. */
export type RankSlots = string[];

export function slotsFrom(themes: RankedTheme[], length: number): RankSlots {
  const slots: RankSlots = Array.from({ length }, () => "");
  for (const t of themes) if (t.rank <= length) slots[t.rank - 1] = t.theme;
  return slots;
}

/** Ranked themes when every slot holds a different theme, else null. */
export function slotsComplete(slots: RankSlots): RankedTheme[] | null {
  if (slots.some((s) => !s) || new Set(slots).size !== slots.length) return null;
  return slots.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! }));
}

const ALL = 34;
const HAND_LENGTH = 5;

export interface IntakeDraft {
  name: string;
  /** Typed or pasted themes; ignored while a report or slots are in use. */
  text: string;
  /** A report we could read (complete or partial). */
  report: IngestResult | null;
  /** What to tell the manager about the last import: a failure, or a partial read. */
  issue: IngestResult | null;
  /** Ranks placed by hand (partial import, partial paste or "enter by hand"). */
  slots: RankSlots | null;
  consent: boolean;
}

export const emptyDraft = (name: string): IntakeDraft => ({ name, text: "", report: null, issue: null, slots: null, consent: false });

/** A new import clears the last import's message. */
export const startImport = (d: IntakeDraft): IntakeDraft => ({ ...d, issue: null });

/**
 * Apply an ingest result. A failure only leaves the issue; a read report replaces
 * the typed text, and a partial one opens the slots with the ranks it found.
 * The report's name fills the field only when it was blank when the import began.
 */
export function afterImport(d: IntakeDraft, r: IngestResult, nameAtStart: string): IntakeDraft {
  if (r.status === "failed") return { ...d, report: null, slots: null, issue: r };
  return {
    ...d,
    report: r,
    slots: r.status === "partial" ? slotsFrom(r.themes, r.expected ?? ALL) : null,
    issue: r.status === "partial" ? r : d.issue,
    text: "",
    name: !nameAtStart.trim() && r.name ? r.name : d.name,
  };
}

/**
 * The footer name to look up in the directory, or "" for none. Footer-only names
 * are uppercase and can be split mid-word, so the directory's spelling is better.
 */
export function directoryLookupFor(r: IngestResult, nameAtStart: string): string {
  if (r.status === "failed" || nameAtStart.trim() || !r.footerName) return "";
  return !r.name || compactName(r.name) === compactName(r.footerName) ? r.footerName : "";
}

/** The directory's spelling replaces the name unless the manager has typed their own since. */
export function nameFromDirectory(current: string, r: IngestResult, found: string): string {
  return found && (!current.trim() || current === r.name) ? found : current;
}

/** Of the directory people found for the first word, the one whose name matches the footer. */
export function footerMatch(footerName: string, people: { displayName: string }[]): string {
  const key = compactName(footerName);
  return people.find((p) => compactName(p.displayName) === key)?.displayName ?? "";
}

/** The first word to search the directory with, or "" when too short to search. */
export function footerSearchTerm(footerName: string): string {
  const first = footerName.trim().split(/\s+/)[0] ?? "";
  return first.length < 2 ? "" : first;
}

export const removeReport = (d: IntakeDraft): IntakeDraft => ({ ...d, report: null, slots: null, issue: null });
export const pasteInstead = (d: IntakeDraft): IntakeDraft => ({ ...d, issue: null, slots: null });
export const enterByHand = (d: IntakeDraft): IntakeDraft => ({ ...d, slots: slotsFrom([], HAND_LENGTH) });
export const cancelSlots = (d: IntakeDraft): IntakeDraft => ({ ...d, slots: null });
/** A partial pasted list opens the slots with the ranks it found. */
export function placeTheRest(d: IntakeDraft): IntakeDraft {
  const pasted = ingestText(d.text);
  return { ...d, slots: slotsFrom(pasted.themes, pasted.expected ?? ALL) };
}

export interface Scope {
  kind: "tag" | "org";
  key: string;
  name: string;
}

export interface IntakeContext {
  /** Names already in the roster. */
  people: { name: string }[];
  /** The guild in view, if any. */
  guild?: Scope;
  /** A save or an import is running. */
  busy: boolean;
}

export interface IssueView {
  tone: "failed" | "partial";
  messages: { key: string; text: string }[];
  /** Image reports: hand the picture to Gestalt. */
  askGestalt: boolean;
  /** Paste the list or enter the order by hand (every failure). */
  alternatives: boolean;
}

export interface IntakeView {
  /** The pasted list read as a report; null while a report or slots are in use. */
  pasted: IngestResult | null;
  /** "5 of 34 ranks read." for a partial pasted list, else "". */
  pastedPartial: string;
  /** What would be saved, in rank order. */
  themes: RankedTheme[];
  dominant: Domain[];
  typed: TypedCheck;
  /** The roster name this replaces, or "". */
  existing: string;
  canSave: boolean;
  saveLabel: string;
  consentLabel: string;
  /** Preview line when nothing can be saved yet. */
  empty: string;
  /** The attached report's facts, e.g. "34 themes · 12 pages · personal insights for 34 themes". */
  reportSummary: string;
  /** The typed-or-pasted box shows when no report or slots are in use. */
  showTyping: boolean;
  issue: IssueView | null;
}

const NO_TYPED: TypedCheck = { unknown: [], duplicates: [] };
const sameName = (a: string, b: string) => a.toLowerCase() === b.trim().toLowerCase();

export function intakeView(d: IntakeDraft, ctx: IntakeContext): IntakeView {
  const { report, slots } = d;
  const name = d.name.trim();
  const pasted = report || slots ? null : ingestText(d.text);
  const fixed = slots ? slotsComplete(slots) : null;
  const themes = slots ? (fixed ?? []) : report ? report.themes : (pasted?.themes ?? []);
  const existing = ctx.people.find((p) => sameName(p.name, name))?.name ?? "";
  const sections = report ? Object.keys(report.sections).length : 0;
  return {
    pasted,
    pastedPartial: pasted?.status === "partial" ? `${pasted.themes.length} of ${pasted.expected ?? ALL} ranks read.` : "",
    themes,
    dominant: dominantDomains(themes),
    typed: report ? NO_TYPED : checkTypedThemes(d.text),
    existing,
    canSave:
      name.length > 1 && themes.length > 0 && (!slots || fixed !== null) && (!pasted || pasted.status === "complete") && d.consent && !ctx.busy,
    saveLabel: existing ? fill("Update {crawler}") : ctx.guild?.kind === "tag" ? fill("Add to {guild}") : fill("Add to {party}"),
    consentLabel: fill`${name ? name.split(/\s+/)[0] : "This person"} agreed to share these results with the {party}`,
    empty: slots ? "Place a different theme at every rank to save." : "No CliftonStrengths themes found yet.",
    reportSummary: report
      ? `${report.status === "partial" ? `${report.themes.length} of ${report.expected ?? ALL} ranks read` : `${report.themes.length} themes`} · ${report.pages} ${report.pages === 1 ? "page" : "pages"}${sections > 0 ? ` · personal insights for ${plural(sections, "theme")}` : ""}`
      : "",
    showTyping: !report && !slots,
    issue: d.issue && {
      tone: d.issue.status === "failed" ? "failed" : "partial",
      messages: d.issue.issues.map((i) => ({ key: i.errorClass, text: i.message })),
      askGestalt: d.issue.status === "failed" && d.issue.diagnostics.errorClass === "image",
      alternatives: d.issue.status === "failed",
    },
  };
}

/** What the manager asks Gestalt when the report is a picture. */
export const imageAsk = (): string => fill("Add this {crawler}'s strengths from the image I'm attaching");

/** File facts to share when asking for help: no names, themes or report text. */
export const importDetails = (issue: IngestResult): string => diagnosticsText(issue);

export interface CrawlerSave {
  /** The roster entry (roster-write upsertProfile). */
  profile: { name: string; themes: RankedTheme[]; dominant: Domain[]; consentDate: string };
  /** The report's personal insights, kept apart from the roster; null when it had none. */
  insights: PersonInsights | null;
  /** Adding while a guild you made is in view puts them in that guild too. */
  joinGuild: { id: string; name: string; member: true } | null;
  /** Shown when joining the guild fails. */
  joinGuildError: string;
  /** Toast after the roster is saved. */
  saved: { title: string; description: string };
  /** Where to go after saving. */
  href: string;
}

/** What saving writes, or null when the form can't save. */
export function crawlerSave(d: IntakeDraft, ctx: IntakeContext, today: string): CrawlerSave | null {
  const v = intakeView(d, ctx);
  if (!v.canSave) return null;
  const name = v.existing || d.name.trim();
  const { report } = d;
  const guild = !v.existing && ctx.guild?.kind === "tag" ? ctx.guild : undefined;
  return {
    profile: { name, themes: v.themes, dominant: v.dominant, consentDate: today },
    insights: report && Object.keys(report.sections).length > 0 ? { name, source: report.fileName, importedOn: today, themes: report.sections } : null,
    joinGuild: guild ? { id: guild.key.slice(4), name, member: true } : null,
    joinGuildError: guild ? fill`Couldn't add ${name} to ${guild.name}. Add them on the {Guild:many} page.` : "",
    saved: {
      title: v.existing ? fill("{Crawler} updated") : guild ? fill("New {crawler} joined the {guild}") : fill("New {crawler} joined the {party}"),
      description: guild ? `${name} · also added to ${guild.name}` : name,
    },
    href: personHref(name),
  };
}

/** The message when the roster write fails. */
export const saveError = (err: unknown): string => connectorErrorMessage(err, "OneDrive for Business").replace("load data from", "save to");
