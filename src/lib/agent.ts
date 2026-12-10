import { connectorForbiddenMessage } from "./connector-error";
import { GESTALT_SET_UP, GESTALT_SETTINGS } from "./gestalt-settings";

// Gestalt, the companion agent an organization builds in Copilot Studio (its schema name is in gestalt.config.json),
// called through the signed-in user's own Copilot Studio connection. Mordecai ships no agent: a copy whose organization has
// none has no chat (GestaltNotSetUpError), and its default install doesn't even register the connector (docs/adr/0002).
export const AGENT_NAME = "Gestalt";
// Required by the synchronous "execute and wait" API but not used by it.
const NOTIFICATION_PLACEHOLDER = "https://notificationurlplaceholder";

/**
 * What the generated Copilot Studio client gives back for a call (its response type is void; see readReply). The client is
 * reached through a glob, so tsc can't compare this with the generated signature: tests/lint/check.mjs does (tests/lint/copilot-client.types.ts).
 */
export interface CopilotStudioService {
  ExecuteCopilotAsyncV2(
    copilot: string,
    body: Record<string, unknown>,
    conversationId?: string,
    environmentId?: string,
  ): Promise<{ success: boolean; data?: unknown; error?: unknown }>;
}

/**
 * The generated Copilot Studio client, loaded only when a question is asked. A copy without the connector has no such
 * file (the setup tool writes generated/ for the connectors it added), and a static import of it would stop the whole
 * app from building. import.meta.glob finds the file when it is there and gives nothing when it isn't; the lint in
 * tests/lint/check.mjs keeps every other import of it out of src.
 */
async function copilotStudio(): Promise<CopilotStudioService> {
  const found = import.meta.glob<{ MicrosoftCopilotStudioService?: CopilotStudioService }>("../../generated/services/MicrosoftCopilotStudioService.ts");
  const load = Object.values(found)[0];
  const service = load ? (await load()).MicrosoftCopilotStudioService : undefined;
  if (!service) throw new GestaltNotSetUpError();
  return service;
}

/** No agent is named in gestalt.config.json (or the connector's code isn't in this copy): there is no chat to have. */
export class GestaltNotSetUpError extends Error {
  constructor() {
    super("gestalt is not set up");
    this.name = "GestaltNotSetUpError";
  }
}

/** The agent exists but can't be called from an app (for example, its harness). */
export class AgentUnreachableError extends Error {
  readonly status = 422;
  constructor() {
    super("agent unreachable from app");
    this.name = "AgentUnreachableError";
  }
}

// The connector reports an unsupported agent as a normal, unfinished reply
// carrying this sentence, not as an HTTP error.
const UNSUPPORTED_AGENT = /doesn'?t support agents built with the GitHub Copilot harness/i;

// What Microsoft's SDK throws, as a plain Error with no status, when the app has no connection for the data source (a copy
// whose organization never allowed the connector). Trying again can never work, so it is handled as "can't be called".
const NOT_CONNECTED = /Connection reference not found/i;
const isNotConnected = (error: unknown): boolean => error instanceof Error && NOT_CONNECTED.test(error.message);

export interface AgentReply {
  text: string;
  conversationId: string | null;
  completed: boolean;
}

// The generated client types this response as void; the documented shape is
// { responses: string[], lastResponse: string, conversationId, completed }.
// Accept only that shape (possibly with a lower-case or wrapped variant) and
// reject anything else instead of showing an empty answer.
function readReply(data: unknown): AgentReply {
  const obj = (data && typeof data === "object" ? data : null) as Record<string, unknown> | null;
  if (!obj) throw new Error("The agent returned an unexpected response.");
  const responses = Array.isArray(obj.responses)
    ? obj.responses.filter((r): r is string => typeof r === "string" && r.trim().length > 0)
    : [];
  const last = typeof obj.lastResponse === "string" ? obj.lastResponse : "";
  const text = responses.length > 0 ? responses.join("\n\n") : last;
  const conversationId =
    typeof obj.conversationId === "string"
      ? obj.conversationId
      : typeof obj.ConversationId === "string"
        ? obj.ConversationId
        : null;
  const completed = obj.completed === undefined ? true : obj.completed === true;
  if (UNSUPPORTED_AGENT.test(text) || UNSUPPORTED_AGENT.test(last)) throw new AgentUnreachableError();
  if (!text && completed) throw new Error("The agent returned an empty response.");
  return { text, conversationId, completed };
}

export async function askAgent(message: string, conversationId: string | null): Promise<AgentReply> {
  if (!GESTALT_SET_UP) throw new GestaltNotSetUpError();
  const service = await copilotStudio();
  const result = await service.ExecuteCopilotAsyncV2(
    GESTALT_SETTINGS.schema,
    {
      message,
      locale: typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US",
      notificationUrl: NOTIFICATION_PLACEHOLDER,
    },
    conversationId ?? undefined,
    // Empty: the agent is in the same environment as this app.
    GESTALT_SETTINGS.environmentId || undefined,
  );
  if (!result.success) {
    console.error("agent call failed", result.error);
    throw result.error;
  }
  return readReply(result.data as unknown);
}

/**
 * A user-safe explanation for a failed agent call. Setup problems (no agent, agent not
 * found, not callable, no access) get a specific next step; anything else
 * stays generic. The upstream message is never shown.
 */
export function agentErrorMessage(error: unknown): string {
  if (error instanceof GestaltNotSetUpError) return `${AGENT_NAME} isn't set up in your organization. Everything else here works without it.`;
  if (isNotConnected(error))
    return `Copilot Studio isn't connected to this copy, so ${AGENT_NAME} can't be called from here. Whoever set it up can turn it on once IT allows the Copilot Studio connector (see the install guide). Chat with ${AGENT_NAME} in Microsoft 365 Copilot instead.`;
  const status =
    error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  if (status === 401)
    return `Your sign-in to Copilot Studio has expired. Reconnect the Copilot Studio connection with your work account, then try again.`;
  // A data policy that blocks the connector often answers 403 too, so a bare 403 can't be told from a missing permission.
  if (status === 403) return connectorForbiddenMessage("Copilot Studio", AGENT_NAME);
  if (error instanceof AgentUnreachableError || status === 400 || status === 404 || status === 422)
    return `${AGENT_NAME} can't be called from this app: apps can't reach agents built on the GitHub Copilot harness, or agents kept in another environment. Chat with it in Microsoft 365 Copilot instead. Adding profiles, recording pairings and removing people also work right here in the app.`;
  return `Couldn't reach ${AGENT_NAME}. Try again in a moment.`;
}

/** True when the error means the agent can't be called from the app at all (not a passing failure). */
export function isAgentUnreachable(error: unknown): boolean {
  if (error instanceof AgentUnreachableError || isNotConnected(error)) return true;
  const status =
    error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  return status === 400 || status === 404 || status === 422;
}
