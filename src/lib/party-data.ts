import { achieve } from "@/lib/fun";
import { savePlan, type DevelopmentPlan } from "@/lib/development";
import { recordPairing, removeProfile, updateAlliance, upsertProfile, type AllianceRef } from "@/lib/roster-write";
import type { Domain, RankedTheme } from "@/lib/roster";
import {
  addNote,
  addRecognition,
  deleteNote,
  logQuest,
  removePersonNotes,
  setFollowUp,
  setPath,
  setReadiness,
  type OneOnOneNote,
  type ReadinessLevel,
  type Recognition,
} from "@/lib/manager-notes";
import { removeFromAllGuilds } from "@/lib/guilds";
import { removeInsights } from "@/lib/insights-store";
import { pathById, pathName, type PathId } from "@/lib/paths";
import { READINESS } from "@/lib/leadership";
import { syncRulebook, type RulebookSyncResult } from "@/lib/rulebook-sync";
import { fill } from "@/lib/skin";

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
  async upsertProfile(v: { name: string; themes: RankedTheme[]; dominant: Domain[]; consentDate: string }) {
    await upsertProfile(v.name, v.themes, v.dominant, v.consentDate);
    achieve("first-crawler");
  },
  /**
   * The Profile leaves the roster first; if that fails nothing else is
   * touched. Then their report text, notes and Guild places go, each one
   * best effort: a failure is logged and the next still runs.
   */
  async removeCrawler(name: string) {
    await removeProfile(name);
    await removeInsights(name).catch((err) => console.error("remove report text failed", err));
    await removePersonNotes(name).catch((err) => console.error("remove notes failed", err));
    await removeFromAllGuilds(name).catch((err) => console.error(fill("remove from {guild:many} failed"), err));
  },
  async pair(v: { a: string; b: string; date: string }) {
    await recordPairing(v.a, v.b, v.date);
    achieve("first-alliance");
  },
  alliance: (v: { ref: AllianceRef; patch: { status?: "active" | "ended"; checkIn?: string; endedOn?: string } }) => updateAlliance(v.ref, v.patch),
};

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
