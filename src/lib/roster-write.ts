import { nameKey, namesMatch } from "@/lib/names";
import { isStatus404, mutateFile } from "@/lib/drive";
import { ROSTER_PATH, allianceNames, parseJsonPayload, type Domain, type RankedTheme } from "@/lib/roster";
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

/** Add a profile, or merge into the existing one with the same name (fields the app doesn't set survive). Pairing history is untouched. */
export function upsertProfile(
  name: string,
  themes: RankedTheme[],
  dominantDomains: Domain[],
  consentDate: string,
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
    if (i >= 0) people[i] = { ...people[i], ...entry }; // merge: fields the app didn't set (Gestalt's) survive
    else people.push(entry);
    return { ...r, people };
  });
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
