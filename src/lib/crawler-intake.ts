import { namesMatch } from "@/lib/names";
import { connectorErrorMessage, isConnectorPolicyBlock } from "@/lib/connector-error";
import { SEARCH_MIN_LETTERS, type DirectoryPerson } from "@/lib/directory";
import { diagnosticsText, ingestText, type IngestResult } from "@/lib/ingest";
import type { PersonInsights } from "@/lib/insights-store";
import { compactName } from "@/lib/report-import";
import { THEME_DOMAIN, entraOf, firstName, personHref, storedIdentity, type Domain, type Identity, type RankedTheme, type StoredIdentity } from "@/lib/roster";
import { checkTypedThemes, dominantDomains, type TypedCheck } from "@/lib/theme-parse";
import { plural } from "@/lib/text";
import { fill } from "@/lib/skin";

// Rules of the Add/Edit crawler form: who the Crawler is (only a person picked from Entra ID names them, ADR 0015), what the Name box
// says, what an import, a pasted list or hand-placed ranks become, when the form can save, and what a save writes. The form keeps the
// draft and renders; ingest reads reports, the directory module searches Entra ID, roster-write writes the roster.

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
  /** The text in the Name box, which searches Entra ID. */
  search: string;
  /** The person picked from the Entra ID results: only a pick names the Crawler. */
  pick: DirectoryPerson | null;
  /** What the last import's match in Entra ID said when it picked no one, or "". */
  importNote: string;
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

/**
 * A new draft. Callers that already know the person (the walkthrough, the overview's missing rows, "Add my profile", a linked Crawler's
 * "Import report") open it with them picked; an unlinked Crawler's "Import report" opens with their name as the search text.
 */
export const emptyDraft = (start: { pick?: DirectoryPerson | null; search?: string } = {}): IntakeDraft => ({
  search: start.pick?.displayName ?? start.search ?? "",
  pick: start.pick ?? null,
  importNote: "",
  text: "",
  report: null,
  issue: null,
  slots: null,
  consent: false,
});

/** Typing in the Name box: changing the text clears the pick, so what shows is always what gets saved. */
export const typeSearch = (d: IntakeDraft, search: string): IntakeDraft => (search === d.search ? d : { ...d, search, pick: null });

/** Picking a person from the results; it clears the import's note. */
export const pickPerson = (d: IntakeDraft, person: DirectoryPerson): IntakeDraft => ({ ...d, pick: person, search: person.displayName, importNote: "" });

/** Change: drop the pick and search again from the same text. */
export const changePick = (d: IntakeDraft): IntakeDraft => ({ ...d, pick: null });

/** A new import clears the last import's message. */
export const startImport = (d: IntakeDraft): IntakeDraft => ({ ...d, issue: null, importNote: "" });

/**
 * Apply an ingest result. A failure only leaves the issue; a read report replaces the typed text, and a partial one opens the slots
 * with the ranks it found. The report's name never names the Crawler by itself: it is matched in Entra ID (`importSearch`).
 */
export function afterImport(d: IntakeDraft, r: IngestResult): IntakeDraft {
  if (r.status === "failed") return { ...d, report: null, slots: null, issue: r };
  return {
    ...d,
    report: r,
    slots: r.status === "partial" ? slotsFrom(r.themes, r.expected ?? ALL) : null,
    issue: r.status === "partial" ? r : d.issue,
    text: "",
  };
}

/**
 * The name a read report gives (printed in it, else its footer's) and the first word to search Entra ID with, or null when there is
 * none or the word is one letter.
 */
export function importSearch(r: IngestResult): { name: string; term: string } | null {
  if (r.status === "failed") return null;
  const name = (r.name || r.footerName || "").trim();
  const term = name.split(/\s+/)[0] ?? "";
  return name && term.length >= 2 ? { name, term } : null;
}

/** How a report's name matched Entra ID. */
export type ImportMatch = { kind: "one"; person: DirectoryPerson } | { kind: "none" } | { kind: "several"; count: number } | { kind: "unreachable" };

