import { companyModel, type CompanyModel } from "@/lib/company-model/model";
import type { CircleFocus, CompanyModelData } from "@/lib/company-model/types";
import { TEXT_LIMIT, isObj, lengthProblems, placeholderProblems, problem, type Obj } from "@/lib/file-problems";
import { THEME_DOMAIN } from "@/lib/roster";
import { builtInSkin, hasPlaceholder, type Skin } from "@/lib/skin";
import { isSkinName, readSkin } from "@/lib/skin-check";
import { PLAIN, SKINS } from "@/lib/skins";
import { capitalize, listOf } from "@/lib/text";

// The company file (`<product>.company/1`, documented in docs/specs/schemas/README.md): one org-wide,
// read-only JSON document holding the Company model, the Skins a company's Managers may use, the default
// Skin and, optionally, the company's own Skins (each checked by readSkin, as every built-in Skin is).
// Every file is read through readCompanyFile, which lists every problem in plain words,
// naming each part by its label (or its place when it has none), in the sentences the Skin check uses too
// (file-problems.ts). A file with any problem is never saved or kept; one with a problem outside its own Skins
// gives no model at all. All file text is untrusted data, rendered as text.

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

/**
 * A company Skin the app left out, as a Manager is told of it: its id (as the file allows it) and the name to
 * show. The app tells it in its own voice, so the name is only ever words: the Skin's own name when that passes a
 * Skin's name check and isn't a built-in Skin's, else its id when that is a plain id, else null (no name to show).
 */
export interface LeftOutSkin {
  id: string;
  name: string | null;
}

export type CompanyFileRead =
  | { ok: true; file: CompanyFile; model: CompanyModel }
  | {
      ok: false;
      problems: string[];
      /**
       * Only when every problem is in the file's own Skins: the file without the Skins that have one, and its
       * model. A Manager's app runs on it rather than lose the company's model to a Skin (an app update can
       * make a company Skin out of date); it is never saved, nor kept as the last good copy. `leftOut` is the
       * Skins the file allows by id that were left out, in the file's order: what a Manager is told.
       */
      withoutBrokenSkins?: { file: CompanyFile; model: CompanyModel; leftOut: LeftOutSkin[] };
    };

/**
 * What each part of the file may hold. Text fields are checked by Checker.shape; lists and parts are
 * walked by checkModel. A trailing "?" makes a field optional.
 */
