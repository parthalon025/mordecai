// The Gestalt settings this copy was built with (gestalt.config.json, kept across updates). Read once, here.
import file from "../../gestalt.config.json";
import { gestaltSetUp, readGestaltSettings } from "./gestalt";

export const GESTALT_SETTINGS = readGestaltSettings(file);
/** True only when the organization has its own Gestalt (its agent is named in gestalt.config.json). */
export const GESTALT_SET_UP = gestaltSetUp(GESTALT_SETTINGS);
