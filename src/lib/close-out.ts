import { nameKey, namesMatch } from "@/lib/names";
import { entraOf, rosterNames, rosterNaming, type Identity } from "@/lib/roster";
import type { Resolution } from "@/lib/directory";
import { removeFromRoster } from "@/lib/roster-write";
import { notesNaming, removePersonNotes } from "@/lib/manager-notes";
import { insightsNaming, removeInsights } from "@/lib/insights-store";
import { guildsNaming, removeFromAllGuilds } from "@/lib/guilds";
import { questNames, questsNaming, removeQuestsOf } from "@/lib/development";
import { fetchSessions, matchupNames, matchupsNaming, removeMatchupsOf, rewriteSessions } from "@/lib/boss-store";
import { forgetPeople, sessionFootprint, type Leavers } from "@/lib/boss-session";
import { fetchLootRaw, lootNamesIn, lootNaming, removeLootNaming } from "@/lib/loot";
import { fill, midWord, termCount } from "@/lib/skin";
import { capitalize, listOf, plural } from "@/lib/text";

// Remove (ADR 0013): when a Crawler leaves the Party, everything that names them is deleted, after the Manager has seen what will go,
// counted from the files. Nothing is archived. This module owns what "everything that names them" means across the Party files: one
// remover per file counts the records that name the leaver and takes them out, and each file's own module owns how its records are read
// and written. The roster, which holds the Profile, goes last and only once every other file went, so running Remove again finishes it.

/** The people a removal takes out: the names the files hold them under, and the sign-in addresses their Boss Room votes carry. */
export type { Leavers };

/** One count per kind of record that names a leaver. */
export interface Counts {
  profiles: number;
  /** Their report text. */
  reports: number;
  /** Duel notes, recognitions, and a set Readiness and Path. */
  notes: number;
  /** Guilds they have a place in. */
  guilds: number;
  /** Their own Quests. */
  quests: number;
  /** Other Crawlers' Quests that name them as partner (those Quests stay). */
  partnerLinks: number;
  /** Every Alliance that names them, active or ended. */
  alliances: number;
  lootBoxes: number;
  matchups: number;
  /** Outcome log results. */
  results: number;
  /** Boss Room votes: counted, held, and debrief answers. Their counted votes stay as anonymous totals. */
  votes: number;
  /** Boss Room sessions whose group lists them. */
  groupPlaces: number;
  /** Boss Room sessions whose own text (a Raid title, injects, the review) or a why line another Crawler wrote names them (ADR 0018): their name becomes "[person]", the Session stays. */
  texts: number;
}

const ZERO: Counts = { profiles: 0, reports: 0, notes: 0, guilds: 0, quests: 0, partnerLinks: 0, alliances: 0, lootBoxes: 0, matchups: 0, results: 0, votes: 0, groupPlaces: 0, texts: 0 };

/** A file a removal may change. */
export type FileId = "notes" | "insights" | "guilds" | "quests" | "sessions" | "loot" | "roster";

/** One file's remover: counts what in its file names the leavers, from a fresh read, and takes it out. */
interface Remover {
  file: FileId;
  /** Clear leftovers sweeps this file too: it can still name people after the roster lost them (ADR 0013). */
  leftover: boolean;
  /** Reads only. Throws when the file can't be read. */
  count(who: Leavers): Promise<Partial<Counts>>;
  /** Deletes what `count` found; called only when it found something. Throws when the file can't be written. */
  remove(who: Leavers): Promise<void>;
}

const eachName = (who: Leavers, fn: (name: string) => Promise<void>) => who.names.reduce((p, n) => p.then(() => fn(n)), Promise.resolve());

/** Everyone on the roster file who stays, every entry read (themes or not): Session text never loses a name of theirs, and a Loot box that names only them stays. */
const staying = async (who: Leavers) => (await rosterNames()).people.filter((p) => !who.names.some((n) => namesMatch(n, p)));

