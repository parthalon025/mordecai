import { namesMatch } from "@/lib/names";
import { fetchRoster } from "@/lib/roster";
import { removeFromRoster } from "@/lib/roster-write";
import { fetchNotes, removePersonNotes } from "@/lib/manager-notes";
import { fetchInsights, removeInsights } from "@/lib/insights-store";
import { fetchGuilds, removeFromAllGuilds } from "@/lib/guilds";
import { fetchPlans, removeQuestsOf } from "@/lib/development";
import { fetchSessions, removeMatchupsOf, rewriteSessions } from "@/lib/boss-store";
import { forgetPeople, sessionFootprint, type Leavers } from "@/lib/boss-session";
import { fetchLootRaw, lootNaming, removeLootNaming } from "@/lib/loot";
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
}

const ZERO: Counts = { profiles: 0, reports: 0, notes: 0, guilds: 0, quests: 0, partnerLinks: 0, alliances: 0, lootBoxes: 0, matchups: 0, results: 0, votes: 0, groupPlaces: 0 };

/** A file a removal may change. */
export type FileId = "notes" | "insights" | "guilds" | "quests" | "sessions" | "loot" | "roster";

/** One file's remover: counts what in its file names the leavers, from a fresh read, and takes it out. */
interface Remover {
  file: FileId;
  /** Reads only. Throws when the file can't be read. */
  count(who: Leavers): Promise<Partial<Counts>>;
  /** Deletes what `count` found; called only when it found something. Throws when the file can't be written. */
  remove(who: Leavers): Promise<void>;
}

const naming = (who: Leavers) => (name: unknown) => who.names.some((n) => namesMatch(n, name));
const eachName = (who: Leavers, fn: (name: string) => Promise<void>) => who.names.reduce((p, n) => p.then(() => fn(n)), Promise.resolve());

/** In the order they run: the roster last, so the Profile stays while anything else is still to go. */
const REMOVERS: Remover[] = [
  {
    file: "notes",
    async count(who) {
      const mine = Object.entries(await fetchNotes()).filter(([key]) => naming(who)(key));
      // Anything on file counts, so a person with only a log entry still shows.
      return { notes: mine.reduce((n, [, p]) => n + Math.max(1, p.notes.length + p.recognitions.length + (p.readiness ? 1 : 0) + (p.path ? 1 : 0)), 0) };
    },
    remove: (who) => eachName(who, removePersonNotes),
  },
  {
    file: "insights",
    async count(who) {
      return { reports: Object.entries(await fetchInsights()).filter(([key, p]) => naming(who)(key) || naming(who)(p.name)).length };
    },
    remove: (who) => eachName(who, removeInsights),
  },
  {
    file: "guilds",
    async count(who) {
      return { guilds: (await fetchGuilds()).guilds.filter((g) => g.members.some(naming(who))).length };
    },
    remove: (who) => eachName(who, removeFromAllGuilds),
  },
  {
    file: "quests",
    async count(who) {
      const plans = await fetchPlans();
      const is = naming(who);
      return { quests: plans.filter((p) => is(p.person)).length, partnerLinks: plans.filter((p) => !is(p.person) && is(p.partner)).length };
    },
    remove: (who) => removeQuestsOf(who.names),
  },
  {
    file: "sessions",
    async count(who) {
      const sessions = await fetchSessions();
      const is = naming(who);
      return {
        matchups: sessions.reduce((n, s) => n + s.decisions.filter((d) => is(d.name)).length, 0),
        results: sessions.reduce((n, s) => n + s.outcomes.filter((o) => is(o.name)).length, 0),
        votes: sessions.reduce((n, s) => n + sessionFootprint(s, who).votes, 0),
        groupPlaces: sessions.reduce((n, s) => n + sessionFootprint(s, who).listed, 0),
      };
    },
    remove: async (who) => {
      await removeMatchupsOf(who.names);
      await rewriteSessions((s) => forgetPeople(s, who));
    },
  },
  {
    file: "loot",
    async count(who) {
      return { lootBoxes: lootNaming(await fetchLootRaw(), who.names) };
    },
    remove: (who) => removeLootNaming(who.names),
  },
  {
    file: "roster",
    async count(who) {
      const roster = await fetchRoster();
      const is = naming(who);
      return { profiles: roster.people.filter((p) => is(p.name)).length, alliances: roster.pairingHistory.filter((a) => a.names.some(is)).length };
    },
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
export async function planRemoval(who: Leavers): Promise<RemovalPlan> {
  const found = (await Promise.all(REMOVERS.map(async (r) => ({ file: r.file, counts: await r.count(who) })))).filter((f) => Object.values(f.counts).some((n) => n > 0));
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
export async function runRemoval(who: Leavers): Promise<RemovalRun> {
  const plan = await planRemoval(who);
  const results: FileResult[] = [];
  for (const file of plan.files) {
    const counts = plan.byFile[file] ?? {};
    if (file === "roster" && results.some((r) => !r.ok)) {
      results.push({ file, ok: false, counts, held: true });
      continue;
    }
    try {
      await REMOVERS.find((r) => r.file === file)!.remove(who);
      results.push({ file, ok: true, counts });
    } catch (err) {
      console.error(`remove from ${file} failed`, err);
      results.push({ file, ok: false, counts });
    }
  }
  return { plan, results, done: results.every((r) => r.ok) };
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
  roster: () => "roster",
};

/** What the dialog says when a file failed: which ones, that the Profile stays while anything else is left, and that Remove finishes it. */
export function removalFailure(run: RemovalRun): string {
  const failed = run.results.filter((r) => !r.ok && !r.held);
  const held = run.results.some((r) => r.held);
  return [`Couldn't update your ${listOf(failed.map((r) => FILE_WORDS[r.file]()))} in OneDrive.`, held ? fill("Their {profile} stays on the roster until everything else has gone.") : "", "Remove again to finish."]
    .filter(Boolean)
    .join(" ");
}
