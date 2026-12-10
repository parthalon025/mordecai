import { THEME_DOMAIN, type Domain } from "@/lib/roster";
import type { RawResponse, ReasonEntry, Session } from "@/lib/boss-types";
import { fromSkin, midWord, productName } from "@/lib/skin";
import { removeNames } from "@/lib/names";

// The one owner of why text and its privacy rules (ADR 0006, 0010, 0016). Why lines are
// coded into reason tags by fixed word rules (no AI); tags are shown as tags and
// counts, never as quotes, and outlive deleted text. Text is kept in
// boss-sessions.json until the manager deletes it (no timed purge). Every exit
// path takes a copy from `safeCopy`; no other module reads or writes whyText.

export const REASON_TAGS = ["customer", "people", "process", "risk", "speed", "long term", "evidence"] as const;
export type ReasonTag = (typeof REASON_TAGS)[number] | "untagged";

// wording-ok: keyword lists matched against voters' text, never shown
const RULES: Record<(typeof REASON_TAGS)[number], string[]> = {
  customer: ["customer", "client", "buyer", "user", "account", "consumer"],
  people: ["people", "person", "colleague", "relationship", "trust", "morale", "feel", "feeling", "listen", "coach", "support", "everyone"],
  process: ["process", "plan", "step", "structure", "organize", "checklist", "system", "routine", "order", "priorit"],
  risk: ["risk", "danger", "safe", "safety", "careful", "caution", "worst", "protect", "avoid", "legal", "compliance", "escalat"],
  speed: ["fast", "quick", "now", "urgent", "today", "immediate", "asap", "deadline", "right away"],
  "long term": ["long term", "long-term", "future", "sustain", "strategy", "strategic", "vision", "lasting", "years"],
  evidence: ["data", "evidence", "fact", "number", "log", "measure", "metric", "research", "analy", "proof"],
};

const STEMS = new Set(["priorit", "escalat", "analy"]);
const PATTERNS = Object.fromEntries(
  REASON_TAGS.map((t) => [t, new RegExp(`\\b(?:${RULES[t].map((w) => (STEMS.has(w) ? `${w}\\w*` : `${w.replace(/[-\s]/g, "[-\\s]")}(?:s|es|ly)?`)).join("|")})\\b`, "i")]),
) as Record<(typeof REASON_TAGS)[number], RegExp>;

/** Reason tags for one why line, in fixed order; "untagged" when no rule matches. */
export function tagReason(text: string): ReasonTag[] {
  const t = (text ?? "").trim();
  const tags = t ? REASON_TAGS.filter((tag) => PATTERNS[tag].test(t)) : [];
  return tags.length ? tags : ["untagged"];
}

/** Percentage (rounded) of lines with at least one tag. */
export function tagCoverage(lines: string[]): number {
  if (!lines.length) return 0;
  const tagged = lines.filter((l) => tagReason(l)[0] !== "untagged").length;
  return Math.round((tagged / lines.length) * 100);
}

const DOMAIN_TAGS: Record<Domain, ReasonTag[]> = {
  Executing: ["process", "speed"],
  Influencing: ["customer", "speed"],
  "Relationship Building": ["people"],
  "Strategic Thinking": ["long term", "evidence", "risk"],
};

/** Whether a why line agrees with its picks: it names a pick, or its tags fit a picked domain. Null when untagged. */
export function matchesPicks(text: string, picks: string[]): boolean | null {
  const lower = (text ?? "").toLowerCase();
  if (picks.some((p) => p && new RegExp(`\\b${p.toLowerCase().replace(/[-]/g, "\\-")}\\b`).test(lower))) return true;
  const tags = tagReason(text);
  if (tags[0] === "untagged") return null;
  const domains = new Set(picks.map((p) => THEME_DOMAIN[p]).filter(Boolean));
  return [...domains].some((d) => DOMAIN_TAGS[d].some((t) => tags.includes(t)));
}

const isSetup = (t: string) => t.trim().toLowerCase() === "setup check";

/** Save new why lines from a live read, with their tags. Refs already tagged are never re-saved (their text may have been deleted). */
export function captureWhy(s: Session, responses: RawResponse[]): Session {
  const loadouts = new Map(s.loadouts.map((l) => [l.ref, l]));
  let whyText = s.whyText;
  let reasons = s.reasons;
  for (const r of responses) {
    const l = loadouts.get(r.ref);
    const text = (r.why ?? "").trim();
    if (!l || !text || isSetup(text) || reasons?.[r.ref]) continue;
    whyText = { ...(whyText ?? {}), [r.ref]: text };
    reasons = { ...(reasons ?? {}), [r.ref]: { tags: tagReason(text), matches: matchesPicks(text, l.picks) } };
  }
  return whyText === s.whyText && reasons === s.reasons ? s : { ...s, whyText, reasons };
}

