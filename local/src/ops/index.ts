// The operation table: the only connector operations the program answers, keyed "<tableName>.<operationName>"
// as the generated client sends them (docs/specs/local-route.md, section 16). An operation the app calls that has
// no handler yet sits on PENDING and answers 501 notOnThisComputerYet; any other name answers 400
// unknownOperation. tests/gen/local-ops-complete.ts holds the table plus PENDING equal to what the app calls.
import { GraphRefused } from "../graph.ts";
import { NetworkUnreachable, SignInRequired } from "../tokens.ts";
import type { OpResponse, WireCode, WireError } from "../wire.ts";
import { BadParameter, GraphFailure, type Handler, type OpContext } from "./handler.ts";
import { getFileContentByPath, getFileMetadataByPath } from "./onedrive.ts";
import { directReports, manager, myProfile, searchUser, userPhoto } from "./users.ts";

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
  "microsoftcopilotstudio.ExecuteCopilotAsyncV2",
];

const NAME = /^[A-Za-z0-9_]{1,64}$/;

const MESSAGES: Partial<Record<WireCode, string>> = {
  notOnThisComputerYet: "This doesn't work on this computer yet.",
  unknownOperation: "This operation isn't available on this computer.",
  badParameter: "The request had a value this computer can't use.",
  signInRequired: "Your Microsoft 365 sign-in has ended.",
  networkUnreachable: "Microsoft 365 can't be reached from this computer.",
  graphError: "Something went wrong on this computer. Try again.",
};
const failure = (status: number, code: WireCode, message = MESSAGES[code] ?? ""): OpResponse => {
  const error: WireError = { status, code, message };
  return { success: false, error };
};

/** The answer to one POST /api/op body: a handler's result, or a failure with a status the app branches on. Never throws. */
export async function dispatch(body: unknown, ctx: OpContext): Promise<OpResponse> {
  const started = Date.now();
  const req = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const { tableName, operationName, parameters } = req;
  if (typeof tableName !== "string" || typeof operationName !== "string" || !NAME.test(tableName) || !NAME.test(operationName)) {
    ctx.log.write({ event: "op", status: 400, code: "unknownOperation" });
    return failure(400, "unknownOperation");
  }
  const key = `${tableName}.${operationName}`;
  const answer = await run(key, parameters, ctx);
  ctx.log.write({ event: "op", op: key, status: answer.error?.status ?? 200, code: answer.error?.code, ms: Date.now() - started });
  return answer;
}

async function run(key: string, parameters: unknown, ctx: OpContext): Promise<OpResponse> {
  if (PENDING.includes(key)) return failure(501, "notOnThisComputerYet");
  const handler = Object.hasOwn(OPS, key) ? OPS[key] : undefined;
  if (!handler) return failure(400, "unknownOperation");
  if (parameters !== undefined && (parameters === null || typeof parameters !== "object" || Array.isArray(parameters))) return failure(400, "badParameter");
  try {
    return await handler((parameters ?? {}) as Record<string, unknown>, ctx);
  } catch (e) {
    if (e instanceof SignInRequired) return failure(401, "signInRequired");
    if (e instanceof NetworkUnreachable) return failure(503, "networkUnreachable");
    if (e instanceof BadParameter) return failure(400, "badParameter");
    if (e instanceof GraphFailure) return failure(e.status, e.code, e.message);
    // A bug in the program (GraphRefused included): logged by its name only.
    ctx.log.write({ event: e instanceof GraphRefused ? "graphRefused" : "programError", op: key });
    return failure(500, "graphError");
  }
}
