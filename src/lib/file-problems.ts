import { unknownPlaceholders } from "@/lib/skin";
import { capitalize } from "@/lib/text";

// How a problem in a file a Company admin writes is put in plain words: the company file
// (company-model/company-file.ts, readCompanyFile) and the Skins in it (skin-check.ts, readSkin) word their
// shared problems here, so a sentence, a limit or a helper is changed in one place for both readers.

/** The most characters an id, a name and a sentence can have: in a company file, and in any Skin. */
export const TEXT_LIMIT = { id: 40, name: 80, text: 300 } as const;

export type Obj = Record<string, unknown>;

/** A JSON object: not null, and not a list. */
export const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The problems both readers find, each as the sentence a Company admin reads. `owner` names a part ("the
 * Principle "Create clarity"", "the Skin "Harbor""); `what` names a value as the sentence's subject
 * (`"label" of Principle 2`, `item 3 of "values" of Culture and values`).
 */
export const problem = {
  missing: (owner: string, key: string) => `${capitalize(owner)} is missing "${key}".`,
  unknownField: (owner: string, key: string) => `${capitalize(owner)} has a field the format doesn't know: "${key}".`,
  notText: (what: string) => `${capitalize(what)} should be text.`,
  notObject: (what: string) => `${capitalize(what)} should be a JSON object.`,
  notList: (what: string) => `${capitalize(what)} should be a list.`,
};

/** Text over `limit`, counted in characters: one problem, or none. */
export function lengthProblems(v: string, what: string, limit: number): string[] {
  const n = [...v].length;
  return n > limit ? [`${capitalize(what)} is ${n} characters long. The most it can be is ${limit}.`] : [];
}

/** One problem for each placeholder no Skin fills in: each must name a glossary term ({crawler}, {battle:plain}), or be one of `own`. */
export function placeholderProblems(v: string, what: string, own: readonly string[] = []): string[] {
  return unknownPlaceholders(v)
    .filter((ph) => !own.includes(ph))
    .map((ph) => `${capitalize(what)} has ${ph}, which isn't a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.`);
}
