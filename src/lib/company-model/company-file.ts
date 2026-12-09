import { companyModel, type CompanyModel } from "@/lib/company-model/model";
import type { CircleFocus, CompanyModelData } from "@/lib/company-model/types";
import { THEME_DOMAIN } from "@/lib/roster";
import { builtInSkin, hasPlaceholder, unknownPlaceholders, type Skin } from "@/lib/skin";
import { TEXT_LIMIT, readSkin } from "@/lib/skin-check";
import { PLAIN } from "@/lib/skins";

// The company file (`<product>.company/1`, documented in docs/specs/schemas/README.md): one org-wide,
// read-only JSON document holding the Company model, the Skins a company's Managers may use, the default
// Skin and, optionally, the company's own Skins (each checked by readSkin, as every built-in Skin is).
// Every file is read through readCompanyFile, which lists every problem in plain words,
// naming each part by its label (or its place when it has none); a file with any problem gives no
// model. All file text is untrusted data, rendered as text.

/** The format id. `<product>` stands in for the product's new name until it is chosen. */
export const COMPANY_FORMAT = "<product>.company/1";

export interface CompanyFile {
  format: typeof COMPANY_FORMAT;
  /** The Skin ids the company's Managers may pick from; the plain Skin is always allowed as well. */
  allowedSkins: string[];
  /** The Skin a Manager starts with. */
  defaultSkin: string;
  model: CompanyModelData;
  /** The company's own Skins, in the shape of the built-in ones, each with an id no built-in Skin has. */
  skins?: Skin[];
}

