import { nameKey, namesMatch } from "@/lib/names";
import { isStatus404, mutateFile } from "@/lib/drive";
import { ROSTER_PATH, allianceNames, entraOf, parseJsonPayload, readIdentity, type Domain, type RankedTheme, type StoredIdentity } from "@/lib/roster";
import { fill } from "@/lib/skin";

// Writes the roster file the same way Gestalt (the agent) does:
// a single JSON object with "people" and "pairingHistory". Every change
// re-reads the latest file first and leaves entries it doesn't touch as-is.

interface RawRoster {
  people: Record<string, unknown>[];
  pairingHistory: Record<string, unknown>[];
  [key: string]: unknown;
}


function mutate(change: (r: RawRoster) => RawRoster): Promise<void> {
  return mutateFile(
    ROSTER_PATH,
    (raw) => {
      let roster: RawRoster = { people: [], pairingHistory: [] };
      if (raw !== undefined) {
        const obj = parseJsonPayload(raw) as Record<string, unknown>;
        if (!obj || typeof obj !== "object") throw new Error("The roster file could not be read.");
        roster = {
          ...obj,
          people: Array.isArray(obj.people) ? (obj.people as Record<string, unknown>[]) : [],
          pairingHistory: Array.isArray(obj.pairingHistory) ? (obj.pairingHistory as Record<string, unknown>[]) : [],
        };
      }
      return JSON.stringify(
        { schemaVersion: 1, ...change(roster), lastUpdatedUtc: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") },
        null,
        2,
      );
    },
    { label: "roster ", notFound: isStatus404 },
  );
}

/**
 * Add a profile, or merge into the existing one with the same name (fields the app doesn't set survive). Pairing history is untouched.
 * `identity` is stored only where the entry has none yet: a save never clears or replaces a stored identity.
 */
export function upsertProfile(
  name: string,
  themes: RankedTheme[],
  dominantDomains: Domain[],
  consentDate: string,
  identity?: StoredIdentity,
): Promise<void> {
  // Gestalt's format ("dominantDomain"), plus the rank and every tied domain.
  const entry = {
    name: name.trim(),
    themes: themes.map(({ rank, theme, domain }) => ({ rank, theme, domain })),
    dominantDomain: dominantDomains[0] ?? null,
    dominantDomains,
    sharedWithConsent: consentDate,
  };
  return mutate((r) => {
    const i = r.people.findIndex((p) => namesMatch(p.name, name));
    const people = [...r.people];
    const old = i >= 0 ? people[i]! : undefined;
    const next: Record<string, unknown> = { ...old, ...entry }; // merge: fields the app didn't set (Gestalt's) survive
    if (identity && !readIdentity(old?.identity)) next.identity = identity;
    if (i >= 0) people[i] = next;
    else people.push(next);
    return { ...r, people };
  });
}

/** What the link write did: stored it, or why it didn't (the entry already has an identity, another entry holds that Entra ID, no entry has that name). */
export type LinkResult = "linked" | "already-linked" | "taken" | "not-found";

/** Thrown inside a write to leave the file as it is. */
class Unchanged extends Error {
  constructor(readonly result: LinkResult) {
    super(result);
  }
}

/**
 * Stores who a Crawler is in Entra ID on the one entry with that name, after a fresh read (ADR 0001). Never renames, never overwrites an
 * identity (an unknown source's included), and refuses an Entra ID another entry holds; then nothing is written.
 */
export async function linkIdentity(name: string, identity: StoredIdentity): Promise<LinkResult> {
  try {
    await mutate((r) => {
      const i = r.people.findIndex((p) => namesMatch(p.name, name));
      if (i < 0) throw new Unchanged("not-found");
      if (readIdentity(r.people[i]!.identity)) throw new Unchanged("already-linked");
      if (r.people.some((p, j) => j !== i && entraOf({ identity: readIdentity(p.identity) })?.id === identity.id)) throw new Unchanged("taken");
      const people = [...r.people];
      people[i] = { ...people[i], identity };
      return { ...r, people };
    });
    return "linked";
  } catch (err) {
    if (err instanceof Unchanged) return err.result;
    throw err;
  }
}

/** Remove (ADR 0013): these people's Profiles and every Alliance that names them, ended ones too, in one write. Everything else is kept. */
export function removeFromRoster(names: readonly string[]): Promise<void> {
  const leaving = (n: unknown) => names.some((x) => namesMatch(x, n));
  return mutate((r) => ({
    ...r,
    people: r.people.filter((p) => !leaving(p.name)),
    pairingHistory: r.pairingHistory.filter((a) => !allianceNames(a).some(leaving)),
  }));
}

/** Record a formed alliance with today's date. */
export function recordPairing(a: string, b: string, date: string): Promise<void> {
  return mutate((r) => ({ ...r, pairingHistory: [...r.pairingHistory, { names: [a, b], date, status: "active" }] }));
}

export interface AllianceRef {
  names: string[];
  date?: string;
}

const sameAlliance = (e: Record<string, unknown>, ref: AllianceRef) => {
  const names = allianceNames(e);
  const key = (xs: string[]) => [...xs].map(nameKey).sort().join("|");
  return key(names) === key(ref.names) && (e.date ?? undefined) === (ref.date ?? undefined);
};

/** Update one alliance (matched by its two names and date): status, check-in date. */
export function updateAlliance(
  ref: AllianceRef,
  patch: { status?: "active" | "ended"; checkIn?: string; endedOn?: string },
): Promise<void> {
  return mutate((r) => {
    let found = false;
    const pairingHistory = r.pairingHistory.map((e) => {
      if (found || !sameAlliance(e, ref)) return e;
      found = true;
      const next: Record<string, unknown> = { ...e, ...patch };
      if (patch.status === "active") delete next.endedOn;
      if (patch.checkIn === "") delete next.checkIn;
      return next;
    });
    if (!found) throw new Error(fill("That {alliance} is no longer in the roster. Refresh and try again."));
    return { ...r, pairingHistory };
  });
}