type Field = "id" | "name" | "text" | "names" | "themes" | "list" | "part" | "other";
type Shape = Record<string, Field | `${Field}?`>;
const FOCUS: string[] = ["own", "others", "reuse"] satisfies CircleFocus[];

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
  add(...ps: string[]) {
    this.problems.push(...ps);
  }
  /** Checks a part's fields against its shape: unknown fields, and each text field. */
  shape(o: Obj, owner: string, shape: Shape) {
    for (const k of Object.keys(o)) if (!Object.hasOwn(shape, k)) this.add(problem.unknownField(owner, k));
    for (const [k, f] of Object.entries(shape)) {
      const required = !f.endsWith("?");
      const kind = f.replace("?", "") as Field;
      if (kind === "id" || kind === "name" || kind === "text") {
        this.text(o, k, owner, required, TEXT_LIMIT[kind]);
        const v = o[k];
        if (typeof v === "string" && kind === "id" && hasPlaceholder(v)) this.add(`"${k}" of ${owner} has a placeholder. Ids stay the same in every Skin, so they hold none.`);
        else if (typeof v === "string" && kind !== "id") this.add(...placeholderProblems(v, `"${k}" of ${owner}`));
      }
      else if (kind === "names")
        this.list(o, k, owner, required).forEach((v, i) => {
          const what = `item ${i + 1} of "${k}" of ${owner}`;
          if (typeof v !== "string" || !v.trim()) this.add(problem.notText(what));
          else this.add(...lengthProblems(v, what, TEXT_LIMIT.name), ...placeholderProblems(v, what));
        });
      else if (kind === "themes")
        for (const t of this.list(o, k, owner, required))
          if (typeof t !== "string" || !Object.hasOwn(THEME_DOMAIN, t)) this.add(`${JSON.stringify(t)} under ${owner} isn't one of the 34 CliftonStrengths Themes.`);
    }
  }
  text(o: Obj, key: string, owner: string, required: boolean, limit: number) {
    const v = o[key];
    if (v === undefined || (typeof v === "string" && !v.trim())) {
      if (required) this.add(problem.missing(owner, key));
    } else if (typeof v !== "string") this.add(problem.notText(`"${key}" of ${owner}`));
    else this.add(...lengthProblems(v, `"${key}" of ${owner}`, limit));
  }
  /** A list's items; none when it's left out (a problem when required) or isn't a list (always a problem). */
  list(o: Obj, key: string, owner: string, required: boolean): unknown[] {
    const v = o[key];
    if (v === undefined) {
      if (required) this.add(problem.missing(owner, key));
      return [];
    }
    if (Array.isArray(v)) return v;
    this.add(problem.notList(`"${key}" of ${owner}`));
    return [];
  }
  /** A list of parts, each checked against its shape: the ones that are objects, with their names. */
  parts(o: Obj, key: string, owner: string, required: boolean, shape: Shape, name: (x: Obj, i: number) => string): [Obj, string][] {
    return this.list(o, key, owner, required).flatMap((v, i): [Obj, string][] => {
      const n = name(isObj(v) ? v : {}, i);
      if (!isObj(v)) {
        this.add(problem.notObject(n));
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
      this.add(problem.notObject(owner));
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
      if (xs.length > 1) this.add(`The id "${id}" is used by more than one ${kind}: ${listOf(xs.map((x) => `"${String(x[key] ?? "")}"`))}. Give each its own id.`);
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
        c.add(`${capitalize(name)} has Proficiencies of its own. A company file has at most two levels: Principles, and the Proficiencies under them.`);
    const own = Array.isArray(pr.themes) ? pr.themes : [];
    if (profs.length && own.length) c.add(`${capitalize(owner)} has Proficiencies, so its Themes go on its Proficiencies, not on the Principle.`);
    else if (!own.length && !profs.some(([x]) => Array.isArray(x.themes) && x.themes.length))
      c.add(`${capitalize(owner)} has no Themes, either its own or through its Proficiencies. Name at least one Theme that carries it.`);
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

/** A Skin's name as the picker shows it to a Manager: two that differ only in case or spaces look the same. */
// name-ok: a Skin name as the picker shows it, not a person
const asShown = (name: string) => name.trim().toLowerCase();

/**
 * The company's own Skins, each through the check every built-in Skin goes through (readSkin), and each
 * with an id and a name no other Skin has, as the built-in Skins' are. Their problems go into `c`. Gives
 * the Skins with no problem (leaving out any two that would still share an id or a name), or undefined
 * when the file defines none, and the ones left out that have an id (in the file's order, one for each id,
 * named by shownName).
 */
/** What to call a left-out Skin in the app's own voice: words only (see LeftOutSkin), cut to the limit a name may have. */
function shownName(s: Obj, id: string): string | null {
  const name = typeof s.name === "string" ? [...s.name].slice(0, TEXT_LIMIT.name).join("") : "";
  if (name.trim() && isSkinName(name) && !SKINS.some((b) => asShown(b.name) === asShown(name))) return name;
  return /^[a-z][a-z0-9-]*$/.test(id) ? id : null;
}

function checkSkins(c: Checker, raw: Obj): { skins: Skin[] | undefined; leftOut: LeftOutSkin[] } {
  const listed = c.list(raw, "skins", "the company file", false);
  const skins: Skin[] = [];
  listed.forEach((v, i) => {
    const read = readSkin(v, `Skin ${i + 1} of "skins"`);
    if (!read.ok) return c.add(...read.problems);
    const { id, name } = read.skin;
    const clashes = [
      builtInSkin(id) && `The Skin "${name}" has the id "${id}", which a Skin built into the app already has. Give it its own id.`,
      SKINS.some((s) => asShown(s.name) === asShown(name)) &&
        `The Skin "${name}" has the name of a Skin built into the app, so Managers couldn't tell the two apart. Give it its own name.`,
    ].filter((p): p is string => !!p);
    if (clashes.length) return c.add(...clashes);
    skins.push(read.skin);
  });
  const own = listed.filter(isObj);
  c.uniqueIds("Skin", own, "name");
  const byName = new Map<string, Obj[]>();
  for (const s of own) if (typeof s.name === "string" && s.name.trim()) byName.set(asShown(s.name), [...(byName.get(asShown(s.name)) ?? []), s]);
  for (const same of byName.values())
    if (same.length > 1) c.add(`The name "${String(same[0]!.name)}" is used by more than one Skin: ${listOf(same.map((s) => `"${String(s.id ?? "")}"`))}. Give each its own name.`);
  const shared = (key: (s: Skin) => string) => new Set(skins.map(key).filter((k, i, all) => all.indexOf(k) !== i));
  const ids = shared((s) => s.id);
  const names = shared((s) => asShown(s.name));
  const kept = raw.skins === undefined ? undefined : skins.filter((s) => !ids.has(s.id) && !names.has(asShown(s.name)));
  const leftOut = new Map<string, LeftOutSkin>();
  for (const s of own) {
    const id = s.id;
    if (typeof id !== "string" || !id.trim() || kept?.some((k) => k.id === id) || leftOut.has(id)) continue;
    leftOut.set(id, { id, name: shownName(s, id) });
  }
  return { skins: kept, leftOut: [...leftOut.values()] };
}

/**
 * Reads a company file (its JSON text, or the parsed value) and lists every problem in plain words. When
 * every problem is in the file's own Skins, it also gives the file without them (`withoutBrokenSkins`).
 */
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
    else if (skins.indexOf(s) === i) c.add(...lengthProblems(s, `Skin ${i + 1} of "allowedSkins"`, TEXT_LIMIT.id));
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
  // The file's own Skins are checked apart, listed last: a problem in them alone still leaves the model.
  const inSkins = new Checker();
  const { skins: own, leftOut } = checkSkins(inSkins, raw);
  const problems = [...c.problems, ...inSkins.problems];
  if (c.problems.length) return { ok: false, problems };
  // The company's Skins as read: copies, all data, so nothing else in the file's object reaches the Skin in use.
  const file = (own ? { ...raw, skins: own } : raw) as unknown as CompanyFile;
  const read = { file, model: companyModel(file.model) };
  // Told to a Manager: only a Skin the file allows by id that no Skin built into the app has, so it was on offer.
  const told = leftOut.filter((s) => skins.includes(s.id) && !builtInSkin(s.id));
  return problems.length ? { ok: false, problems, withoutBrokenSkins: { ...read, leftOut: told } } : { ok: true, ...read };
}
