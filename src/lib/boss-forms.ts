import { validSure } from "@/lib/party-stats";
import { MicrosoftFormsService } from "../../generated";
import { CALIBRATION } from "@/lib/boss-content";
import { themeFrom } from "@/lib/boss-engine";
import type { ApproachId, RawResponse } from "@/lib/boss-types";
import type { FormMap } from "@/lib/boss-store";
import { safeUrl } from "@/lib/safe-url";
import { connectorErrorMessage, isBlockedActionError, routeFailure, routeFailureMessage } from "@/lib/connector-error";
import { DOMAINS } from "@/lib/roster";

// The Microsoft Forms vote source. Mordecai reads responses by response
// number and learns which question is which from one test vote the manager
// sends during setup (the form's own question list isn't available here).

export class FormsError extends Error {
  constructor(
    message: string,
    readonly kind: "not-found" | "access" | "other",
  ) {
    super(message);
  }
}

/**
 * A failure of the On this computer route, as the error this module throws, or null for every other failure (all of them under
 * CMR). It is read before the generic reading below, so a route's "not here" is never taken for a missing response, and a sign-in
 * that has ended or an approval not given reads as an access problem.
 */
function routeFormsError(error: unknown): FormsError | null {
  const kind = routeFailure(error);
  if (!kind) return null;
  return new FormsError(routeFailureMessage(kind), kind === "signIn" || kind === "notApproved" ? "access" : "other");
}

/** A connector call of this Module: a method the organization's data policy left out of the connector code is thrown as a FormsError that says so; every other failure passes through. */
async function guarded<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (isBlockedActionError(e)) throw new FormsError(connectorErrorMessage(e, "Microsoft Forms"), "other");
    throw e;
  }
}

function classify(error: unknown): "not-found" | "access" | "other" {
  const e = (error && typeof error === "object" ? error : {}) as Record<string, unknown>;
  const status = Number(e.status ?? e.statusCode);
  const msg = typeof e.message === "string" ? e.message : "";
  if (status === 404 || /not\s*found|does not exist|ResponseNotFound/i.test(msg)) return "not-found";
  if (status === 401 || status === 403 || /unauthori[sz]ed|forbidden|access/i.test(msg)) return "access";
  return "other";
}

