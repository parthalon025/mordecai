import { DOMAIN_NEEDS, lensTip } from "@/lib/coaching";
import { PRINCIPLES, READINESS, bringsPrinciple, type Readiness } from "@/lib/leadership";
import { frictionBetween, recognitionStyle } from "@/lib/playbook";
import { otherPrinciplesCount } from "@/lib/practices";
import { countWord } from "@/lib/text";
import { firstName, type Domain, type Person } from "@/lib/roster";
import { fill, fromSkin, type Skin } from "@/lib/skin";

// Flex: how you, the manager, adjust for one crawler, from both of your
// strengths. Theme pairs that pull apart come first, then how to talk with them,
// delegate to them and recognize them. Built only from themes on file.

const SPEAK: Record<Domain, string> = {
  "Strategic Thinking": "Send the topic ahead, share your reasoning, and give them time to think before you decide.",
  Executing: "Be concrete: the outcome, the deadline and who owns what.",
  Influencing: "Talk it through live, let them think out loud, and give them room to make the case.",
  "Relationship Building": "Start with how they're doing, and say how a decision affects people.",
};

export type Rapport = "natural" | "complement" | "flex";

const rapport = (skin: Skin, r: Rapport) => {
  const p = skin.labels.rapport[r];
  return { game: p.game, label: p.plain };
};

export const RAPPORT_LABEL: Record<Rapport, { game: string; label: string; hint: string }> = fromSkin((skin) => ({
  natural: { ...rapport(skin, "natural"), hint: "You lead with the same domain or share several top themes. Watch for shared blind spots." },
  complement: { ...rapport(skin, "complement"), hint: "Different strengths, no common clash. Let them lead where you're lighter." },
  flex: { ...rapport(skin, "flex"), hint: "At least one of your themes pulls against one of theirs. Adjust first." },
}));

export interface Flex {
  rapport: Rapport;
  /** The headline: how your lead domains meet. */
  lens: string;
  /** Your theme vs. theirs, where it pulls and how to flex. */
  pulls: { mine: string; theirs: string; where: string; flex: string }[];
  common: string[];
  speak: string;
  delegate: string;
  recognize: string;
  principles: string;
  /** True when either profile is missing part of its top 10. */
  partial: boolean;
}

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const lead = (p: Person): Domain => p.dominantDomains[0] ?? p.themes[0]?.domain ?? "Strategic Thinking";

export function rapportOf(me: Person, them: Person): Rapport {
  const f = frictionBetween(me, them);
  if (f.tensions.length > 0) return "flex";
  if (lead(me) === lead(them) || f.shared.length >= 2) return "natural";
  return "complement";
}

export function flexFor(me: Person, them: Person, readiness: Readiness | null = null): Flex {
  const f = frictionBetween(me, them);
  const first = firstName(them.name);
  const theirs = lead(them);
  const autonomy = DOMAIN_NEEDS[theirs].find((n) => n.need === "Autonomy")?.move ?? DOMAIN_NEEDS[theirs][0]!.move;
  const ready = READINESS.find((r) => r.id === readiness);
  const style = recognitionStyle(them);
  const myP = PRINCIPLES.find((x) => x.id === bringsPrinciple(me));
  const theirP = PRINCIPLES.find((x) => x.id === bringsPrinciple(them));
  const others = otherPrinciplesCount();
  const principles =
    myP && theirP
      ? myP.id === theirP.id
        ? `You share a strongest principle: ${lower(myP.label)}.${others ? fill` Lean on others in the {party} for the other ${others}.` : ""}`
        : `Your strongest principle is ${lower(myP.label)}; ${first}'s is ${lower(theirP.label)}. Let them lead when that's what's needed.`
      : "";
  return {
    rapport: f.tensions.length > 0 ? "flex" : lead(me) === theirs || f.shared.length >= 2 ? "natural" : "complement",
    lens: lensTip(lead(me), theirs),
    pulls: f.tensions.map((t) => ({ mine: t.aTheme, theirs: t.bTheme, where: t.where, flex: t.bridge })),
    common: f.shared,
    speak: SPEAK[theirs],
    delegate: ready ? `${autonomy} ${ready.build}` : autonomy,
    recognize: `${style.label}. ${style.how}`,
    principles,
    partial: me.themes.length < 10 || them.themes.length < 10,
  };
}

/** Which Strongest principle each of two allies brings, and how many of the company's Principles that covers. */
export function pairPrinciples(a: Person, b: Person): string {
  const pa = PRINCIPLES.find((x) => x.id === bringsPrinciple(a));
  const pb = PRINCIPLES.find((x) => x.id === bringsPrinciple(b));
  const others = otherPrinciplesCount();
  if (pa && pb && pa.id === pb.id)
    return `Both have the same strongest principle, ${lower(pa.label)}.${others ? ` Bring in someone who covers the other ${others}.` : ""}`;
  if (pa && pb) {
    const covered = PRINCIPLES.length === 2 ? fill("Both principles in one {alliance}.") : fill`Two of the ${countWord(PRINCIPLES.length)} in one {alliance}.`;
    return `${firstName(a.name)}'s strongest principle is ${lower(pa.label)}; ${firstName(b.name)}'s is ${lower(pb.label)}. ${covered}`;
  }
  const one = pa ? { p: a, pr: pa } : pb ? { p: b, pr: pb } : null;
  return one ? `${firstName(one.p.name)}'s strongest principle is ${lower(one.pr.label)}.` : "";
}

/** Your whole party, grouped by how much you'll need to flex. */
export function flexMap(me: Person, people: Person[]): Record<Rapport, { person: Person; why: string }[]> {
  const out: Record<Rapport, { person: Person; why: string }[]> = { natural: [], complement: [], flex: [] };
  for (const p of people) {
    if (p.name === me.name) continue;
    const f = frictionBetween(me, p);
    const r = rapportOf(me, p);
    const why =
      r === "flex"
        ? `Your ${f.tensions[0]!.aTheme} and their ${f.tensions[0]!.bTheme}`
        : r === "natural"
          ? f.shared.length >= 2
            ? `Both have ${f.shared.slice(0, 2).join(" and ")}`
            : `Both lead with ${lead(p)}`
          : `They lead with ${lead(p)}`;
    out[r].push({ person: p, why });
  }
  return out;
}
