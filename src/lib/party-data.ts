import { achieve } from "@/lib/fun";
import { savePlan, type DevelopmentPlan } from "@/lib/development";
import { linkIdentity, recordPairing, updateAlliance, upsertProfile, type AllianceRef, type LinkResult } from "@/lib/roster-write";
import type { Domain, Person, RankedTheme, StoredIdentity } from "@/lib/roster";
import type { Resolution } from "@/lib/directory";
import { matchesOnRead, type Link } from "@/lib/directory-team";
import { nameKey } from "@/lib/names";
import {
  addNote,
  addRecognition,
  deleteNote,
  logQuest,
  setFollowUp,
  setPath,
  setReadiness,
  type OneOnOneNote,
  type ReadinessLevel,
  type Recognition,
} from "@/lib/manager-notes";
import { pathById, pathName, type PathId } from "@/lib/paths";
import { READINESS } from "@/lib/leadership";
import { syncRulebook, type RulebookSyncResult } from "@/lib/rulebook-sync";

// The Party-file writes the data hooks make, each with the achievement it
// earns once it has landed. Every write goes through the Drive module, so the
// in-memory drive runs them in tests; the hooks only add cache refreshes.

export const partyWrites = {
  async addNote(v: { name: string; note: OneOnOneNote }) {
    await addNote(v.name, v.note);
    achieve("first-note");
  },
  deleteNote: (v: { name: string; id: string }) => deleteNote(v.name, v.id),
  followUp: (v: { name: string; noteId: string; followUpId: string; done: boolean }) => setFollowUp(v.name, v.noteId, v.followUpId, v.done),
  /** Logged by its label ("Capable, but unsure"), not its id. */
  readiness: (v: { name: string; level: ReadinessLevel | ""; date: string }) =>
    setReadiness(v.name, v.level, v.date, READINESS.find((r) => r.id === v.level)?.label ?? ""),
  /** Logged by its name ("Guide (explore people management)"); clearing earns nothing. */
  async path(v: { name: string; id: PathId | ""; date: string }) {
    const p = pathById(v.id);
    await setPath(v.name, v.id, v.date, p ? pathName(p) : "");
    if (v.id) achieve("first-path");
  },
  logQuest: (v: { name: string; date: string; text: string }) => logQuest(v.name, v.date, v.text),
  async recognize(v: { name: string; recognition: Recognition }) {
    await addRecognition(v.name, v.recognition);
    achieve("first-recognition");
  },
  /** A Quest earns its achievement only once it has a goal. */
  async savePlan(plan: DevelopmentPlan) {
    await savePlan(plan);
    if (plan.goal.trim()) achieve("first-quest");
  },
  /** `identity`: who they are in Entra ID, stored only where the entry has none yet. */
  async upsertProfile(v: { name: string; themes: RankedTheme[]; dominant: Domain[]; consentDate: string; identity?: StoredIdentity }) {
    await upsertProfile(v.name, v.themes, v.dominant, v.consentDate, v.identity);
    achieve("first-crawler");
  },
  async pair(v: { a: string; b: string; date: string }) {
    await recordPairing(v.a, v.b, v.date);
    achieve("first-alliance");
  },
  alliance: (v: { ref: AllianceRef; patch: { status?: "active" | "ended"; checkIn?: string; endedOn?: string } }) => updateAlliance(v.ref, v.patch),
  /** Links a Crawler to the person picked in Entra ID; never renames them. A refusal writes nothing and comes back as the result. */
  link: (v: { name: string; identity: StoredIdentity }): Promise<LinkResult> => linkIdentity(v.name, v.identity),
};

export interface MatchReadiness {
  rosterLoaded: boolean;
  /** No Crawler's name lookup is still running. */
  settled: boolean;
  people: Person[];
  /** Each Crawler's directory answer by roster name (undefined: not answered). */
  resolved: Map<string, Resolution | undefined>;
}

/**
 * The match on read, once per app load for each Crawler: whenever a roster read leaves Crawlers without an identity whose name lookups
 * have answered, it stores each one's match (`matchesOnRead`: exactly one person with exactly their name, not anyone else's) with the link
 * write. A Crawler is tried once per load, match or not; a failed write is logged without the name and tried again on a later load. Nothing
 * is shown to the Manager, nobody is renamed, and no match writes nothing. Resolves with the links it stored.
 */
export function createMatchOnRead(link: (name: string, identity: StoredIdentity) => Promise<LinkResult> = linkIdentity): (s: MatchReadiness) => Promise<Link[]> {
  const tried = new Set<string>();
  return async (s) => {
    if (!s.rosterLoaded || !s.settled) return [];
    const fresh = s.people.filter((p) => !p.identity && s.resolved.get(p.name) !== undefined && !tried.has(nameKey(p.name)));
    if (!fresh.length) return [];
    for (const p of fresh) tried.add(nameKey(p.name));
    const due = matchesOnRead(s.people, s.resolved).filter((l) => fresh.some((p) => p.name === l.name));
    const stored: Link[] = [];
    for (const l of due) {
      try {
        if ((await link(l.name, l.identity)) === "linked") stored.push(l);
      } catch (err) {
        console.warn("match on read: link write failed", (err as { status?: unknown })?.status ?? "");
      }
    }
    return stored;
  };
}

export interface RulebookReadiness {
  settingsLoaded: boolean;
  introCompleted: boolean;
  rosterLoaded: boolean;
  /** The id of the Skin in use: the rulebook is written in its words. */
  skin?: string;
}

/**
 * One rulebook check per app load, started the first time the manager has
 * finished setup and the roster has loaded, so a first visit never creates
 * files before they choose to; and one more each time they switch Skin
 * after that, so Gestalt reads the rulebook in their words. Returns whether
 * this call started one.
 */
export function createRulebookSync(sync: () => Promise<RulebookSyncResult> = syncRulebook): (s: RulebookReadiness) => boolean {
  let started = false;
  let skin: string | undefined;
  return (s) => {
    if (!s.settingsLoaded || !s.introCompleted || !s.rosterLoaded) return false;
    if (started && s.skin === skin) return false;
    started = true;
    skin = s.skin;
    void sync();
    return true;
  };
}
