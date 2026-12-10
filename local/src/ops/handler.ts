// The handler Interface every connector file implements, and the failures a handler throws. Graph failures keep
// Graph's status (a missing file must stay 404: src/lib/drive.ts reads it as "no file yet") with a fixed sentence
// per status class, never Graph's own text (docs/specs/local-route.md, section 3).
import type { GraphPort, GraphResponse } from "../graph.ts";
import type { Log } from "../log.ts";
import type { OpResponse, WireCode } from "../wire.ts";

export interface OpContext {
  graph: GraphPort;
  /** The signed-in Manager's directory id, read once per account (GET /me?$select=id). */
  meId(): Promise<string>;
  /** Config fullProfiles: other people's job title, department and office are requested. */
  fullProfiles: boolean;
  log: Log;
}
export type Handler = (params: Record<string, unknown>, ctx: OpContext) => Promise<OpResponse>;

/** A parameter the handler refuses (named in the program only; the value is never logged). */
export class BadParameter extends Error {
  constructor(param: string) {
    super(`Bad parameter: ${param}`);
    this.name = "BadParameter";
  }
}

/** A Graph answer the handler did not map itself: its status reaches the app, with a fixed sentence. */
export class GraphFailure extends Error {
  readonly status: number;
  readonly code: WireCode;
  constructor(status: number, code: WireCode = "graphError") {
    super(failureMessage(status));
    this.name = "GraphFailure";
    this.status = status;
    this.code = code;
  }
}

/**
 * The fixed sentence for a failed Graph status. Only 404's names "not found": src/lib/drive.ts's isNotFound also
 * matches the message, so any other status must never say it.
 */
export function failureMessage(status: number): string {
  if (status === 404) return "The item was not found in Microsoft 365.";
  if (status === 403) return "Microsoft 365 refused this request for your account.";
  if (status === 409) return "That item already exists or changed in Microsoft 365.";
  if (status === 429) return "Microsoft 365 is busy right now. Try again in a moment.";
  if (status >= 500) return "Microsoft 365 had a problem answering. Try again in a moment.";
  return "Microsoft 365 didn't accept this request.";
}

/** Throws GraphFailure for any status of 400 and up; returns the response otherwise. */
export function ok(res: GraphResponse): GraphResponse {
  if (res.status >= 400) throw new GraphFailure(res.status);
  return res;
}

/** Graph JSON without its "@odata.*" annotations. */
export function withoutAnnotations(o: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!k.startsWith("@odata.")) out[k] = v;
  return out;
}

/** Base64 text of bytes, for the wire. */
export const base64 = (b: Uint8Array): string => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64");

/* ---------- Typed calls (docs/specs/local-route.md, section 20) ---------- */

/** One call in a list of calls: the arguments it takes and the result it answers with. */
export interface CallSpec<A = unknown, R = unknown> {
  args: A;
  result: R;
}
/** A list of calls, keyed "<area>.<method>" in the same form as a connector's "<table>.<operation>". */
export type CallList<L> = { [K in keyof L]: CallSpec };
/** For each argument of a call: whether the page must send it. The list's own optional marks decide, so a handler cannot disagree with it. */
export type ArgFields<A> = { readonly [P in keyof A]-?: undefined extends A[P] ? "optional" : "required" };

/**
 * The handler of one call. `fields` names every argument: the dispatch refuses a call whose arguments are not exactly
 * those (a renamed parameter, a stray one, a missing one) before `args` or `run` is reached, so nothing reads as
 * empty by accident. `args` checks the values and throws BadParameter; `run` is the only place a Graph request starts.
 */
export interface TypedHandler<S extends CallSpec> {
  readonly fields: ArgFields<S["args"]>;
  args(raw: Record<string, unknown>): S["args"];
  run(args: S["args"], ctx: OpContext): Promise<S["result"]>;
}
/** The handler table over a list of calls: a call without a handler, or a handler without a call, does not compile. */
export type CallTable<L extends CallList<L>> = { readonly [K in keyof L]: TypedHandler<L[K]> };

/** What the dispatch reads: any call table, by name. */
export type AnyCallTable = Readonly<Record<string, TypedHandler<CallSpec<never, unknown>>>>;
/** Fixes a table to its list of calls; the table is checked against the list here, and read by name in the dispatch. */
export const callTable = <L extends CallList<L>>(table: CallTable<L>): AnyCallTable => table as unknown as AnyCallTable;

/** The arguments of a call as the handler's `args` reads them: exactly the declared fields, the required ones present. Throws BadParameter. */
export function checkedArgs(fields: Readonly<Record<string, "required" | "optional">>, raw: Record<string, unknown>): Record<string, unknown> {
  for (const name of Object.keys(raw)) if (!Object.hasOwn(fields, name)) throw new BadParameter(name);
  for (const [name, kind] of Object.entries(fields)) if (kind === "required" && raw[name] === undefined) throw new BadParameter(name);
  return raw;
}
