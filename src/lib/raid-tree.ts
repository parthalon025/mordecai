import { capitalize } from "./text";
import { DOMAINS, type Domain } from "@/lib/roster";
import { CATEGORY_IDS, CATEGORY_LABEL } from "@/lib/boss-content";
import { fromSkin, labelWord, midWord, productName } from "@/lib/skin";
import { APPROACH_IDS, type ApproachId, type Pressure, type RaidMove, type RaidPlan, type Reaction, type ReactionSet, type RoleId, type Room, type RoomCategory, type Session } from "@/lib/boss-types";

// The Raid tree: model, validator, tolerant import, export, v1.5.0 migration,
// versions and path walking. Pure: storage lives in raid-store.ts. The
// mordecai.raid/1 schema (x1.1) states the shape; tree meaning lives here.

export const RAID_FORMAT = "mordecai.raid/1";
export const ERRORS_FORMAT = "mordecai.importerrors/1";
export const MERGE = "MERGE";
export const SOURCES = ["Email", "Phone call", "Message", "Meeting", "Ticket", "Report", "In person", "News"] as const;
export type RaidSource = (typeof SOURCES)[number];
export const INJECT_PURPOSES = ["speed up", "slow down", "redirect"] as const;
export type InjectPurpose = (typeof INJECT_PURPOSES)[number];
const PRESSURES: Pressure[] = ["time", "ambiguity", "conflict", "resources", "failure", "opportunity", "ethics", "change"];
/** Category alias the owner's examples use (K1). */
const CATEGORY_ALIASES: Record<string, RoomCategory> = { "critical escalation": "customer-escalation" };
/** At most this many distinct reactions follow one move. */
export const MAX_REACTIONS_PER_MOVE = 3;
export const MAX_INJECTS = 3;
const MAX_ISSUES = 200;

export type RuleId =
  | "parse" | "schema-shape" | "unknown-field" | "too-long" | "duplicate-id" | "missing-ref" | "one-line-out"
  | "forward-only" | "max-3-reactions" | "approach-domains" | "counteraction-set" | "neglected-domain"
  | "shared-reaction-neglect" | "end-early-turn1" | "turn2-version" | "heroic-missing" | "unreachable-card"
  | "banned-word" | "real-name";

export interface Issue { path: string; rule: RuleId; severity: "error" | "warning"; message: string }
export interface ImportErrors { format: typeof ERRORS_FORMAT; ok: boolean; issues: Issue[] }

export interface TreeApproach { id: ApproachId; domain: Domain; text: string; goesTo: string }
export interface TreeReaction { id: string; turn: 1 | 2; presses: Domain; source: RaidSource; normal: string; heroic: string }
export interface TreeCounteraction { id: string; turn: 1 | 2; afterReaction: string; domain: Domain; text: string; goesTo: string }
export interface TreeInject { id: string; purpose: InjectPurpose; source: RaidSource; text: string }
export interface TreeRoom {
  title: string; category: RoomCategory; role: RoleId; pressures: Pressure[];
  /** The situation text (`scenario` in the file format). */
  happening: string; involved: string; stakes: string; success: string; constraints: string;
}

export interface RaidTree {
  version: number;
  locked: boolean;
  room: TreeRoom;
  approaches: TreeApproach[];
  reactions: TreeReaction[];
  counteractions: TreeCounteraction[];
  merge: { source: RaidSource; text: string };
  injects: TreeInject[];
}

export interface ValidateOptions {
  /** Names that must not appear in the text (the loaded Party, for example). */
  names?: string[];
}

/* ---------- Shape (mirrors the x1.1 schema) ---------- */

type Field =
  | { t: "str"; min: number; max: number; en?: readonly string[] }
  | { t: "int"; en: number[] }
  | { t: "obj"; f: Record<string, Field> }
  | { t: "arr"; min: number; max: number; item: Field; unique?: boolean };