export type CompanyFileRead = { ok: true; file: CompanyFile; model: CompanyModel } | { ok: false; problems: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "a", "a and b", "a, b and c" */
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * What each part of the file may hold. Text fields are checked by Checker.shape; lists and parts are
 * walked by checkModel. A trailing "?" makes a field optional.
 */
type Field = "id" | "name" | "text" | "names" | "themes" | "list" | "part" | "other";
type Shape = Record<string, Field | `${Field}?`>;
const FOCUS: string[] = ["own", "others", "reuse"] satisfies CircleFocus[];
/** The most characters an id, a name and a sentence can have: the same as in any Skin. */
const LIMIT = TEXT_LIMIT;

const FILE: Shape = { format: "other", allowedSkins: "list", defaultSkin: "id", model: "part", skins: "list?" };
const MODEL: Shape = {
  principles: "list",
  managerExpectations: "list?",
  performanceConversation: "part?",
  circlesOfImpact: "part?",
  supportReferral: "part?",
  cultureAndValues: "part?",
  callsOn: "part?",
};
const PRINCIPLE: Shape = { id: "id", label: "name", light: "text", personAsk: "text", check: "text", themes: "themes?", proficiencies: "list?" };
const PROFICIENCY: Shape = { id: "id", label: "name", how: "text", themes: "themes", ask: "text", habit: "text" };
const EXPECTATION: Shape = { id: "id", label: "name", practices: "list", themes: "themes", plan: "text", check: "text" };
const PRACTICE: Shape = { label: "name", how: "text" };
const PERFORMANCE: Shape = { name: "name", season: "name", seasonWeeks: "other", perYear: "other" };
/** How many times a year a Performance conversation may happen: each divides the year into whole months. */
const PER_YEAR = [1, 2, 3, 4, 6, 12];
const CIRCLES: Shape = { circles: "list", mentoring: "id" };
const CIRCLE: Shape = { id: "id", game: "name", label: "name", hint: "text", focus: "id", themes: "themes" };
const REFERRAL: Shape = { program: "name", line: "text" };
const CULTURE: Shape = { lenses: "list", culture: "names?", values: "names?" };
const LENS: Shape = { label: "name", text: "text" };

/** Collects every problem in one file. `owner` is a noun phrase naming the part being checked. */
class Checker {
  problems: string[] = [];
  add(p: string) {
    this.problems.push(p);
  }
  /** Checks a part's fields against its shape: unknown fields, and each text field. */
  shape(o: Obj, owner: string, shape: Shape) {
    for (const k of Object.keys(o)) if (!Object.hasOwn(shape, k)) this.add(`${cap(owner)} has a field the format doesn't know: "${k}".`);
    for (const [k, f] of Object.entries(shape)) {
      const required = !f.endsWith("?");
      const kind = f.replace("?", "") as Field;
      if (kind === "id" || kind === "name" || kind === "text") {
        this.text(o, k, owner, required, LIMIT[kind]);
        const v = o[k];
        if (typeof v === "string" && kind === "id" && hasPlaceholder(v)) this.add(`"${k}" of ${owner} has a placeholder. Ids stay the same in every Skin, so they hold none.`);
        else if (typeof v === "string" && kind !== "id") this.placeholders(v, `"${k}" of ${owner}`);
      }
      else if (kind === "names")
        this.list(o, k, owner, required).forEach((v, i) => {
          if (typeof v !== "string" || !v.trim()) this.add(`Item ${i + 1} of "${k}" of ${owner} should be text.`);
          else {
            this.length(v, `item ${i + 1} of "${k}" of ${owner}`, LIMIT.name);
            this.placeholders(v, `item ${i + 1} of "${k}" of ${owner}`);
          }
        });
      else if (kind === "themes")
        for (const t of this.list(o, k, owner, required))
          if (typeof t !== "string" || !Object.hasOwn(THEME_DOMAIN, t)) this.add(`${JSON.stringify(t)} under ${owner} isn't one of the 34 CliftonStrengths Themes.`);
    }
  }
  text(o: Obj, key: string, owner: string, required: boolean, limit: number) {
    const v = o[key];
    if (v === undefined || (typeof v === "string" && !v.trim())) {
      if (required) this.add(`${cap(owner)} is missing "${key}".`);
    } else if (typeof v !== "string") this.add(`"${key}" of ${owner} should be text.`);
    else this.length(v, `"${key}" of ${owner}`, limit);
  }
  /** Placeholders a Skin can't fill in: each must name a glossary term ({crawler}, {battle:plain}). `what` names the text. */
  placeholders(v: string, what: string) {
    for (const p of unknownPlaceholders(v))
      this.add(`${cap(what)} has ${p}, which isn't a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.`);
  }
  /** Text over its limit, counted in characters. `what` names it, ready to start a sentence. */
  length(v: string, what: string, limit: number) {
    const n = [...v].length;
    if (n > limit) this.add(`${cap(what)} is ${n} characters long. The most it can be is ${limit}.`);
  }
  /** A list's items; none when it's left out (a problem when required) or isn't a list (always a problem). */
  list(o: Obj, key: string, owner: string, required: boolean): unknown[] {
    const v = o[key];
    if (v === undefined) {
      if (required) this.add(`${cap(owner)} is missing "${key}".`);
      return [];
    }
    if (Array.isArray(v)) return v;
    this.add(`"${key}" of ${owner} should be a list.`);
    return [];
  }
  /** A list of parts, each checked against its shape: the ones that are objects, with their names. */
  parts(o: Obj, key: string, owner: string, required: boolean, shape: Shape, name: (x: Obj, i: number) => string): [Obj, string][] {
    return this.list(o, key, owner, required).flatMap((v, i): [Obj, string][] => {
      const n = name(isObj(v) ? v : {}, i);
      if (!isObj(v)) {
        this.add(`${cap(n)} should be a JSON object.`);
        return [];
      }
      this.shape(v, n, shape);
      return [[v, n]];
    });
  }
  /** An optional part checked against its shape, or null when it's left out. */
  part(o: Obj, key: string, owner: string, shape: Shape): Obj | null {
    const v = o[key];
    if (v === undefined) return null;
    if (!isObj(v)) {
      this.add(`${cap(owner)} should be a JSON object.`);
      return null;
    }
    this.shape(v, owner, shape);
    return v;
  }
  /** One problem per id used by more than one part of a kind, naming the parts by label. */
  uniqueIds(kind: string, items: Obj[], key = "label") {
    const by = new Map<string, Obj[]>();
    for (const x of items) if (typeof x.id === "string" && x.id.trim()) by.set(x.id, [...(by.get(x.id) ?? []), x]);
    for (const [id, xs] of by)
      if (xs.length > 1) this.add(`The id "${id}" is used by more than one ${kind}: ${andList(xs.map((x) => `"${String(x[key] ?? "")}"`))}. Give each its own id.`);
  }
}

/** Names a part by its label (the Principle "Create clarity"), or by its place when it has none (Principle 2). */
const named = (kind: string, key = "label", of = "") => (o: Obj, i: number) =>
  typeof o[key] === "string" && o[key].trim() ? `the ${kind} "${o[key]}"` : `${kind} ${i + 1}${of ? ` of ${of}` : ""}`;

function checkModel(c: Checker, m: Obj) {
  c.shape(m, "the model", MODEL);
  const principles = c.parts(m, "principles", "the model", true, PRINCIPLE, named("Principle"));
  if (Array.isArray(m.principles) && !m.principles.length) c.add("The model has no Principles. Add at least one.");
  c.uniqueIds("Principle", principles.map(([p]) => p));
  const proficiencies: Obj[] = [];
  for (const [pr, owner] of principles) {
    const profs = c.parts(pr, "proficiencies", owner, false, { ...PROFICIENCY, proficiencies: "other?" }, named("Proficiency", "label", owner));
    proficiencies.push(...profs.map(([x]) => x));
    for (const [x, name] of profs)
      if (x.proficiencies !== undefined)
        c.add(`${cap(name)} has Proficiencies of its own. A company file has at most two levels: Principles, and the Proficiencies under them.`);
    const own = Array.isArray(pr.themes) ? pr.themes : [];
    if (profs.length && own.length) c.add(`${cap(owner)} has Proficiencies, so its Themes go on its Proficiencies, not on the Principle.`);
    else if (!own.length && !profs.some(([x]) => Array.isArray(x.themes) && x.themes.length))
      c.add(`${cap(owner)} has no Themes, either its own or through its Proficiencies. Name at least one Theme that carries it.`);
  }
  c.uniqueIds("Proficiency", proficiencies);

  const expectations = c.parts(m, "managerExpectations", "the model", false, EXPECTATION, named("Manager expectation"));
  c.uniqueIds("Manager expectation", expectations.map(([x]) => x));
  for (const [x, owner] of expectations) c.parts(x, "practices", owner, true, PRACTICE, named("practice", "label", owner));

  const perf = c.part(m, "performanceConversation", "the Performance conversation", PERFORMANCE);
  const weeks = perf?.seasonWeeks;
  const goodWeeks = Number.isInteger(weeks) && (weeks as number) >= 1 && (weeks as number) <= 26;
  if (perf && !goodWeeks) c.add('"seasonWeeks" of the Performance conversation should be a whole number of weeks from 1 to 26.');
  const perYear = perf?.perYear;
  if (perf && perYear === undefined) c.add('The Performance conversation is missing "perYear".');
  else if (perf && !PER_YEAR.includes(perYear as number))
    c.add(`"perYear" of the Performance conversation should be how many times a year it happens: ${PER_YEAR.slice(0, -1).join(", ")} or ${PER_YEAR[PER_YEAR.length - 1]}.`);
  else if (perf && goodWeeks && (weeks as number) > Math.floor(52 / (perYear as number)))
    c.add(
      `The Performance season is ${weeks} weeks long, but the Performance conversation comes every ${Math.floor(52 / (perYear as number))} weeks. Make the season shorter, or the conversation less often.`,
    );

  const circles = c.part(m, "circlesOfImpact", "the Circles of impact", CIRCLES);
  if (circles) {
    const list = c.parts(circles, "circles", "the Circles of impact", true, CIRCLE, named("circle of impact", "game"));
    c.uniqueIds("circle of impact", list.map(([x]) => x), "game");
    for (const [x, name] of list)
      if (typeof x.focus === "string" && x.focus.trim() && !FOCUS.includes(x.focus)) c.add(`"focus" of ${name} should be "own", "others" or "reuse".`);
    const mentoring = circles.mentoring;
    if (typeof mentoring === "string" && mentoring.trim() && !list.some(([x]) => x.id === mentoring))
      c.add(`Mentoring falls into "${mentoring}", which isn't the id of one of the Circles of impact.`);
  }

  c.part(m, "supportReferral", "the Support referral", REFERRAL);
  const culture = c.part(m, "cultureAndValues", "Culture and values", CULTURE);
  if (culture) c.parts(culture, "lenses", "Culture and values", true, LENS, named("lens", "label", "Culture and values"));

  // Which Proficiencies each activity in the app calls on: activity keys are free, values are Proficiency ids.
  const calls = m.callsOn;
  if (calls !== undefined && !isObj(calls)) c.add('"callsOn" of the model should be a JSON object.');
  else if (calls) {
    const ids = new Set(proficiencies.map((x) => x.id));
    for (const activity of Object.keys(calls))
      for (const id of c.list(calls, activity, `the activity "${activity}" in "callsOn"`, true))
        if (typeof id !== "string" || !ids.has(id)) c.add(`The activity "${activity}" calls on ${JSON.stringify(id)}, which isn't the id of a Proficiency.`);
  }
}

/**
 * The company's own Skins, each through the check every built-in Skin goes through (readSkin) and with
 * an id no other Skin has; undefined when the file defines none. Their problems go into `c`.
 */
function checkSkins(c: Checker, raw: Obj): Skin[] | undefined {
  const listed = c.list(raw, "skins", "the company file", false);
  const skins: Skin[] = [];
  listed.forEach((v, i) => {
    const read = readSkin(v, `Skin ${i + 1} of "skins"`);
    if (!read.ok) return read.problems.forEach((p) => c.add(p));
    if (builtInSkin(read.skin.id)) return c.add(`The Skin "${read.skin.name}" has the id "${read.skin.id}", which a Skin built into the app already has. Give it its own id.`);
    skins.push(read.skin);
  });
  c.uniqueIds("Skin", listed.filter(isObj), "name");
  return raw.skins === undefined ? undefined : skins;
}

/** Reads a company file (its JSON text, or the parsed value) and lists every problem in plain words. */
export function readCompanyFile(raw: unknown): CompanyFileRead {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw.replace(/^\uFEFF/, ""));
    } catch {
      return { ok: false, problems: ["The company file isn't valid JSON."] };
    }
  }
  if (!isObj(raw)) return { ok: false, problems: ["The company file isn't a JSON object."] };
  const c = new Checker();
  const should = `It should be "${COMPANY_FORMAT}".`;
  if (raw.format === undefined) c.add(`The company file is missing "format". ${should}`);
  else if (raw.format !== COMPANY_FORMAT) c.add(`The company file's "format" is ${JSON.stringify(raw.format)}. ${should}`);
  c.shape(raw, "the company file", FILE);
  const skins = c.list(raw, "allowedSkins", "the company file", true);
  const twice = new Set<string>();
  skins.forEach((s, i) => {
    if (typeof s !== "string" || !s.trim()) c.add(`Skin ${i + 1} of "allowedSkins" should be a Skin id.`);
    else if (skins.indexOf(s) === i) c.length(s, `Skin ${i + 1} of "allowedSkins"`, LIMIT.id);
    else if (!twice.has(s)) {
      twice.add(s);
      c.add(`The Skin "${s}" is allowed more than once. List each Skin once.`);
    }
  });
  const skin = raw.defaultSkin;
  if (typeof skin === "string" && skin.trim() && skin !== PLAIN.id && !skins.includes(skin))
    c.add(`The default Skin "${skin}" isn't one of "allowedSkins". ${PLAIN.name} is always allowed too.`);
  if (raw.model === undefined) c.add('The company file is missing "model".');
  else if (!isObj(raw.model)) c.add('"model" of the company file should be a JSON object.');
  else checkModel(c, raw.model);
  const own = checkSkins(c, raw);
  if (c.problems.length) return { ok: false, problems: c.problems };
  // The company's Skins as read: copies, all data, so nothing else in the file's object reaches the Skin in use.
  const file = (own ? { ...raw, skins: own } : raw) as unknown as CompanyFile;
  return { ok: true, file, model: companyModel(file.model) };
}