/** Delete one Session's saved why text; tags stay. */
export function withoutWhyText(s: Session): Session {
  if (!s.whyText) return s;
  const { whyText: _w, ...rest } = s;
  void _w;
  return rest;
}

/** Delete the saved why text of some responses; their reason tags stay. */
function withoutWhyOf(s: Session, refs: readonly string[]): Session {
  if (!s.whyText || !refs.some((r) => r in s.whyText!)) return s;
  const kept = Object.fromEntries(Object.entries(s.whyText).filter(([ref]) => !refs.includes(ref)));
  const { whyText: _w, ...rest } = s;
  void _w;
  return Object.keys(kept).length ? { ...rest, whyText: kept } : rest;
}

/**
 * A Session's saved why text once people leave the Party. Their own lines (`own`, their response refs) are deleted (ADR 0013). In every
 * other saved line their names become "[person]" by the rule Remove uses for the Manager's text (`removeNames`; a name in `keep`, everyone
 * who stays, is never rewritten), and every other character stays (ADR 0016). Reason tags and matches stay as they were, never worked out
 * again from the new text; `captureWhy` never saves a tagged line again, so a later read of the original answers can't bring the name back.
 * `named`: another Crawler's saved line named them. The same Session comes back when there was nothing to change.
 */
export function whyAfterLeaving(s: Session, o: { own: readonly string[]; names: readonly string[]; keep: readonly string[] }): { session: Session; named: boolean } {
  const rest = withoutWhyOf(s, o.own);
  if (!rest.whyText) return { session: rest, named: false };
  let named = false;
  const whyText = Object.fromEntries(
    Object.entries(rest.whyText).map(([ref, text]) => {
      const out = removeNames(text, o.names, { keep: o.keep });
      named ||= out !== text;
      return [ref, out];
    }),
  );
  return { session: named ? { ...rest, whyText } : rest, named };
}

/** Delete saved why text for some Sessions, or all; tags stay. Deleting a Session deletes its text with it. */
export function deleteWhyIn(list: Session[], ids: string[] | "all"): Session[] {
  return list.map((s) => (ids === "all" || ids.includes(s.id) ? withoutWhyText(s) : s));
}

export function hasWhyText(s: Session): boolean {
  return Object.keys(s.whyText ?? {}).length > 0;
}

export function sessionsWithWhy(list: Session[]): number {
  return list.filter(hasWhyText).length;
}

/** Saved why text for one response, for the manager's private views; undefined once deleted. */
export function savedWhy(s: Session, ref: string): string | undefined {
  return s.whyText?.[ref];
}

/** A response without its live why text. */
export function stripWhy(r: RawResponse): RawResponse {
  const { why: _why, ...rest } = r;
  void _why;
  return rest;
}

/** A stale copy can't bring deleted why text back: a ref already tagged in the file keeps only the text the file has. */
function keepDeleted(incoming: Session, stored: Session | undefined): Session {
  if (!stored || !incoming.whyText) return incoming;
  const text = Object.fromEntries(Object.entries(incoming.whyText).filter(([ref]) => stored.whyText?.[ref] !== undefined || !stored.reasons?.[ref]));
  const out: Session = { ...incoming, reasons: { ...(incoming.reasons ?? {}), ...(stored.reasons ?? {}) } };
  if (Object.keys(text).length) out.whyText = text;
  else delete out.whyText;
  return out;
}

const hash = (t: string) => {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0;
  return h;
};

/** Why lines for a window from the live read only, without names, in a stable shuffled order. */
export function whyLines(responses: RawResponse[], refs: string[]): string[] {
  const set = new Set(refs);
  return responses
    .filter((r) => set.has(r.ref) && r.why && r.why.trim() && !isSetup(r.why))
    .map((r) => r.why!.trim())
    .sort((a, b) => hash(a) - hash(b));
}

/**
 * Why lines to show for a window, without names: saved text first, then the live
 * read; a line whose text was deleted shows as its tags, never as a quote.
 */
export function whyView(s: Session, responses: RawResponse[], refs?: string[]): { quotes: string[]; tags: ReasonEntry[] } {
  const w1 = s.windows.find((w) => w.kind === "vote1")?.id;
  const list = refs ?? s.loadouts.filter((l) => l.window === w1 && !l.flags.panel).map((l) => l.ref);
  const live = new Map(responses.map((r) => [r.ref, r.why ?? ""]));
  const quotes: string[] = [];
  const tags: ReasonEntry[] = [];
  for (const ref of list) {
    const saved = s.whyText?.[ref];
    if (saved) quotes.push(saved);
    else if (s.reasons?.[ref]) tags.push(s.reasons[ref]);
    else {
      const t = (live.get(ref) ?? "").trim();
      if (t && !isSetup(t)) quotes.push(t);
    }
  }
  return { quotes: quotes.sort((a, b) => hash(a) - hash(b)), tags: tags.sort((a, b) => a.tags.join().localeCompare(b.tags.join())) };
}

