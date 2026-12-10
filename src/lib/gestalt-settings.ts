// The Gestalt settings this copy was built with (gestalt.config.json, kept across updates) and whether it has the connector.
// Read once, here, at build time.
import { copilotStudioConnected, gestaltSetUp, readGestaltSettings } from "./gestalt";

// Found with a glob, not a static import: a copy set up before the settings file existed has none, and a static import would
// stop the whole app from building. A missing file reads as no Gestalt (see readGestaltSettings).
const settingsFile = import.meta.glob("../../gestalt.config.json", { eager: true, import: "default" });
// Only the connections from ms.config.json, so the rest of that file (app and environment ids) stays out of the bundle.
const connections = import.meta.glob("../../ms.config.json", { eager: true, import: "connectionReferences" });

export const GESTALT_SETTINGS = readGestaltSettings(Object.values(settingsFile)[0]);
/** True only when the organization has its own Gestalt (its agent is named in gestalt.config.json) and this copy has the Copilot Studio connection. */
export const GESTALT_SET_UP = gestaltSetUp(GESTALT_SETTINGS) && copilotStudioConnected(Object.values(connections)[0]);