/** In the order they run: the roster last, so the Profile stays while anything else is still to go. Each file's module counts and removes its own records. */
const REMOVERS: Remover[] = [
  {
    file: "notes",
    leftover: false,
    count: async (who) => ({ notes: await notesNaming(who.names) }),
    remove: (who) => eachName(who, removePersonNotes),
  },
  {
    file: "insights",
    leftover: false,
    count: async (who) => ({ reports: await insightsNaming(who.names) }),
    remove: (who) => eachName(who, removeInsights),
  },
  {
    file: "guilds",
    leftover: false,
    count: async (who) => ({ guilds: await guildsNaming(who.names) }),
    remove: (who) => eachName(who, removeFromAllGuilds),
  },
  {
    file: "quests",
    leftover: true,
    count: (who) => questsNaming(who.names),
    remove: (who) => removeQuestsOf(who.names),
  },
  {
    file: "sessions",
    leftover: true,
    async count(who) {
      const [sessions, stay] = await Promise.all([fetchSessions(), staying(who)]);
      const footprints = sessions.map((s) => sessionFootprint(s, who, stay));
      const sum = (kind: "votes" | "listed" | "text") => footprints.reduce((n, f) => n + f[kind], 0);
      return { ...matchupsNaming(sessions, who.names), votes: sum("votes"), groupPlaces: sum("listed"), texts: sum("text") };
    },
    remove: async (who) => {
      const stay = await staying(who);
      await removeMatchupsOf(who.names);
      await rewriteSessions((s) => forgetPeople(s, who, stay));
    },
  },
  {
    file: "loot",
    leftover: true,
    count: async (who) => {
      const [raw, stay] = await Promise.all([fetchLootRaw(), staying(who)]);
      return { lootBoxes: lootNaming(raw, who.names, stay) };
    },
    remove: async (who) => removeLootNaming(who.names, await staying(who)),
  },
  {
    file: "roster",
    leftover: true,
    count: (who) => rosterNaming(who.names),
    remove: (who) => removeFromRoster(who.names),
  },
];

export interface RemovalPlan {
  who: Leavers;
  /** Every kind, summed over the files. */
  counts: Counts;
  /** The files with something to change, in the order they run. */
  files: FileId[];
  /** What each of those files holds that names them, by kind. */
  byFile: Partial<Record<FileId, Partial<Counts>>>;
}

/** What a removal of these people would take, counted from a fresh read of every file. Nothing is written. Throws when a file can't be read. */
export const planRemoval = (who: Leavers): Promise<RemovalPlan> => planWith(REMOVERS, who);

async function planWith(removers: Remover[], who: Leavers): Promise<RemovalPlan> {
  const found = (await Promise.all(removers.map(async (r) => ({ file: r.file, counts: await r.count(who) })))).filter((f) => Object.values(f.counts).some((n) => n > 0));
  const counts = { ...ZERO };
  for (const f of found) for (const [kind, n] of Object.entries(f.counts) as [keyof Counts, number][]) counts[kind] += n;
  return { who, counts, files: found.map((f) => f.file), byFile: Object.fromEntries(found.map((f) => [f.file, f.counts])) };
}

export interface FileResult {
  file: FileId;
  ok: boolean;
  /** What this file held that names them: taken out when `ok`, still there when not. */
  counts: Partial<Counts>;
  /** The roster was held back because a file before it failed: the Profile is still there. */
  held?: boolean;
}

export interface RemovalRun {
  /** What was found when the run started, from a fresh read of the files. */
  plan: RemovalPlan;
  /** One result per file that had something to change, in the order they ran. */
  results: FileResult[];
  /** True only when every file went. */
  done: boolean;
}

/**
 * Deletes everything that names these people, after a fresh read, file by file. A file that fails is reported and does not stop the
 * others, but the roster goes last and only when every other file went; until then the Profile stays, so running it again finishes the
 * rest (a file already done has nothing left, so it is not written again). Throws, having deleted nothing, when a file can't be read.
 */
export const runRemoval = (who: Leavers): Promise<RemovalRun> => runWith(REMOVERS, who);

async function runWith(removers: Remover[], who: Leavers): Promise<RemovalRun> {
  const plan = await planWith(removers, who);
  const results: FileResult[] = [];
  for (const file of plan.files) {
    const counts = plan.byFile[file] ?? {};
    if (file === "roster" && results.some((r) => !r.ok)) {
      results.push({ file, ok: false, counts, held: true });
      continue;
    }
    try {
      await removers.find((r) => r.file === file)!.remove(who);
      results.push({ file, ok: true, counts });
    } catch (err) {
      console.error(`remove from ${file} failed`, err);
      results.push({ file, ok: false, counts });
    }
  }
  return { plan, results, done: results.every((r) => r.ok) };
}

/* ---------- Leftovers: what removals made before ADR 0013 left behind ---------- */

/** The files that can hold a leaver's name from an earlier removal: Quests, Alliances, Loot boxes, Matchup decisions. */
const LEFTOVER_REMOVERS = REMOVERS.filter((r) => r.leftover);

