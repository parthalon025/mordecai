import type { TeamingPhase } from "@/lib/coaching";
import { pairInsights } from "@/lib/partners";
import { frictionBetween, type Exercise } from "@/lib/playbook";
import { PRACTICES, practiceFits, type PracticeId } from "@/lib/practices";
import { firstName, type Pairing, type Person } from "@/lib/roster";

// Give each crawler a part to play, the way a good game master hands out the
// spotlight: who leads each co-op phase, who facilitates each battle (meeting)
// exercise, and who pairs with whom. Picks come from the practices each
// crawler's strengths carry, and spread the roles around where possible.

export interface Role {
  person: Person;
  practice: string;
  themes: string[];
}

const PHASE_PRACTICES: Record<TeamingPhase, PracticeId[]> = {
  align: ["shared", "course", "synthesize"],
  act: ["environment", "optimism", "stronger"],
  adapt: ["stronger", "synthesize", "tenacious"],
};

const EXERCISE_PRACTICES: Record<string, PracticeId[]> = {
  spotting: ["optimism", "stronger"],
  "how-to-work": ["shared", "environment"],
  disagree: ["environment", "shared"],
  premortem: ["synthesize", "tenacious"],
  owners: ["course", "tenacious"],
  voices: ["environment", "shared"],
  pitch: ["optimism", "boundaryless"],
  retro: ["stronger", "synthesize"],
  stretch: ["stronger", "optimism"],
  purpose: ["shared", "course"],
  circles: ["stronger", "environment"],
  boundary: ["boundaryless", "course"],
};

/** Exercises with a step done in pairs, and which kind of pairs suit it. */
const EXERCISE_PAIRS: Record<string, "opposites" | "complements"> = {
  "how-to-work": "opposites",
  disagree: "opposites",
  stretch: "complements",
};

/** The best carrier of these practices, skipping people who already have a part when someone else can. */
function pick(people: Person[], prefs: PracticeId[], used: Set<string>): Role | null {
  let best: { role: Role; score: number; busy: boolean } | null = null;
  for (const p of people) {
    const fits = practiceFits(p);
    for (let i = 0; i < prefs.length; i++) {
      const f = fits.find((x) => x.practice.id === prefs[i]);
      if (!f || !f.score) continue;
      // Earlier practices in the list matter more.
      const score = f.score * (prefs.length - i);
      const busy = used.has(p.name);
      const better =
        !best || (best.busy && !busy) || (best.busy === busy && (score > best.score || (score === best.score && p.name < best.role.person.name)));
      if (better) best = { role: { person: p, practice: PRACTICES.find((x) => x.id === prefs[i])!.label, themes: f.themes.slice(0, 2) }, score, busy };
    }
  }
  return best?.role ?? null;
}

/** Who could lead each co-op phase, a different crawler for each where possible. */
export function coopRoles(people: Person[]): Record<TeamingPhase, Role | null> {
  const used = new Set<string>();
  const out = {} as Record<TeamingPhase, Role | null>;
  for (const phase of ["align", "act", "adapt"] as TeamingPhase[]) {
    const r = pick(people, PHASE_PRACTICES[phase], used);
    if (r) used.add(r.person.name);
    out[phase] = r;
  }
  return out;
}

export interface ExerciseRoles {
  facilitator: Role | null;
  pairs: [Person, Person][];
  pairKind?: "opposites" | "complements";
}

/** A facilitator for an exercise and, where it works in pairs, suggested pairs. */
export function exerciseRoles(e: Exercise, people: Person[], pairings: Pairing[] = [], avoid: string[] = []): ExerciseRoles {
  const facilitator = pick(people, EXERCISE_PRACTICES[e.id] ?? ["shared"], new Set(avoid));
  const kind = EXERCISE_PAIRS[e.id];
  if (!kind || people.length < 2) return { facilitator, pairs: [] };
  const pairs: [Person, Person][] = [];
  const taken = new Set<string>();
  if (kind === "complements") {
    for (const s of pairInsights(people, pairings)) {
      if (taken.has(s.a.name) || taken.has(s.b.name)) continue;
      pairs.push([s.a, s.b]);
      taken.add(s.a.name);
      taken.add(s.b.name);
    }
  } else {
    // Opposite styles: the pairs whose themes pull apart most, then different lead domains.
    const cands: { a: Person; b: Person; score: number }[] = [];
    for (let i = 0; i < people.length; i++)
      for (let j = i + 1; j < people.length; j++) {
        const a = people[i]!;
        const b = people[j]!;
        const f = frictionBetween(a, b);
        const score = f.tensions.length * 2 + (f.axis ? 1 : 0) + (a.dominantDomains[0] !== b.dominantDomains[0] ? 1 : 0);
        if (score > 0) cands.push({ a, b, score });
      }
    cands.sort((x, y) => y.score - x.score || x.a.name.localeCompare(y.a.name) || x.b.name.localeCompare(y.b.name));
    for (const c of cands) {
      if (taken.has(c.a.name) || taken.has(c.b.name)) continue;
      pairs.push([c.a, c.b]);
      taken.add(c.a.name);
      taken.add(c.b.name);
    }
  }
  return { facilitator, pairs: pairs.slice(0, 4), pairKind: kind };
}

/** "Priya + Elena, Marcus + Avery". */
export const pairsText = (pairs: [Person, Person][]) => pairs.map(([a, b]) => `${firstName(a.name)} + ${firstName(b.name)}`).join(", ");