/** The form id from a pasted link (any Forms link that carries id= or FormId=), or a pasted id. */
export function parseFormLink(input: string): { id: string; link: string } | null {
  const t = input.trim();
  if (!t) return null;
  if (/^[A-Za-z0-9_-]{20,}$/.test(t)) return { id: t, link: `https://forms.office.com/Pages/ResponsePage.aspx?id=${t}` };
  const safe = safeUrl(t);
  if (!safe || !/^https:\/\//i.test(safe)) return null;
  let u: URL;
  try {
    u = new URL(safe);
  } catch {
    return null;
  }
  if (!/(^|\.)forms\.(office|microsoft)\.com$|(^|\.)forms\.cloud\.microsoft$/i.test(u.hostname)) return null;
  const id = u.searchParams.get("id") ?? u.searchParams.get("FormId") ?? u.searchParams.get("formId") ?? u.searchParams.get("formid");
  if (!id || !/^[A-Za-z0-9_-]{20,}$/.test(id)) return null;
  return { id, link: `https://forms.office.com/Pages/ResponsePage.aspx?id=${id}` };
}

/** A short link only works with the long form; say so plainly. */
export function isShortFormsLink(input: string): boolean {
  return /forms\.(office|microsoft)\.com\/r\//i.test(input) || /forms\.cloud\.microsoft\/r\//i.test(input);
}

export async function formDetails(formId: string): Promise<{ title: string; status: string }> {
  const r = await guarded(() => MicrosoftFormsService.GetFormDetailsById(formId, "title,status,createdDate,modifiedDate"));
  if (!r.success) {
    const onTheRoute = routeFormsError(r.error);
    if (onTheRoute) throw onTheRoute;
    const kind = classify(r.error);
    console.warn("forms details failed", kind);
    throw new FormsError(
      kind === "not-found"
        ? "Microsoft Forms couldn't find that form. Check the link, and that you own the form."
        : kind === "access"
          ? "Microsoft Forms didn't allow access. Reconnect Microsoft Forms, then try again."
          : "Microsoft Forms didn't respond. Try again in a moment.",
      kind,
    );
  }
  return { title: String(r.data?.title ?? ""), status: String(r.data?.status ?? "") };
}

/** One response by number, or null when that number doesn't exist (yet). */
export async function readResponse(formId: string, n: number): Promise<Record<string, unknown> | null> {
  const r = await guarded(() => MicrosoftFormsService.GetFormResponseById(formId, n));
  if (!r.success) {
    const onTheRoute = routeFormsError(r.error);
    if (onTheRoute) throw onTheRoute;
    const kind = classify(r.error);
    if (kind === "not-found") return null;
    throw new FormsError(kind === "access" ? "Microsoft Forms didn't allow access to responses. Reconnect Microsoft Forms." : "Microsoft Forms didn't respond.", kind);
  }
  const d = r.data;
  return d && typeof d === "object" ? (d as Record<string, unknown>) : null;
}

const META = /^(responder|submitDate|responseId|id|@odata\.|submitter|responderName|startDate|completionTime)/i;

/** Learn the question map from the manager's test vote. */
export function learnMap(record: Record<string, unknown>): { map: FormMap | null; missing: string[] } {
  const entries = Object.entries(record).filter(([k]) => !META.test(k));
  const find = (test: (v: string) => boolean) => entries.find(([, v]) => typeof v === "string" || typeof v === "number" ? test(String(v).trim()) : false)?.[0] ?? "";
  const first = find((v) => themeFrom(v) === CALIBRATION.first);
  const second = find((v) => themeFrom(v) === CALIBRATION.second);
  const third = find((v) => themeFrom(v) === CALIBRATION.third);
  const why = find((v) => v.toLowerCase() === CALIBRATION.why);
  const want = find((v) => v === String(CALIBRATION.want));
  const most = find((v) => /^A\b/.test(v));
  const least = find((v) => /^B\b/.test(v));
  const next = find((v) => v.toLowerCase() === CALIBRATION.next.toLowerCase());
  const sure = find((v) => v === String(CALIBRATION.sure));
  const useful = find((v) => themeFrom(v) === CALIBRATION.useful);
  const change = find((v) => v.toLowerCase() === CALIBRATION.change);
  const missing: string[] = [];
  if (!first) missing.push(`"Strength #1" (pick ${CALIBRATION.first})`);
  if (!second) missing.push(`"Strength #2" (pick ${CALIBRATION.second})`);
  if (!third) missing.push(`"Strength #3" (pick ${CALIBRATION.third})`);
  if (!why) missing.push(`"Why? (one line)" (type ${CALIBRATION.why})`);
  return { map: first && second && third && why ? { first, second, third, why, want, most, least, next, sure, useful, change } : null, missing };
}

/** A map learned before v1.6.0: it still reads votes, but the new questions and retitled approach questions need a new test vote (K6). */
export function needsNewTestVote(map: FormMap): boolean {
  return map.sure === undefined;
}

function parseTime(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "";
  const iso = Date.parse(v);
  if (Number.isFinite(iso) && /\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(iso).toISOString();
  // "10/27/2026 5:34:12 PM" (UTC) as Forms sends it.
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(v.trim());
  if (m) {
    let h = Number(m[4]) % 12;
    if (m[7] && m[7].toUpperCase() === "PM") h += 12;
    if (!m[7]) h = Number(m[4]);
    return new Date(Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h, Number(m[5]), Number(m[6] ?? 0))).toISOString();
  }
  return Number.isFinite(iso) ? new Date(iso).toISOString() : "";
}

const approach = (v: unknown): ApproachId | null => {
  const m = typeof v === "string" ? /^([ABCD])\b/.exec(v.trim()) : null;
  return m ? (m[1] as ApproachId) : null;
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The optional v1.6.0 answers, by question key; a question the form doesn't ask is left out. */
export function optionalAnswers(get: (q: "next" | "sure" | "useful" | "change") => unknown, asked: (q: "next" | "sure" | "useful" | "change") => boolean): Pick<RawResponse, "next" | "sure" | "useful" | "change"> {
  const out: Pick<RawResponse, "next" | "sure" | "useful" | "change"> = {};
  if (asked("next")) {
    const v = text(get("next"), 40).toLowerCase();
    out.next = DOMAINS.find((d) => d.toLowerCase() === v) ?? null;
  }
  if (asked("sure")) {
    const raw = get("sure");
    const v = typeof raw === "number" ? raw : Number(text(raw, 3) || NaN);
    out.sure = Number.isInteger(v) && validSure([v]).length ? v : null;
  }
  if (asked("useful")) out.useful = themeFrom(get("useful")) ?? "";
  if (asked("change")) out.change = text(get("change"), 300);
  return out;
}

export function normalizeForms(record: Record<string, unknown>, map: FormMap, n: number, arrived: string): RawResponse {
  const want = Number(map.want ? record[map.want] : NaN);
  return {
    source: "forms",
    ref: String(n),
    voter: String(record.responder ?? record.responderEmail ?? "").trim().toLowerCase(),
    submitted: parseTime(record.submitDate) || arrived,
    picks: [themeFrom(record[map.first]), themeFrom(record[map.second]), themeFrom(record[map.third])],
    why: typeof record[map.why] === "string" ? String(record[map.why]).slice(0, 300) : "",
    want: Number.isInteger(want) && want >= 1 && want <= 5 ? want : null,
    most: map.most ? approach(record[map.most]) : null,
    least: map.least ? approach(record[map.least]) : null,
    ...optionalAnswers((q) => record[map[q]!], (q) => !!map[q]),
  };
}