/** Every name those files hold that no one on the roster matches, one spelling each. Throws when a file can't be read. */
async function strayNames(): Promise<string[]> {
  // Everyone on the roster is every entry in the file, themes or not: the app's reader skips one Gestalt wrote without themes yet.
  const [roster, quests, sessions, loot] = await Promise.all([rosterNames(), questNames(), fetchSessions(), fetchLootRaw()]);
  // With no one on the roster every name would look stray, and an empty roster must never wipe the files: nothing to clear.
  if (roster.people.length === 0) return [];
  const named: unknown[] = [
    ...quests,
    ...matchupNames(sessions),
    ...lootNamesIn(loot),
    ...roster.alliances,
  ];
  const seen = new Set<string>();
  return named.filter((n): n is string => typeof n === "string" && !!n.trim() && !roster.people.some((p) => namesMatch(p, n)) && !seen.has(nameKey(n)) && !!seen.add(nameKey(n)));
}

/** Looks up the sign-in address a person's Boss Room votes carry, or nothing when it isn't known (the app's directory lookup; this module does no lookups itself). */
export type MailOf = (name: string) => Promise<string | undefined>;

/** The address a name lookup found, only when the person found has exactly that name: a lookup's one near-miss never hands over someone else's. */
export const exactMail = (name: string, r: Resolution): string | undefined => (r.status === "found" && namesMatch(r.person.displayName, name) ? r.person.mail : undefined);

/**
 * Who leaves with a Crawler (ADR 0013): their name, plus the sign-in address their Boss Room votes carry. A Crawler linked to Entra ID
 * carries their stored address, with no lookup (so it works while Entra ID is unreachable). One not linked carries the name lookup's
 * address only when it found exactly them; a failed lookup, several people or a near-miss gives names only. One linked elsewhere has none.
 */
export async function leaversOf(p: { name: string; identity?: Identity }, lookup: (name: string) => Promise<Resolution>): Promise<Leavers> {
  const stored = entraOf(p)?.mail;
  if (stored) return { names: [p.name], mails: [stored] };
  if (p.identity) return { names: [p.name], mails: [] };
  const mail = await lookup(p.name).then((r) => exactMail(p.name, r), () => undefined);
  return { names: [p.name], mails: mail ? [mail] : [] };
}

/** The people off the roster, each with the sign-in address the lookup knows for them (names only where it knows none). */
async function strays(mailOf?: MailOf): Promise<Leavers> {
  const names = await strayNames();
  const mails = mailOf ? (await Promise.all(names.map((n) => mailOf(n).catch(() => undefined)))).filter((m): m is string => !!m) : [];
  return { names, mails };
}

/** What clearing the leftovers would take, counted from a fresh read of the files. Nothing is written. `files` is empty when there is nothing to clear. */
export async function planLeftovers(mailOf?: MailOf): Promise<RemovalPlan> {
  return planWith(LEFTOVER_REMOVERS, await strays(mailOf));
}

/** Clears them with Remove's own removers after a fresh read: records that name someone off the roster. Throws, deleting nothing, when a file can't be read. */
export async function runLeftovers(mailOf?: MailOf): Promise<RemovalRun> {
  return runWith(LEFTOVER_REMOVERS, await strays(mailOf));
}

/* ---------- Words: read when shown, in the Skin in use ---------- */

/** What the dialog lists before anything goes: one line per kind there is, each with its count. */
export function removalLines(plan: RemovalPlan): string[] {
  const c = plan.counts;
  const lines = [
    c.profiles ? fill(c.reports ? "Their {profile} and report text" : "Their {profile}") : c.reports ? "Their report text" : "",
    c.notes ? plural(c.notes, "private note") : "",
    c.guilds ? `Their place in ${termCount(c.guilds, "guild")}` : "",
    c.quests ? termCount(c.quests, "quest") : "",
    c.partnerLinks ? `Their name as partner on ${c.partnerLinks} other ${midWord("quest", c.partnerLinks !== 1)} (${c.partnerLinks === 1 ? fill("the {quest} stays") : fill("the {quest:many} stay")})` : "",
    c.alliances ? `${termCount(c.alliances, "alliance")} that ${c.alliances === 1 ? "names" : "name"} them` : "",
    c.lootBoxes ? `${termCount(c.lootBoxes, "lootBox")} that ${c.lootBoxes === 1 ? "names" : "name"} them` : "",
    c.votes ? `${plural(c.votes, fill("{bossRoom} vote"))}, kept only as anonymous totals` : "",
    c.groupPlaces ? `Their name listed in ${c.groupPlaces} ${fill(c.groupPlaces === 1 ? "{bossRoom} {session}" : "{bossRoom} {session:many}")}` : "",
    c.texts ? `Their name in the text of ${c.texts} ${fill(c.texts === 1 ? "{bossRoom} {session} (the {session} stays)" : "{bossRoom} {session:many} (the {session:many} stay)")}` : "",
    listOf([c.matchups ? plural(c.matchups, fill("{matchup} decision"), fill("{matchup} decisions")) : "", c.results ? fill`${plural(c.results, "result")} in the {outcomeLog}` : ""].filter(Boolean)),
  ];
  return lines.filter(Boolean).map(capitalize);
}