/** The Confidential line of an export that holds why text, naming the product as the Skin does. */
export const whyExportNote = () => `Confidential: contains why text. Deleting why text in ${productName()} does not delete this export.`;
export const PRIVATE_NOTE = "Confidential: private to the manager.";
const PRIVATE_NO_WHY_NOTE = "Confidential: private to the manager. Why text left out.";

/** The Confidential lines and why headings of a Private export. */
export interface PrivateWhyHead {
  /** Confidential line for the top of every sheet. */
  note: string;
  /** Confidential line for the Loadouts sheet. */
  loadoutsNote: string;
  /** Column headings for the why cells. */
  columns: string[];
}

export function privateWhyHead(optIn: boolean): PrivateWhyHead {
  return {
    note: optIn ? whyExportNote() : PRIVATE_NOTE,
    loadoutsNote: optIn ? whyExportNote() : PRIVATE_NO_WHY_NOTE,
    columns: [...(optIn ? ["Why"] : []), "Reason tags", "Matches picks"],
  };
}

/** The why part of a Private export for one Session. */
export interface PrivateWhy extends PrivateWhyHead {
  /** Cells for one response: [Why,] Reason tags, Matches picks. */
  cells: (ref: string) => string[];
}

/**
 * Where a copy of a Session's why data goes:
 * - store: boss-sessions.json; text kept, live why never; deleted text never returns from a stale copy.
 * - private-export: the manager's Private export; text only on opt-in, marked Confidential.
 * - shared: Share export, shared Bestiary, totals and Gestalt-readable files; never text.
 * - screen: the shared screen; quotes without names, tags only once text is deleted.
 */
export type WhyDestination = "store" | "private-export" | "shared" | "screen";

/** A copy of a Session's why data that is safe for one destination. Every exit path takes its copy here. */
export function safeCopy(to: "store", s: Session, o?: { stored?: Session }): Session;
export function safeCopy(to: "shared", s: Session): Session;
export function safeCopy(to: "private-export", s: Session, o: { optIn: boolean; live?: Record<string, RawResponse> }): PrivateWhy;
export function safeCopy(to: "screen", s: Session, o: { responses: RawResponse[]; refs?: string[] }): { quotes: string[]; tags: ReasonEntry[] };
export function safeCopy(
  to: WhyDestination,
  s: Session,
  o?: { stored?: Session; optIn?: boolean; live?: Record<string, RawResponse>; responses?: RawResponse[]; refs?: string[] },
): Session | PrivateWhy | { quotes: string[]; tags: ReasonEntry[] } {
  switch (to) {
    case "store":
      return keepDeleted({ ...s, held: s.held.map(stripWhy) }, o?.stored);
    case "shared":
      return { ...withoutWhyText(s), held: s.held.map(stripWhy) };
    case "screen":
      return whyView(s, o?.responses ?? [], o?.refs);
    case "private-export": {
      const optIn = !!o?.optIn;
      const live = o?.live ?? {};
      return {
        ...privateWhyHead(optIn),
        cells: (ref) => {
          const r = s.reasons?.[ref];
          const tags = r ? r.tags.join("; ") : "";
          const matches = r?.matches == null ? "" : r.matches ? "yes" : "no";
          return optIn ? [s.whyText?.[ref] ?? (r ? "" : (live[ref]?.why ?? "")), tags, matches] : [tags, matches];
        },
      };
    }
  }
}

/** Tag counts (a line may carry several), coverage and matches for a Session. Never any text. */
export function reasonSummary(s: Session): { counts: Record<ReasonTag, number>; coverage: number; lines: number; matching: number } {
  const counts = Object.fromEntries([...REASON_TAGS, "untagged"].map((t) => [t, 0])) as Record<ReasonTag, number>;
  const entries = Object.values(s.reasons ?? {});
  for (const e of entries) for (const t of e.tags) if (t in counts) counts[t as ReasonTag]++;
  const tagged = entries.filter((e) => e.tags[0] !== "untagged").length;
  return { counts, coverage: entries.length ? Math.round((tagged / entries.length) * 100) : 0, lines: entries.length, matching: entries.filter((e) => e.matches === true).length };
}

/** The guided steps that delete the original answers in Microsoft Forms (Mordecai can't). */
export const CLEAR_FORM_STEPS: string[] = fromSkin(() => [
  `Open your ${midWord("bossRoom", true)} form in Microsoft Forms and choose Responses.`,
  "Choose More options (…), then Delete all responses, and confirm.",
  "If the form saves to an Excel workbook, open it and delete the answer rows too (or delete the workbook).",
  "On the SharePoint list option, the list items for deleted Sessions are deleted for you.",
]);
