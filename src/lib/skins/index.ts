import type { Skin } from "@/lib/skin";
import { skin as dungeon } from "./dungeon";
import { skin as plain } from "./plain";

// The Skin registry: every Skin built into the app. A Skin is one folder here (./<id>/, exporting one
// `skin`: its id, name, product name, words, labels, look and optional flourishes) and one line in SKINS.
// Nothing outside this folder names a Skin: skin.ts reads them from here, and so do the wording check and
// the tests (docs/adr/0011-company-models-and-skins-are-data.md, "Add a Skin"). The plain words every
// Skin's words are glossed with are the reference vocabulary (./plain-words.ts), not a Skin of their own.

/** Every built-in Skin, in the order the Company admin's screen lists them. Its id is saved in settings and company files. */
export const SKINS: readonly Skin[] = [dungeon, plain];

/**
 * The plain Skin: its words are the plain words. It is always allowed, whatever the company file lists,
 * a Manager whose Skin the company doesn't offer falls back to it, and text that leaves the app (emails,
 * downloads, Copilot briefs) is read on it.
 */
export const PLAIN: Skin = plain;

/** The Skin the app starts on, until the company file says which one the Manager sees. */
export const START_SKIN: Skin = dungeon;