/** Each file by what it holds, as the failure names it. */
const FILE_WORDS: Record<FileId, () => string> = {
  notes: () => "private notes",
  insights: () => "report text",
  guilds: () => midWord("guild", true),
  quests: () => midWord("quest", true),
  sessions: () => fill("{bossRoom} {session:many}"),
  loot: () => midWord("lootBox", true),
  roster: () => fill("{party} roster"),
};

/** The failure line both dialogs open with: the files that failed, each named by what it holds. */
const couldNotUpdate = (results: FileResult[]) => `Couldn't update your ${listOf(results.map((r) => FILE_WORDS[r.file]()))} in OneDrive.`;

/** What the leftovers dialog says when a file failed: which ones (the roster too when it was held back), and that clearing again finishes it. */
export function leftoversFailure(run: RemovalRun): string {
  return `${couldNotUpdate(run.results.filter((r) => !r.ok))} ${fill("Clear leftovers again to finish.")}`;
}

/** What the dialog says when a file failed: which ones, that the Profile stays while anything else is left, and that Remove finishes it. */
export function removalFailure(run: RemovalRun): string {
  const held = run.results.some((r) => r.held);
  return [couldNotUpdate(run.results.filter((r) => !r.ok && !r.held)), held ? fill("Their {profile} stays on the roster until everything else has gone.") : "", fill("Remove again to finish.")].filter(Boolean).join(" ");
}

/** What a removal dialog says around its list of what goes. Both dialogs share one body (removal-dialog.tsx); these are its words. */
export interface RemovalWords {
  /** Above the list, and the list's name. */
  lead: string;
  listName: string;
  /** When nothing in the files names anyone it would take. */
  nothing: string;
  /** A note before anything goes, or "". */
  notice: string;
  action: string;
  busy: string;
  /** When a file couldn't be read: nothing was deleted. */
  unread: string;
  /** When a file failed: which ones, and how to finish. */
  failure: (run: RemovalRun) => string;
  /** The toast once every file went. */
  done: { title: string; description: string };
}

/**
 * Remove's words for one Crawler. `mailKnown`: the directory found exactly them, so their Boss Room answers are found by the sign-in address
 * they carry. Without it (the lookup failed, found no one or found several) the dialog says so, Remove still runs, and the toast never says
 * everything that named them is gone.
 */
export function removalWords(name: string, o: { mailKnown: boolean }): RemovalWords {
  return {
    lead: "This removes:",
    listName: "What this removes",
    nothing: "Nothing in your files names them.",
    notice: o.mailKnown ? "" : fill("Their {bossRoom} answers can't be found without their sign-in address, so any they gave stay in your files."),
    action: "Remove",
    busy: "Removing…",
    unread: "Couldn't read your files in OneDrive. Nothing was removed. Try again.",
    failure: removalFailure,
    done: {
      title: fill("{Crawler} removed"),
      description: o.mailKnown
        ? fill`Everything that named ${name} is gone, and they left the {party}.`
        : fill`${name} left the {party}. What named them in your files is gone, except any {bossRoom} answers, which can't be found without their sign-in address.`,
    },
  };
}

/** The leftovers dialog's title and description, before its counts. */
export function leftoversConfirm(): { title: string; description: string } {
  return {
    title: "Clear leftovers from earlier removals?",
    description: fill("Records that still name someone who is no longer on the {party} are deleted from your files. It can't be undone. Anything that names only people still on it stays."),
  };
}

/** Clear leftovers' words. */
export function leftoversWords(): RemovalWords {
  return {
    lead: "This clears:",
    listName: "What this clears",
    nothing: "Nothing to clear.",
    notice: "",
    action: "Clear",
    busy: "Clearing…",
    unread: "Couldn't read your files in OneDrive. Nothing was cleared. Try again.",
    failure: leftoversFailure,
    done: { title: fill("Leftovers cleared"), description: fill("Nothing in your files names anyone who has left the {party}.") },
  };
}
