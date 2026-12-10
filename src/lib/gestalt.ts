// Gestalt's per-install settings: which Copilot Studio agent Ask Gestalt calls. Mordecai ships none (gestalt.config.json
// is empty), because Gestalt only exists in an organization that built its own (docs/adr/0002): a copy that pointed at
// the original author's agent could never reach it. An organization with its own Gestalt fills in the file once; updates
// keep it. Pure, so the rules are checked in tests/gen/gestalt.ts; the file itself is read in gestalt-settings.ts.
export interface GestaltSettings {
  /** The agent's schema name in Copilot Studio (for example "Default_Gestalt_1a2b3c"). Empty: Gestalt isn't set up. */
  schema: string;
  /** The Power Platform environment that holds the agent. Empty: the same one as this app. */
  environmentId: string;
  /** Where the agent is published in Microsoft 365 Copilot, from its share link. Empty: no link is shown. */
  copilotUrl: string;
}

export const NO_GESTALT: GestaltSettings = { schema: "", environmentId: "", copilotUrl: "" };

const SCHEMA_NAME = /^[A-Za-z0-9_]{1,128}$/;
const ENVIRONMENT_ID = /^[A-Za-z0-9-]{1,64}$/;

/** An absolute https link, or empty (a share link is never a script, a plain-http page or a path inside this app). */
function httpsLink(value: string): string {
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}

const text = (o: Record<string, unknown>, key: string): string => (typeof o[key] === "string" ? o[key].trim() : "");

/** What gestalt.config.json says, checked: a missing, empty or garbled entry reads as not set up, never as a guess. */
export function readGestaltSettings(raw: unknown): GestaltSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NO_GESTALT;
  const o = raw as Record<string, unknown>;
  const schema = text(o, "schema");
  if (!SCHEMA_NAME.test(schema)) return NO_GESTALT;
  const environmentId = text(o, "environmentId");
  return {
    schema,
    environmentId: ENVIRONMENT_ID.test(environmentId) ? environmentId : "",
    copilotUrl: httpsLink(text(o, "copilotUrl")),
  };
}

/** Does this organization have its own Gestalt, so the chat has an agent to call? */
export const gestaltSetUp = (s: GestaltSettings): boolean => s.schema !== "";

/** The data source the setup tool registers for Copilot Studio in ms.config.json. */
export const COPILOT_STUDIO_SOURCE = "microsoftcopilotstudio";

/**
 * Does this copy have the Copilot Studio connection? `refs` is ms.config.json's connectionReferences, read at build time. An
 * organization can name its agent in gestalt.config.json without the connector (a default install adds none, or Microsoft
 * refused it): the chat could never reach the agent then, so Ask Gestalt stays off instead of failing on every question.
 */
export function copilotStudioConnected(refs: unknown): boolean {
  if (!refs || typeof refs !== "object" || Array.isArray(refs)) return false;
  return Object.values(refs as Record<string, unknown>).some((ref) => {
    if (!ref || typeof ref !== "object") return false;
    const { dataSources, id } = ref as { dataSources?: unknown; id?: unknown };
    return (Array.isArray(dataSources) && dataSources.includes(COPILOT_STUDIO_SOURCE)) || (typeof id === "string" && id.endsWith(`shared_${COPILOT_STUDIO_SOURCE}`));
  });
}