const str = (min: number, max: number, en?: readonly string[]): Field => ({ t: "str", min, max, en });
const DOMAIN_F = str(0, 0, DOMAINS);
const SOURCE_F = str(0, 0, SOURCES);
const ID_F = str(1, 12);
const SHAPE: Field = {
  t: "obj",
  f: {
    format: str(0, 0, [RAID_FORMAT]),
    room: { t: "obj", f: {
      title: str(3, 80), category: str(0, 0, CATEGORY_IDS),
      pressures: { t: "arr", min: 1, max: 3, item: str(0, 0, PRESSURES), unique: true },
      scenario: str(200, 900), involved: str(3, 200), stakes: str(3, 200), success: str(3, 200), constraints: str(3, 200),
    } },
    approaches: { t: "arr", min: 4, max: 4, item: { t: "obj", f: { id: str(0, 0, APPROACH_IDS), domain: DOMAIN_F, text: str(40, 300), goesTo: ID_F } } },
    reactions: { t: "arr", min: 1, max: 12, item: { t: "obj", f: { id: ID_F, turn: { t: "int", en: [1, 2] }, presses: DOMAIN_F, source: SOURCE_F, normal: str(40, 500), heroic: str(0, 500) } } },
    counteractions: { t: "arr", min: 4, max: 48, item: { t: "obj", f: { id: ID_F, turn: { t: "int", en: [1, 2] }, afterReaction: ID_F, domain: DOMAIN_F, text: str(20, 300), goesTo: ID_F } } },
    merge: { t: "obj", f: { source: SOURCE_F, text: str(100, 900) } },
    contingencyInjects: { t: "arr", min: 0, max: MAX_INJECTS, item: { t: "obj", f: { id: ID_F, purpose: str(0, 0, INJECT_PURPOSES), source: SOURCE_F, text: str(20, 300) } } },
  },
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const issue = (path: string, rule: RuleId, message: string, severity: Issue["severity"] = "error"): Issue => ({ path: clip(path || "(root)", 120), rule, severity, message: clip(message, 300) });

const FIELD_NAME: Record<string, string> = fromSkin(() => ({ goesTo: "Goes to", normal: labelWord("normal"), heroic: labelWord("heroic"), scenario: "What's happening", afterReaction: "After", contingencyInjects: "Contingency injects", counteractions: "Counteraction options" }));
const CARD_NAME: Record<string, string> = { approaches: "Approach", reactions: "Reaction", counteractions: "Option", contingencyInjects: "Inject" };

/** A path as the manager reads it: "reactions[0].normal" → "Reaction R1: Normal". */
export function readablePath(root: unknown, path: string): string {
  const m = path.match(/^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?/);
  if (!m) return path || "The file";
  const [, key, idx, field] = m;
  const name = (k: string | undefined) => (k ? (FIELD_NAME[k] ?? capitalize(k)) : "");
  if (idx === undefined) return field ? `${name(key)}: ${name(field)}` : name(key);
  const list = (root as Record<string, unknown> | null)?.[key!];
  const id = Array.isArray(list) ? (list[Number(idx)] as { id?: unknown } | undefined)?.id : undefined;
  const card = `${CARD_NAME[key!] ?? name(key)} ${typeof id === "string" && id.length <= 12 ? id : Number(idx) + 1}`;
  return field ? `${card}: ${name(field)}` : card;
}

function checkShape(v: unknown, f: Field, path: string, out: Issue[], root: unknown = v) {
  const where = path ? readablePath(root, path) : "The file";
  if (f.t === "str") {
    if (typeof v !== "string") return out.push(issue(path, "schema-shape", `${where} must be text.`));
    if (f.en) {
      if (!f.en.includes(v)) out.push(issue(path, "schema-shape", `${where} must be one of: ${f.en.join(", ")}.`));
    } else if (v.length > f.max) out.push(issue(path, "too-long", `${where} is ${v.length} characters; the limit is ${f.max}. Shorten it.`));
    else if (f.min > 0 && !v.trim()) out.push(issue(path, "schema-shape", `${where} is empty. Fill it in.`));
    else if (v.length < f.min) out.push(issue(path, "schema-shape", `${where} needs at least ${f.min} characters.`));
    return;
  }
  if (f.t === "int") {
    if (typeof v !== "number" || !f.en.includes(v)) out.push(issue(path, "schema-shape", `${where} must be ${f.en.join(" or ")}.`));
    return;
  }
  if (f.t === "arr") {
    if (!Array.isArray(v)) return out.push(issue(path, "schema-shape", `${where} must be a list.`));
    if (v.length < f.min || v.length > f.max) out.push(issue(path, "schema-shape", `${where} needs ${f.min === f.max ? f.min : `${f.min} to ${f.max}`} items; it has ${v.length}.`));
    if (f.unique && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) out.push(issue(path, "schema-shape", `${where} repeats an item.`));
    v.slice(0, f.max).forEach((x, i) => checkShape(x, f.item, `${path}[${i}]`, out, root));
    return;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return out.push(issue(path, "schema-shape", `${where} must be an object.`));
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!(k in f.f)) out.push(issue(path ? `${path}.${k}` : k, "unknown-field", `"${clip(k, 40)}" is not part of the ${midWord("raid")} format. Remove it.`));
  for (const [k, sub] of Object.entries(f.f)) {
    const p = path ? `${path}.${k}` : k;
    if (!(k in o)) out.push(issue(p, "schema-shape", `${readablePath(root, p)} is missing.`));
    else checkShape(o[k], sub, p, out, root);
  }
}

/* ---------- Tolerant parser ---------- */

/** Strips a byte-order mark and code fences, turns smart quotes into plain ones and drops trailing commas, then parses. */
export function tolerantParse(text: string): { value?: unknown; error?: string } {
  let s = text.replace(/^\uFEFF/, "").trim();
  const fence = s.match(/^```[\w-]*\s*\n?([\s\S]*?)\n?```\s*$/);
  if (fence) s = fence[1]!.trim();
  let out = "";
  let close = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (close) {
      if (c === "\\") { out += c + (s[i + 1] ?? ""); i++; continue; }
      if (c === close || (close === "\u201D" && c === '"')) { out += '"'; close = ""; continue; }
      out += c === '"' ? '\\"' : c;
      continue;
    }
    if (c === '"') { close = '"'; out += c; continue; }
    if (c === "\u201C" || c === "\u201D") { close = "\u201D"; out += '"'; continue; }
    if (c === ",") {
      let j = i + 1;
      while (j < s.length && /\s/.test(s[j]!)) j++;
      if (s[j] === "}" || s[j] === "]") continue;
    }
    out += c;
  }
  try {
    return { value: JSON.parse(out) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/* ---------- Format <-> tree ---------- */

interface RaidFile {
  format: typeof RAID_FORMAT;
  room: { title: string; category: RoomCategory; pressures: Pressure[]; scenario: string; involved: string; stakes: string; success: string; constraints: string };
  approaches: TreeApproach[];
  reactions: TreeReaction[];
  counteractions: TreeCounteraction[];
  merge: { source: RaidSource; text: string };
  contingencyInjects: TreeInject[];
}

function toFile(t: RaidTree): RaidFile {
  const r = t.room;
  return {
    format: RAID_FORMAT,
    room: { title: r.title, category: r.category, pressures: [...r.pressures], scenario: r.happening, involved: r.involved, stakes: r.stakes, success: r.success, constraints: r.constraints },
    approaches: t.approaches.map(({ id, domain, text, goesTo }) => ({ id, domain, text, goesTo })),
    reactions: t.reactions.map(({ id, turn, presses, source, normal, heroic }) => ({ id, turn, presses, source, normal, heroic })),
    counteractions: t.counteractions.map(({ id, turn, afterReaction, domain, text, goesTo }) => ({ id, turn, afterReaction, domain, text, goesTo })),
    merge: { source: t.merge.source, text: t.merge.text },
    contingencyInjects: t.injects.map(({ id, purpose, source, text }) => ({ id, purpose, source, text })),
  };
}

function fromFile(f: RaidFile, version: number): RaidTree {
  const r = f.room;
  return {
    version,
    locked: false,
    room: { title: r.title, category: r.category, role: "general", pressures: [...r.pressures], happening: r.scenario, involved: r.involved, stakes: r.stakes, success: r.success, constraints: r.constraints },
    approaches: f.approaches.map(({ id, domain, text, goesTo }) => ({ id, domain, text, goesTo })),
    reactions: f.reactions.map(({ id, turn, presses, source, normal, heroic }) => ({ id, turn, presses, source, normal, heroic })),
    counteractions: f.counteractions.map(({ id, turn, afterReaction, domain, text, goesTo }) => ({ id, turn, afterReaction, domain, text, goesTo })),
    merge: { source: f.merge.source, text: f.merge.text },
    injects: f.contingencyInjects.map(({ id, purpose, source, text }) => ({ id, purpose, source, text })),
  };
}

/** The tree as `mordecai.raid/1` text. No Party data, version or lock state travels. */
export function exportRaid(tree: RaidTree): string {
  return JSON.stringify(toFile(tree), null, 2);
}

/* ---------- Tree rules ---------- */

/** Words generated or imported Raid text never uses (app wording, section 8.2). */
// wording-ok: the banned list itself, never shown
export const RAID_BANNED = ["team", "teams", "teammate", "teammates", "called it", "most likely", "most dangerous", "deadly", "wrong", "gap covered", "sure and wrong", "optimal"];
const wordRe = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "iu");
const BANNED_RE = RAID_BANNED.map((w) => [w, wordRe(w)] as const);

function textFields(f: RaidFile): [string, string][] {
  const out: [string, string][] = [];
  for (const k of ["title", "scenario", "involved", "stakes", "success", "constraints"] as const) out.push([`room.${k}`, f.room[k]]);
  f.approaches.forEach((a, i) => out.push([`approaches[${i}].text`, a.text]));
  f.reactions.forEach((r, i) => { out.push([`reactions[${i}].normal`, r.normal]); out.push([`reactions[${i}].heroic`, r.heroic]); });
  f.counteractions.forEach((c, i) => out.push([`counteractions[${i}].text`, c.text]));
  out.push(["merge.text", f.merge.text]);
  f.contingencyInjects.forEach((x, i) => out.push([`contingencyInjects[${i}].text`, x.text]));
  return out;
}

const MULTI = /[,;\s]+/;

function treeRules(f: RaidFile, opts: ValidateOptions): Issue[] {
  const out: Issue[] = [];
  const reactions = new Map(f.reactions.map((r) => [r.id, r]));
  const rIdx = new Map(f.reactions.map((r, i) => [r.id, i]));

  const seen = new Set<string>();
  const ids: [string, string][] = [
    ...f.reactions.map((r, i) => [`reactions[${i}].id`, r.id] as [string, string]),
    ...f.counteractions.map((c, i) => [`counteractions[${i}].id`, c.id] as [string, string]),
    ...f.contingencyInjects.map((x, i) => [`contingencyInjects[${i}].id`, x.id] as [string, string]),
  ];
  for (const [p, id] of ids) {
    if (seen.has(id) || id === MERGE) out.push(issue(p, "duplicate-id", `The ID "${id}" is used more than once (or is reserved). Give this card its own ID.`));
    seen.add(id);
  }

  const approachIds = new Set(f.approaches.map((a) => a.id));
  const approachDomains = new Set(f.approaches.map((a) => a.domain));
  if (approachIds.size !== 4 || approachDomains.size !== 4) out.push(issue("approaches", "approach-domains", "Write exactly four approaches, A to D, one for each domain."));

  // Each line goes to exactly one card that exists, and only forward.
  const line = (p: string, goesTo: string, allowMerge: boolean, wantTurn: 1 | 2 | null, fromApproach: boolean) => {
    if (MULTI.test(goesTo.trim())) { out.push(issue(p, "one-line-out", "Each card has one line out. Choose a single target.")); return; }
    if (goesTo === MERGE) {
      if (fromApproach) out.push(issue(p, "end-early-turn1", `An approach cannot go straight to the ${midWord("merge")}. Send it to a Turn 1 reaction.`));
      else if (!allowMerge) out.push(issue(p, "forward-only", `This line must go to the ${midWord("merge")}.`));
      return;
    }
    const target = reactions.get(goesTo);
    if (!target) { out.push(issue(p, "missing-ref", `No reaction has the ID "${goesTo}". Pick an existing card.`)); return; }
    if (wantTurn === null || target.turn !== wantTurn) out.push(issue(p, "forward-only", wantTurn === null ? `Turn 2 counteractions go to the ${midWord("merge")} only.` : `This line must go forward to a Turn ${wantTurn} reaction.`));
  };
  f.approaches.forEach((a, i) => line(`approaches[${i}].goesTo`, a.goesTo, false, 1, true));
  f.counteractions.forEach((c, i) => {
    const after = reactions.get(c.afterReaction);
    if (!after) out.push(issue(`counteractions[${i}].afterReaction`, "missing-ref", `No reaction has the ID "${c.afterReaction}". Pick an existing card.`));
    else if (after.turn !== c.turn) out.push(issue(`counteractions[${i}].turn`, "forward-only", `This option follows a Turn ${after.turn} reaction, so its turn is ${after.turn}.`));
    line(`counteractions[${i}].goesTo`, c.goesTo, true, c.turn === 1 ? 2 : null, false);
  });

  // At most three distinct reactions per move.
  const distinct = (targets: string[]) => new Set(targets.filter((t) => t !== MERGE && !MULTI.test(t.trim()))).size;
  if (distinct(f.approaches.map((a) => a.goesTo)) > MAX_REACTIONS_PER_MOVE) out.push(issue("approaches", "max-3-reactions", `The approaches lead to more than ${MAX_REACTIONS_PER_MOVE} reactions. Share a reaction between two approaches.`));
  for (const r of f.reactions) {
    const group = f.counteractions.filter((c) => c.afterReaction === r.id);
    if (distinct(group.map((c) => c.goesTo)) > MAX_REACTIONS_PER_MOVE) out.push(issue(`reactions[${rIdx.get(r.id)}]`, "max-3-reactions", `The options after ${r.id} lead to more than ${MAX_REACTIONS_PER_MOVE} reactions. Share one.`));
    if (group.length !== 4 || new Set(group.map((c) => c.domain)).size !== 4) out.push(issue(`reactions[${rIdx.get(r.id)}]`, "counteraction-set", `After ${r.id}, write four counteraction options, one for each domain.`));
  }

  // Versions.
  f.reactions.forEach((r, i) => {
    if (r.turn === 1 && r.heroic.trim().length < 40) out.push(issue(`reactions[${i}].heroic`, "heroic-missing", `Turn 1 reactions need a ${midWord("heroic")} version (at least 40 characters) for reruns.`));
    if (r.turn === 2 && r.heroic !== "") out.push(issue(`reactions[${i}].heroic`, "turn2-version", `Turn 2 reactions have one version. Leave ${midWord("heroic")} empty.`));
  });

  // Reachable cards.
  // A line listing several targets is reported once (one-line-out), not again here.
  const targets = (goesTo: string) => goesTo.split(MULTI).filter(Boolean);
  const reached = new Set(f.approaches.flatMap((a) => targets(a.goesTo)));
  for (const c of f.counteractions) if (c.turn === 1 && reached.has(c.afterReaction)) targets(c.goesTo).forEach((t) => reached.add(t));
  f.reactions.forEach((r, i) => {
    if (!reached.has(r.id)) out.push(issue(`reactions[${i}]`, "unreachable-card", `No line leads to ${r.id}. Point a card at it or remove it.`));
  });

  // A reaction should press a domain the option behind it does not use.
  const neglect = (sources: { path: string; domain: Domain; goesTo: string }[]) => {
    for (const s of sources) {
      const target = reactions.get(s.goesTo);
      if (!target || target.presses !== s.domain) continue;
      const shared = sources.filter((o) => o.goesTo === s.goesTo).length > 1;
      out.push(shared
        ? issue(s.path, "shared-reaction-neglect", `${target.id} presses ${target.presses}, which this option uses. Split this reaction so every option meets a real gap.`, "warning")
        : issue(s.path, "neglected-domain", `${target.id} presses ${target.presses}, which this option uses. Press a domain it does not use, or keep it knowingly.`, "warning"));
    }
  };
  neglect(f.approaches.map((a, i) => ({ path: `approaches[${i}].goesTo`, domain: a.domain, goesTo: a.goesTo })));
  for (const r of f.reactions) {
    neglect(f.counteractions.flatMap((c, i) => (c.afterReaction === r.id ? [{ path: `counteractions[${i}].goesTo`, domain: c.domain, goesTo: c.goesTo }] : [])));
  }

  // Wording.
  const names = (opts.names ?? []).flatMap((n) => [n.trim(), n.trim().split(/\s+/)[0] ?? ""]).filter((n) => n.length >= 2);
  const nameRe = [...new Set(names)].map((n) => wordRe(n));
  for (const [p, text] of textFields(f)) {
    const hit = BANNED_RE.find(([, re]) => re.test(text));
    if (hit) out.push(issue(p, "banned-word", `"${hit[0]}" is not used in ${productName()}. Reword it.`));
    if (nameRe.some((re) => re.test(text))) out.push(issue(p, "real-name", "This text names a person. Use a role instead."));
  }
  return out;
}

function report(issues: Issue[]): ImportErrors {
  return { format: ERRORS_FORMAT, ok: !issues.some((i) => i.severity === "error"), issues: issues.slice(0, MAX_ISSUES) };
}

function validateFile(raw: unknown, opts: ValidateOptions): Issue[] {
  const shape: Issue[] = [];
  checkShape(raw, SHAPE, "", shape);
  return shape.length ? shape : treeRules(raw as RaidFile, opts);
}

/** Every issue in a tree, in `mordecai.importerrors/1`. The canvas and imports share it. */
export function validate(tree: RaidTree, opts: ValidateOptions = {}): ImportErrors {
  const extra: Issue[] = [];
  if (tree.injects.length > MAX_INJECTS) extra.push(issue("contingencyInjects", "schema-shape", `Use at most ${MAX_INJECTS} contingency injects.`));
  return report([...extra, ...validateFile(toFile(tree), opts)]);
}

export interface ImportResult {
  /** An unlocked draft, or null when the text isn't a Raid in the right shape. */
  tree: RaidTree | null;
  errors: ImportErrors;
  /** Mappings applied before checking, like a category label to its ID. */
  notes: string[];
}

/** Reads pasted or file text as a Raid. All text is data; nothing runs. */
export function importRaid(text: string, opts: ValidateOptions = {}): ImportResult {
  const parsed = tolerantParse(text);
  if (parsed.error !== undefined) return { tree: null, notes: [], errors: report([issue("(root)", "parse", `This is not readable JSON. Paste only the ${midWord("raid")}, from { to }.`)]) };
  const notes: string[] = [];
  const raw = parsed.value;
  const room = raw && typeof raw === "object" ? (raw as { room?: unknown }).room : undefined;
  if (room && typeof room === "object" && typeof (room as { category?: unknown }).category === "string") {
    const r = room as { category: string };
    const label = r.category.trim().toLowerCase();
    const id = CATEGORY_ALIASES[label] ?? CATEGORY_IDS.find((c) => CATEGORY_LABEL[c].toLowerCase() === label);
    if (id && id !== r.category) {
      notes.push(`Category "${clip(r.category, 40)}" read as ${CATEGORY_LABEL[id]}.`);
      r.category = id;
    }
  }
  const issues = validateFile(raw, opts);
  const shapeOk = !issues.some((i) => i.rule === "schema-shape" || i.rule === "unknown-field" || i.rule === "too-long");
  return { tree: shapeOk ? fromFile(raw as RaidFile, 1) : null, errors: report(issues), notes };
}

/* ---------- Versions and lock ---------- */

const clone = (t: RaidTree): RaidTree => JSON.parse(JSON.stringify(t)) as RaidTree;

/** The next version of a tree: an unlocked copy. The old version is untouched. */
export function newVersion(tree: RaidTree, after: number = tree.version): RaidTree {
  return { ...clone(tree), version: after + 1, locked: false };
}

/** Saves an edit into a tree's history. Locked versions are never overwritten: an edit to one becomes a new version. */
export function commitEdit(history: RaidTree[], tree: RaidTree): RaidTree[] {
  const latest = history.at(-1);
  if (!latest) return [{ ...clone(tree), version: 1, locked: false }];
  const same = history.findIndex((h) => h.version === tree.version);
  if (same >= 0 && !history[same]!.locked && !tree.locked) return history.map((h, i) => (i === same ? clone(tree) : h));
  return [...history, newVersion(tree, latest.version)];
}

/** An import always arrives as a new, unlocked version. */
export function commitImport(history: RaidTree[], tree: RaidTree): RaidTree[] {
  return [...history, newVersion(tree, history.at(-1)?.version ?? 0)];
}

/** Locks a version when it has no errors and each warning path is acknowledged. */
export function lockTree(tree: RaidTree, acknowledged: string[], opts: ValidateOptions = {}): { tree: RaidTree | null; errors: ImportErrors; unacknowledged: Issue[] } {
  const errors = validate(tree, opts);
  const unacknowledged = errors.issues.filter((i) => i.severity === "warning" && !acknowledged.includes(i.path));
  if (!errors.ok || unacknowledged.length) return { tree: null, errors, unacknowledged };
  return { tree: { ...clone(tree), locked: true }, errors, unacknowledged };
}

/** Saves the lock in a history (the version itself, not a new one). */
export function commitLock(history: RaidTree[], locked: RaidTree): RaidTree[] {
  return history.map((h) => (h.version === locked.version ? clone(locked) : h));
}

/* ---------- Walking a path ---------- */

export type WalkStep =
  | { kind: "approach"; id: ApproachId; text: string }
  | { kind: "reaction"; id: string; turn: 1 | 2; version: "normal" | "heroic"; source: RaidSource; text: string }
  | { kind: "counteraction"; id: string; turn: 1 | 2; text: string }
  | { kind: "merge"; source: RaidSource; text: string };

/** The steps a set of choices plays through. Turn 1 uses Heroic on a rerun; Turn 2 has one version. Stops where a choice is missing or a line breaks. */
export function walk(tree: RaidTree, choices: { approach: ApproachId; counter1?: string; counter2?: string }, rerun = false): WalkStep[] {
  const steps: WalkStep[] = [];
  const a = tree.approaches.find((x) => x.id === choices.approach);
  if (!a) return steps;
  steps.push({ kind: "approach", id: a.id, text: a.text });
  let reaction = tree.reactions.find((r) => r.id === a.goesTo);
  for (const pick of [choices.counter1, choices.counter2]) {
    if (!reaction) return steps;
    const heroic = reaction.turn === 1 && rerun;
    steps.push({ kind: "reaction", id: reaction.id, turn: reaction.turn, version: heroic ? "heroic" : "normal", source: reaction.source, text: heroic ? reaction.heroic : reaction.normal });
    const c = tree.counteractions.find((x) => x.id === pick && x.afterReaction === reaction!.id);
    if (!c) return steps;
    steps.push({ kind: "counteraction", id: c.id, turn: c.turn, text: c.text });
    if (c.goesTo === MERGE) break;
    reaction = tree.reactions.find((r) => r.id === c.goesTo);
  }
  const last = steps.at(-1);
  if (last?.kind === "counteraction" && tree.counteractions.find((c) => c.id === last.id)?.goesTo === MERGE) steps.push({ kind: "merge", source: tree.merge.source, text: tree.merge.text });
  return steps;
}

/* ---------- v1.5.0 migration ---------- */

const SOURCE_KEYWORDS: [RegExp, RaidSource][] = [
  [/\be-?mail/i, "Email"],
  [/\b(phone|call|rings?|voicemail)\b/i, "Phone call"],
  [/\b(meeting|stand-?up|review|workshop)\b/i, "Meeting"],
  [/\b(ticket|case|incident)\b/i, "Ticket"],
  [/\b(report|dashboard|survey|metrics?)\b/i, "Report"],
  [/\b(in person|walks?|desk|visit|corridor|hallway)\b/i, "In person"],
  [/\b(news|press|article|headline)\b/i, "News"],
  [/\b(message|chat|text|dm|slack)\b/i, "Message"],
];

function mapSource(free: string, where: string, notes: string[]): RaidSource {
  const hit = SOURCE_KEYWORDS.find(([re]) => re.test(free));
  if (hit) return hit[1];
  notes.push(`${where}: source "${clip(free, 40)}" read as Message. Check it.`);
  return "Message";
}

type RoomFields = Pick<Room, "title" | "category" | "role" | "pressures" | "happening" | "involved" | "stakes" | "success" | "constraints">;

const treeRoom = (room: RoomFields): TreeRoom => ({ title: room.title, category: room.category, role: room.role, pressures: [...room.pressures], happening: room.happening, involved: room.involved, stakes: room.stakes, success: room.success, constraints: room.constraints });

/** A v1.5.0 Raid as tree version 1: the approach map becomes lines, likely/dangerous become Normal/Heroic, the shared options are copied after each reaction, and Turn 2 reactions are copied from the Turn 1 targets. */
export function migrate(room: Room, plan: RaidPlan): { tree: RaidTree; notes: string[] } {
  const notes: string[] = [];
  const t2 = (id: string) => `${id}-2`;
  const reactions: TreeReaction[] = plan.reactions.map((r, i) => ({
    id: r.id, turn: 1, presses: r.likely.presses, source: mapSource(r.likely.source, `Reaction ${i + 1}`, notes), normal: r.likely.inject, heroic: r.dangerous.inject,
  }));
  const turn2Targets = [...new Set(plan.counterOptions.map((o) => plan.map[o.id]).filter((id) => plan.reactions.some((r) => r.id === id)))];
  for (const id of turn2Targets) {
    const base = reactions.find((r) => r.id === id)!;
    reactions.push({ ...base, id: t2(id), turn: 2, heroic: "" });
  }
  const counteractions: TreeCounteraction[] = [];
  for (const r of reactions) {
    for (const o of plan.counterOptions) {
      const next = plan.map[o.id];
      const goesTo = r.turn === 1 && next && turn2Targets.includes(next) ? t2(next) : MERGE;
      counteractions.push({ id: `${r.id}${o.id}`, turn: r.turn, afterReaction: r.id, domain: o.domain, text: o.text, goesTo });
    }
  }
  const tree: RaidTree = {
    version: 1,
    locked: false,
    room: treeRoom(room),
    approaches: room.approaches.map((a) => ({ id: a.id, domain: a.domain, text: a.text, goesTo: plan.map[a.id] ?? "" })),
    reactions,
    counteractions,
    merge: { source: "Meeting", text: plan.merge },
    injects: plan.contingency.slice(0, MAX_INJECTS).map((c, i) => ({ id: c.id || `X${i + 1}`, purpose: c.kind.replace("-", " ") as InjectPurpose, source: "Message", text: c.text })),
  };
  if (plan.merge.trim()) notes.push(`${labelWord("merge")}: source read as Meeting. Check it.`);
  if (tree.injects.length) notes.push("Contingency injects: source read as Message. Check them.");
  if (plan.contingency.length > MAX_INJECTS) notes.push(`Only the first ${MAX_INJECTS} contingency injects were kept.`);
  tree.locked = plan.locked && validate(tree).ok;
  return { tree, notes };
}

/** An empty tree to start guided mode from. */
export function blankTree(room: RoomFields): RaidTree {
  return {
    version: 1,
    locked: false,
    room: treeRoom(room),
    approaches: APPROACH_IDS.map((id, i) => ({ id, domain: DOMAINS[i]!, text: "", goesTo: "" })),
    reactions: [],
    counteractions: [],
    merge: { source: "Meeting", text: "" },
    injects: [],
  };
}

/* ---------- Storage: rooms store only trees ---------- */

/** A v1.5.0 room or starter overlay as it may still sit in a file: with its plan. Nothing writes this shape. */
type WithPlan = { raid?: RaidPlan };

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const domainOr = (v: unknown, fallback: Domain): Domain => (DOMAINS.includes(v as Domain) ? (v as Domain) : fallback);
const CONTINGENCY_KINDS = ["speed-up", "slow-down", "redirect"] as const;

/** The v1.5.0 plan a stored room still carries: old rooms before their first write, and the room copy in a Session started before Raid trees. Read only; missing or malformed parts read as blank. */
export function legacyPlan(room: object): RaidPlan | undefined {
  const p = rec((room as { raid?: unknown }).raid);
  if (!Array.isArray(p.reactions)) return undefined;
  const set = (v: unknown, fallback: Domain): ReactionSet => ({ inject: text(rec(v).inject), source: text(rec(v).source), presses: domainOr(rec(v).presses, fallback) });
  const reactions = p.reactions.map(rec).filter((r) => typeof r.id === "string").map((r, i): Reaction => {
    const likely = set(r.likely, DOMAINS[i % 4]!);
    return { id: r.id as string, likely, dangerous: set(r.dangerous, likely.presses) };
  });
  const map = rec(p.map);
  return {
    map: Object.fromEntries(APPROACH_IDS.map((id) => [id, text(map[id])])) as Record<ApproachId, string>,
    reactions,
    counterOptions: (Array.isArray(p.counterOptions) ? p.counterOptions : []).map(rec).filter((o) => APPROACH_IDS.includes(o.id as ApproachId)).map((o, i) => ({ id: o.id as ApproachId, text: text(o.text), domain: domainOr(o.domain, DOMAINS[i % 4]!) })),
    contingency: (Array.isArray(p.contingency) ? p.contingency : []).map(rec).map((c) => ({ id: text(c.id), kind: CONTINGENCY_KINDS.find((k) => k === c.kind) ?? "redirect", text: text(c.text) })),
    merge: text(p.merge),
    locked: p.locked === true,
    ...(typeof p.treeVersion === "number" ? { treeVersion: p.treeVersion } : {}),
  };
}

/** The domain the Reaction before a move pressed, from the Session's frozen tree or, in a Session started before trees, its plan. */
export function pressedBy(s: Pick<Session, "tree" | "room">, m: Pick<RaidMove, "reaction" | "version" | "set"> | undefined): Domain | null {
  if (!m?.reaction) return null;
  if (s.tree) return s.tree.reactions.find((r) => r.id === m.reaction)?.presses ?? null;
  const r = legacyPlan(s.room)?.reactions.find((x) => x.id === m.reaction);
  return r ? (m.version === "heroic" || m.set === "dangerous" ? r.dangerous : r.likely).presses : null;
}

/** The domains a room's latest tree presses, in tree order. */
export function treePresses(history: RaidTree[] | undefined): Domain[] {
  return [...new Set((history?.at(-1)?.reactions ?? []).map((r) => r.presses))];
}

/** A Gestalt loot-box Raid (a partial v1.5.0 plan) as an unlocked tree; anything it leaves out starts blank. */
export function treeFromLoot(room: Room, plan: Partial<RaidPlan>): RaidTree {
  const r = (n: number): Reaction => ({
    id: `r${n}`,
    likely: { inject: "", source: "An email", presses: DOMAINS[n % 4]! },
    dangerous: { inject: "", source: "A call", presses: DOMAINS[n % 4]! },
  });
  const blank: RaidPlan = {
    map: { A: "r1", B: "r2", C: "r3", D: "r3" },
    reactions: [r(1), r(2), r(3)],
    counterOptions: APPROACH_IDS.map((id, i) => ({ id, text: "", domain: DOMAINS[(i + 1) % 4]! })),
    contingency: [],
    merge: "",
    locked: false,
  };
  return migrate(room, { ...blank, ...plan, locked: false }).tree;
}

function hasPlanText(plan: RaidPlan): boolean {
  return plan.reactions.some((r) => r.likely.inject.trim() || r.dangerous.inject.trim()) || !!plan.merge.trim();
}

function withoutPlan<T extends object>(x: T): T {
  if (!("raid" in x)) return x;
  const out = { ...x } as T & WithPlan;
  delete out.raid;
  return out;
}

/** The parts of the Boss Room library file that hold Raids. */
export interface StoredRaids<O extends object = object> {
  rooms: Room[];
  /** Starter room overlays by room key: only what the manager changed. */
  starter: Record<string, O>;
  /** Every version of each room's tree, oldest first, by room key. */
  raidTrees: Record<string, RaidTree[]>;
}

/**
 * Load-time migration: a room or starter overlay that still carries a v1.5.0
 * plan, and has no tree yet, gets the plan as tree version 1 (`migrate`); when
 * both are there the tree wins. The plan is dropped either way, so whatever is
 * written next stores only trees. `starterRoom` gives the full room behind an
 * overlay. Pure and idempotent.
 */
export function treesOnLoad<F extends StoredRaids<O>, O extends object>(file: F, starterRoom: (key: string) => Room | undefined): F {
  const raidTrees = { ...file.raidTrees };
  const convert = (key: string, room: Room | undefined, holder: object) => {
    const plan = legacyPlan(holder);
    if (room && plan && !raidTrees[key]?.length && hasPlanText(plan)) raidTrees[key] = [migrate(room, plan).tree];
  };
  const rooms = file.rooms.map((r) => {
    convert(r.key, r, r);
    return withoutPlan(r);
  });
  const starter = Object.fromEntries(
    Object.entries(file.starter).map(([key, o]) => {
      const base = starterRoom(key);
      convert(key, base && { ...base, ...o }, o);
      return [key, withoutPlan(o)];
    }),
  );
  return { ...file, rooms, starter, raidTrees };
}

/** Builder stages in guided order (A1, K4). */
export const STAGES = fromSkin(() => [
  { id: "approaches", label: "Approach lines" },
  { id: "turn1", label: "Turn 1 reactions" },
  { id: "counter1", label: "Turn 1 counteraction options" },
  { id: "turn2", label: "Turn 2 reactions or end early" },
  { id: "counter2", label: "Turn 2 counteraction options" },
  { id: "merge", label: labelWord("merge") },
  { id: "injects", label: "Contingency injects" },
  { id: "lock", label: "Preview and lock" },
] as const);
export type StageId = (typeof STAGES)[number]["id"];

/** Where an issue lives: the builder stage and the card's element ID. */
export function issueTarget(tree: RaidTree, path: string): { stage: StageId | "room"; card: string } {
  const m = path.match(/^(\w+)(?:\[(\d+)\])?/);
  const key = m?.[1] ?? "";
  const i = Number(m?.[2] ?? -1);
  if (key === "room") {
    const field = path.split(".")[1] ?? "title";
    return { stage: "room", card: `room-${field === "scenario" ? "happening" : field === "category" ? "cat" : field}` };
  }
  if (key === "approaches") return { stage: "approaches", card: i >= 0 ? `raid-card-approach-${tree.approaches[i]?.id ?? i}` : "raid-stage-approaches" };
  if (key === "reactions") {
    const r = tree.reactions[i];
    return { stage: r?.turn === 2 ? "turn2" : "turn1", card: r ? `raid-card-reaction-${r.id}` : "raid-stage-turn1" };
  }
  if (key === "counteractions") {
    const c = tree.counteractions[i];
    return { stage: c?.turn === 2 ? "counter2" : "counter1", card: c ? `raid-card-counter-${c.id}` : "raid-stage-counter1" };
  }
  if (key === "merge") return { stage: "merge", card: "raid-card-merge" };
  if (key === "contingencyInjects") return { stage: "injects", card: i >= 0 ? `raid-card-inject-${i}` : "raid-stage-injects" };
  return { stage: "lock", card: "raid-stage-lock" };
}

/** The room fields and approach texts an imported tree carries, for the room editor. Role stays the room's. */
/** The tree as the room editor holds it: the room's own fields and approach texts, with the tree's lines kept. The inverse of `roomFromTree`. */
export function treeWithRoom(tree: RaidTree, room: RoomFields & Pick<Room, "approaches">): RaidTree {
  return { ...tree, room: treeRoom(room), approaches: room.approaches.map((a) => ({ id: a.id, domain: a.domain, text: a.text, goesTo: tree.approaches.find((x) => x.id === a.id)?.goesTo ?? "" })) };
}

export function roomFromTree(tree: RaidTree): Pick<Room, "title" | "category" | "pressures" | "happening" | "involved" | "stakes" | "success" | "constraints" | "approaches"> {
  const { title, category, pressures, happening, involved, stakes, success, constraints } = tree.room;
  return { title, category, pressures: [...pressures], happening, involved, stakes, success, constraints, approaches: tree.approaches.map(({ id, domain, text }) => ({ id, domain, text })) };
}
