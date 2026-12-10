// The program's names: the typed call table (CALLS) and, beside it for the move, the connector operations the thin path
// answers (OPS, keyed "<tableName>.<operationName>" as the generated client sends them; docs/specs/local-route.md,
// sections 16 and 20). Both ride the one POST /api/op request and share its one name check and dispatch. An operation
// the app calls that has no handler yet sits on PENDING and answers 501 notOnThisComputerYet; any other name answers
// 400 unknownOperation. tests/gen/local-ops-complete.ts holds CALLS, OPS and PENDING equal to the connector operations
// the app calls, counted from typed calls in src. A typed call is checked before any Graph request: its name, the exact
// set of its arguments, then their values.
import { GraphRefused } from "../graph.ts";
import { ConsentRequired, NetworkUnreachable, SignInRequired } from "../tokens.ts";
import type { OpResponse, WireCode, WireError } from "../wire.ts";
import { BadParameter, callTable, checkedArgs, GraphFailure, type AnyCallTable, type Handler, type OpContext } from "./handler.ts";
import { getFileContentByPath, getFileMetadataByPath } from "./onedrive.ts";
import { directReports, manager, myProfile, searchUser, userPhoto } from "./users.ts";

/**
 * The typed calls. Empty until the first local Files ticket (#121) binds this table to the wire Module's list of calls
 * (FilesCalls in src/lib/wire-shapes.ts, which came with the Files move; docs/specs/local-route.md, section 20); then a
 * call without a handler fails to compile (tests/local/call-table-types.ts).
 */
export type WireCalls = Record<never, never>;
export const CALLS: AnyCallTable = callTable<WireCalls>({});

export const OPS: Readonly<Record<string, Handler>> = {
  "office365users.MyProfile_V2": myProfile,
  "office365users.DirectReports_V2": directReports,
  "office365users.Manager_V2": manager,
  "office365users.SearchUserV2": searchUser,
  "office365users.UserPhoto_V2": userPhoto,
  "onedriveforbusiness.GetFileContentByPath": getFileContentByPath,
  "onedriveforbusiness.GetFileMetadataByPath": getFileMetadataByPath,
};

/** Operations the app calls that this program does not answer yet. Shrinks each slice; empty once every connector is in. */
export const PENDING: readonly string[] = [
  // Release 1.14.0's person lookup by directory id; the Directory ticket answers it (#124).
  "office365users.UserProfile_V2",
  "onedriveforbusiness.GetFileContent",
  "onedriveforbusiness.CreateFile",
  "onedriveforbusiness.UpdateFile",
  "onedriveforbusiness.DeleteFile",
  "sharepointonline.GetFileContentByPath",
  "sharepointonline.GetFileMetadataByPath",
  "sharepointonline.CreateFile",
  "sharepointonline.UpdateFile",
  "sharepointonline.GetItems",
  "sharepointonline.PostItem",
  "sharepointonline.DeleteItem",
  "excelonlinebusiness.GetTables",
  "excelonlinebusiness.GetItems",
  "office365.CalendarGetTables",
  "office365.GetEventsCalendarViewV3",
  "office365.V4CalendarPostItem",
  "office365.SendEmailV2",
  "microsoftforms.GetFormDetailsById",
  "microsoftforms.GetFormResponseById",
  // Not microsoftcopilotstudio.ExecuteCopilotAsyncV2: the SDK stand-in answers it in the page, so the program never knows it.
];

const NAME = /^[A-Za-z0-9_]{1,64}$/;

const MESSAGES: Partial<Record<WireCode, string>> = {
  notOnThisComputerYet: "This doesn't work on this computer yet.",
  unknownOperation: "This operation isn't available on this computer.",
  badParameter: "The request had a value this computer can't use.",
  signInRequired: "Your Microsoft 365 sign-in has ended.",
  networkUnreachable: "Microsoft 365 can't be reached from this computer.",
  notApproved: "Your organization hasn't approved this app yet.",
  graphError: "Something went wrong on this computer. Try again.",
  accountChanged: "The work account signed in on this computer changed.",
};
const failure = (status: number, code: WireCode, message = MESSAGES[code] ?? ""): OpResponse => {
  const error: WireError = { status, code, message };
  return { success: false, error };
};

/** The operation endpoint's answer to a call whose envelope carries an account counter other than the program's (the account fence, program.ts). */
export const accountChanged = (): OpResponse => failure(401, "accountChanged");

/**
 * The answer to one POST /api/op body: a handler's result, or a failure with a status the app branches on. Never throws.
 * A typed call and a connector name pass the one name check below. `calls` is the typed table: CALLS, or while
 * CALLS is empty a test-only one (tests/local/probe-calls.ts), passed here or through the test entry.
 */
export async function dispatch(body: unknown, ctx: OpContext, calls: AnyCallTable = CALLS): Promise<OpResponse> {
  const started = Date.now();
  const req = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const { tableName, operationName, parameters } = req;
  if (typeof tableName !== "string" || typeof operationName !== "string" || !NAME.test(tableName) || !NAME.test(operationName)) {
    ctx.log.write({ event: "op", status: 400, code: "unknownOperation" });
    return failure(400, "unknownOperation");
  }
  const key = `${tableName}.${operationName}`;
  const answer = await run(key, parameters, ctx, calls);
  ctx.log.write({ event: "op", op: key, status: answer.error?.status ?? 200, code: answer.error?.code, ms: Date.now() - started });
  return answer;
}

async function run(key: string, parameters: unknown, ctx: OpContext, calls: AnyCallTable): Promise<OpResponse> {
  const typed = Object.hasOwn(calls, key) ? calls[key] : undefined;
  if (!typed && PENDING.includes(key)) return failure(501, "notOnThisComputerYet");
  // A connector name's handler is a function; a typed call's is its fields, args and run.
  const handler = typed ?? (Object.hasOwn(OPS, key) ? OPS[key] : undefined);
  if (!handler) return failure(400, "unknownOperation");
  if (parameters !== undefined && (parameters === null || typeof parameters !== "object" || Array.isArray(parameters))) return failure(400, "badParameter");
  const params = (parameters ?? {}) as Record<string, unknown>;
  try {
    if (typeof handler === "function") return await handler(params, ctx);
    // A typed call: the exact arguments, then their values, then the handler; a refusal here has sent no request.
    const args = handler.args(checkedArgs(handler.fields, params));
    return { success: true, data: await handler.run(args, ctx) };
  } catch (e) {
    if (e instanceof SignInRequired) return failure(401, "signInRequired");
    if (e instanceof ConsentRequired) return failure(403, "notApproved");
    if (e instanceof NetworkUnreachable) return failure(503, "networkUnreachable");
    if (e instanceof BadParameter) return failure(400, "badParameter");
    if (e instanceof GraphFailure) return failure(e.status, e.code, e.message);
    // A bug in the program (GraphRefused included): logged by its name only.
    ctx.log.write({ event: e instanceof GraphRefused ? "graphRefused" : "programError", op: key });
    return failure(500, "graphError");
  }
}