/**
 * Of the people a search found, the ones with the report's name in its compact spelling (case, spaces and punctuation ignored, so a footer
 * in capitals or split mid-word still matches). Exactly one is a match; none or several are not.
 */
export function importMatch(name: string, people: DirectoryPerson[]): ImportMatch {
  const key = compactName(name);
  const same = people.filter((p) => compactName(p.displayName) === key);
  if (same.length === 1) return { kind: "one", person: same[0]! };
  return same.length ? { kind: "several", count: same.length } : { kind: "none" };
}

/**
 * The match applied: one person is picked unless the Manager already picked someone (never replaced). Otherwise nothing is picked,
 * the report's name goes in the search box, and a sentence says why, so Save stays off until the Manager picks.
 */
export function afterImportMatch(d: IntakeDraft, name: string, m: ImportMatch): IntakeDraft {
  if (d.pick) return d;
  if (m.kind === "one") return pickPerson(d, m.person);
  const note =
    m.kind === "several"
      ? `${m.count} people in Entra ID have the report's name, "${name}". Pick the one this report belongs to.`
      : m.kind === "none"
        ? `No one in Entra ID has the report's name, "${name}". Pick who this report belongs to.`
        : `Couldn't reach Entra ID to match the report's name, "${name}". Pick them once Entra ID can be reached.`;
  return { ...d, search: name, importNote: note };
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

/* ---------- The picker: what the Name box says ---------- */

/** One person as a result or the pick shows them: name, then job title and sign-in address. */
export interface PickerPerson {
  id: string;
  name: string;
  detail: string;
}

const shown = (p: DirectoryPerson): PickerPerson => ({ id: p.id, name: p.displayName, detail: [p.jobTitle, p.mail].filter(Boolean).join(" · ") });

/** The Entra ID search as the dialog holds it. */
export interface SearchState {
  search: string;
  pick: DirectoryPerson | null;
  results: { data: DirectoryPerson[] | undefined; isPending: boolean; error: unknown };
}

export type PickerView =
  | { kind: "picked"; person: PickerPerson; sentence: "" }
  | { kind: "type-more" | "searching" | "none" | "unreachable"; sentence: string }
  | { kind: "results"; people: PickerPerson[]; sentence: string };

/** Why no one can be picked while Entra ID can't be reached; a data-policy block is named, with who can lift it. */
export function unreachableSentence(error: unknown): string {
  return isConnectorPolicyBlock(error)
    ? `${connectorErrorMessage(error, "Office 365 Users")} Until then, no one can be added.`
    : "Couldn't reach Entra ID, so no one can be added yet. Try again in a moment.";
}

/** What the Name box shows under it, for the Add dialog and the Crawler page's pick alike. */
export function pickerView(s: SearchState): PickerView {
  if (s.pick) return { kind: "picked", person: shown(s.pick), sentence: "" };
  const term = s.search.trim();
  if (term.length < SEARCH_MIN_LETTERS) return { kind: "type-more", sentence: `Type ${SEARCH_MIN_LETTERS} or more letters of their name or sign-in address to search Entra ID.` };
  if (s.results.error) return { kind: "unreachable", sentence: unreachableSentence(s.results.error) };
  if (!s.results.data) return { kind: "searching", sentence: "Searching Entra ID…" };
  const n = s.results.data.length;
  if (!n) return { kind: "none", sentence: `No one in Entra ID matches "${term}". Search by first name, last name or sign-in address.` };
  return { kind: "results", people: s.results.data.map(shown), sentence: `${plural(n, "person", "people")} in Entra ID ${n === 1 ? "matches" : "match"}. Pick the person you mean.` };
}

/* ---------- Which Crawler a pick updates ---------- */

/** A Crawler as the dialog knows them: their roster name and who they are in Entra ID. */
export type Crawler = { name: string; identity?: Identity };

/**
 * The Crawler a pick updates: the one holding the picked Entra ID, else the one unlinked Crawler with the picked name. A Crawler with that
 * name who is someone else (another Entra ID, or linked elsewhere) refuses the save: two Crawlers with one name can't be told apart.
 */
export function pickTarget(pick: DirectoryPerson, people: Crawler[]): { kind: "new" } | { kind: "update"; name: string } | { kind: "refused"; sentence: string } {
  const byId = people.find((p) => entraOf(p)?.id === pick.id);
  if (byId) return { kind: "update", name: byId.name };
  const same = people.find((p) => namesMatch(p.name, pick.displayName));
  if (!same) return { kind: "new" };
  if (!same.identity) return { kind: "update", name: same.name };
  return { kind: "refused", sentence: fill`${same.name} in your {party} is a different person in Entra ID. Two {crawler:many} with the same name can't be told apart, so this person can't be added.` };
}

/* ---------- The setup screen ---------- */

/**
 * The walkthrough's sentence about the Party Entra ID found: why it found no one when it couldn't be reached or found nobody, and how to
 * search instead; nothing when it found people. Never "add people by name".
 */
export function setupSentence(s: { error: unknown; found: number }): string {
  if (s.error) return isConnectorPolicyBlock(s.error) ? unreachableSentence(s.error) : fill("Couldn't reach Entra ID to find your direct reports or {crawler:many}. Try again later.");
  if (s.found === 0) return fill('Entra ID found no direct reports or {crawler:many} for you. Use "Add someone else" to search Entra ID by name or sign-in address.');
  return "";
}

export interface Scope {
  kind: "tag" | "org";
  key: string;
  name: string;
}

export interface IntakeContext {
  /** The Crawlers already in the roster. */
  people: Crawler[];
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
  /** "This replaces <name>'s current profile." when it updates a Crawler, else "". */
  existingLine: string;
  /** Why the pick can't be saved (a same-name Crawler who is someone else), or "". */
  refusal: string;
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

export function intakeView(d: IntakeDraft, ctx: IntakeContext): IntakeView {
  const { report, slots } = d;
  const pasted = report || slots ? null : ingestText(d.text);
  const fixed = slots ? slotsComplete(slots) : null;
  const themes = slots ? (fixed ?? []) : report ? report.themes : (pasted?.themes ?? []);
  const target = d.pick ? pickTarget(d.pick, ctx.people) : null;
  const existing = target?.kind === "update" ? target.name : "";
  const refusal = target?.kind === "refused" ? target.sentence : "";
  const sections = report ? Object.keys(report.sections).length : 0;
  return {
    pasted,
    pastedPartial: pasted?.status === "partial" ? `${pasted.themes.length} of ${pasted.expected ?? ALL} ranks read.` : "",
    themes,
    dominant: dominantDomains(themes),
    typed: report ? NO_TYPED : checkTypedThemes(d.text),
    existing,
    existingLine: existing ? `This replaces ${existing}'s current profile.` : "",
    refusal,
    // Only a pick from Entra ID names the Crawler: typed text never turns Save on.
    canSave:
      !!d.pick && !refusal && themes.length > 0 && (!slots || fixed !== null) && (!pasted || pasted.status === "complete") && d.consent && !ctx.busy,
    saveLabel: existing ? fill("Update {crawler}") : ctx.guild?.kind === "tag" ? fill("Add to {guild}") : fill("Add to {party}"),
    consentLabel: fill`${d.pick ? firstName(d.pick.displayName) : "This person"} agreed to share these results with the {party}`,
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
  profile: { name: string; themes: RankedTheme[]; dominant: Domain[]; consentDate: string; identity: StoredIdentity };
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

/**
 * What saving writes, or null when the form can't save. A new Crawler is saved under the picked display name; an update keeps the roster
 * spelling (Quests, notes and Guild places key by it). Both carry who they are in Entra ID, which the write stores only where none is.
 */
export function crawlerSave(d: IntakeDraft, ctx: IntakeContext, today: string): CrawlerSave | null {
  const v = intakeView(d, ctx);
  if (!v.canSave || !d.pick) return null;
  const name = v.existing || d.pick.displayName;
  const { report } = d;
  const guild = !v.existing && ctx.guild?.kind === "tag" ? ctx.guild : undefined;
  return {
    profile: { name, themes: v.themes, dominant: v.dominant, consentDate: today, identity: storedIdentity(d.pick) },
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
