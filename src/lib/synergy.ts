import { THEME_DOMAIN, firstName, type Domain, type Person } from "@/lib/roster";
import { weight } from "@/lib/playbook";
import { fillAll, fromSkin } from "@/lib/skin";

// Synergies: how strengths work together. Themes rarely act alone, so a pair
// says more than either theme on its own. Every one of the 561 possible pairs
// has its own effects, built from what each theme brings, how it tends to
// overdo things and how to bring it out:
//   Buff (at their best): what the pair does well together.
//   Debuff (watch for): what happens when both run hot.
//   Combo move (how to use it): one move for each theme, in a natural order.
// Well-known pairs have hand-written buffs and debuffs. The same effects work
// between two crawlers, for combos across the party. Only themes on file count.

export interface Synergy {
  a: string;
  b: string;
  aRank: number;
  bRank: number;
  /** Buff: at their best together. */
  best: string;
  /** Debuff: what to watch for. */
  watch: string;
  /** Combo move: how to bring the pair out. */
  use: string;
  /** True for a well-known pair with its own buff and debuff. */
  curated: boolean;
  score: number;
}

const key = (a: string, b: string) => [a, b].sort().join("+");

interface Fragment {
  /** What the theme brings, as a noun phrase. */
  brings: string;
  /** How it tends to overdo things, starting with "can". */
  risk: string;
  /** How to bring it out; {who} is "them" or a name. */
  use: string;
}

export const THEME_FRAGMENTS: Record<string, Fragment> = {
  Achiever: { brings: "the stamina to finish", risk: "can take on too much", use: "set {who} a clear finish line" },
  Activator: { brings: "the push to start now", risk: "can start before the plan is ready", use: "give {who} the first move" },
  Adaptability: { brings: "calm in the moment", risk: "can skip planning ahead", use: "hand {who} what's changing fast" },
  Analytical: { brings: "evidence and logic", risk: "can wait for more proof than the moment allows", use: "ask {who} to test the assumptions" },
  Arranger: { brings: "a knack for fitting the pieces together", risk: "can keep reshuffling when others want things settled", use: "let {who} design who does what" },
  Belief: { brings: "a steady sense of purpose", risk: "can dig in when values feel at stake", use: "show {who} why the work matters" },
  Command: { brings: "the nerve to take charge", risk: "can take over the room", use: "give {who} a call to make" },
  Communication: { brings: "the words that make ideas land", risk: "can talk more than they listen", use: "ask {who} to tell the story" },
  Competition: { brings: "the drive to win", risk: "can turn peers into rivals", use: "show {who} the scoreboard" },
  Connectedness: { brings: "a sense of how everything links", risk: "can accept things as meant to be when they could act", use: "ask {who} how the pieces link up" },
  Consistency: { brings: "fairness and clear rules", risk: "can apply one rule where people need different things", use: "ask {who} to set the ground rules" },
  Context: { brings: "lessons from what came before", risk: "can lean too hard on how it was done before", use: "ask {who} what history teaches here" },
  Deliberative: { brings: "a careful eye for risk", risk: "can slow decisions down", use: "ask {who} for the risk check" },
  Developer: { brings: "patience to grow people", risk: "can keep investing in someone who isn't ready", use: "give {who} someone to grow" },
  Discipline: { brings: "order and routine", risk: "can resist a change of plan", use: "let {who} set the routine" },
  Empathy: { brings: "a feel for what others feel", risk: "can absorb other people's stress", use: "ask {who} how people will take it" },
  Focus: { brings: "a clear line to the goal", risk: "can tune out anything off the list", use: "agree with {who} on the one goal that matters most" },
  Futuristic: { brings: "a vivid picture of what could be", risk: "can lose patience with the present", use: "ask {who} to describe where this goes" },
  Harmony: { brings: "a search for common ground", risk: "can avoid a conflict that needs to happen", use: "ask {who} to find the common ground" },
  Ideation: { brings: "a stream of fresh ideas", risk: "can chase the next idea before finishing this one", use: "ask {who} for three options" },
  Includer: { brings: "a pull to bring everyone in", risk: "can spread themselves thin", use: "ask {who} who's missing" },
  Individualization: { brings: "an eye for what makes each person different", risk: "can resist one-size-fits-all rules even when they help", use: "ask {who} what each person needs" },
  Input: { brings: "a store of useful information", risk: "can collect more than they share", use: "ask {who} to gather what's known" },
  Intellection: { brings: "deep, careful thinking", risk: "can stay in their head", use: "give {who} time to think it through" },
  Learner: { brings: "the love of getting better at things", risk: "can care more about learning than finishing", use: "give {who} something new to master" },
  Maximizer: { brings: "the urge to turn good into great", risk: "can lose interest in average work", use: "point {who} at what's already good" },
  Positivity: { brings: "energy that lifts the room", risk: "can gloss over bad news", use: "let {who} set the tone" },
  Relator: { brings: "deep, trusted relationships", risk: "can keep to a small circle", use: "let {who} work with people they trust" },
  Responsibility: { brings: "ownership of every promise", risk: "can't say no", use: "give {who} clear ownership" },
  Restorative: { brings: "a drive to fix what's broken", risk: "can see problems everywhere", use: "hand {who} the problem to solve" },
  "Self-Assurance": { brings: "confidence in their own judgment", risk: "can stop listening once they've decided", use: "let {who} make the call when things are unclear" },
  Significance: { brings: "the wish to make a mark that matters", risk: "can need the spotlight", use: "give {who} visible work that matters" },
  Strategic: { brings: "a fast read on the best path", risk: "can move on before others catch up", use: "ask {who} for the best path" },
  Woo: { brings: "an easy way of winning people over", risk: "can favor meeting people over going deep", use: "send {who} to open doors" },
};

const CURATED: Record<string, { best: string; watch: string }> = fromSkin(() => fillAll({
  [key("Achiever", "Responsibility")]: { best: "Does what they say, and then some: the person everyone can count on.", watch: "Quietly takes on too much; check their load before adding more." },
  [key("Achiever", "Focus")]: { best: "Picks the goal and drives to it, day after day.", watch: "Can tune out anything off the list; explain why a side request matters." },
  [key("Achiever", "Discipline")]: { best: "Turns big goals into steady, structured progress.", watch: "Thrown by chaos and late changes; give notice when plans shift." },
  [key("Achiever", "Learner")]: { best: "Learns by doing, fast, and delivers along the way.", watch: "Grabs every new challenge; help them choose which ones to take." },
  [key("Achiever", "Maximizer")]: { best: "Pushes good work to great, at pace.", watch: "Can be hard on themselves and others; celebrate the good-enough wins." },
  [key("Analytical", "Input")]: { best: "Gathers the facts and works out what they mean.", watch: "Can keep researching instead of deciding; agree what enough data looks like." },
  [key("Analytical", "Strategic")]: { best: "Cuts through complexity to the best option.", watch: "Can seem dismissive of ideas without data; explain the reasoning gently." },
  [key("Analytical", "Deliberative")]: { best: "Checks the facts and spots the risks before acting.", watch: "Can slow decisions down; agree the deadline and the risk you'll accept." },
  [key("Analytical", "Restorative")]: { best: "Finds the root cause and fixes it for good.", watch: "Sees what's broken first; point out what's working, too." },
  [key("Arranger", "Responsibility")]: { best: "Juggles moving parts and makes sure nothing gets dropped.", watch: "Can become the person everything runs through; spread the load." },
  [key("Belief", "Responsibility")]: { best: "Keeps the promises that matter, guided by strong values.", watch: "Takes conflicts of values personally; explain the why behind hard calls." },
  [key("Belief", "Connectedness")]: { best: "Ties the work to a bigger purpose people can feel.", watch: "Struggles with work that seems pointless; connect it to its impact." },
  [key("Command", "Activator")]: { best: "Takes charge and gets things moving fast.", watch: "Can run over a slower decision; ask them to invite dissent first." },
  [key("Command", "Self-Assurance")]: { best: "Decides with confidence and leads under pressure.", watch: "Can stop listening once decided; ask them for one opposing view." },
  [key("Communication", "Woo")]: { best: "Wins people over and tells the story so it sticks.", watch: "Can favor the pitch over the detail; pair them with a fact-checker." },
  [key("Activator", "Woo")]: { best: "Gets people moving and makes the first step feel easy.", watch: "Starts more than they finish; pair them with a closer." },
  [key("Context", "Strategic")]: { best: "Uses what happened before to choose the best way forward.", watch: "Can weigh the past too heavily; ask what's different this time." },
  [key("Developer", "Individualization")]: { best: "Sees each person's potential and exactly how to grow it.", watch: "Can keep investing in someone who isn't ready; agree when to step back." },
  [key("Empathy", "Harmony")]: { best: "Senses tension early and keeps the peace.", watch: "Can avoid conflict that needs to happen; give them a safe way to disagree." },
  [key("Empathy", "Includer")]: { best: "Makes everyone feel seen and part of the group.", watch: "Can absorb others' stress; check in on them, too." },
  [key("Empathy", "Relator")]: { best: "Builds close relationships where people feel understood.", watch: "Can carry friends' problems as their own; help them set limits." },
  [key("Discipline", "Focus")]: { best: "Builds the routine and holds to it until the job is done.", watch: "Can resist a detour that matters; flag exceptions early." },
  [key("Futuristic", "Ideation")]: { best: "Imagines what could be, in vivid detail.", watch: "Chases the next idea before finishing this one; pair them with a finisher." },
  [key("Futuristic", "Strategic")]: { best: "Sees where things are going and the route to get there.", watch: "Gets impatient with the present; tie the vision to this quarter." },
  [key("Consistency", "Harmony")]: { best: "Keeps things fair, calm and predictable.", watch: "Can resist change that's needed; show how the change is fair to everyone." },
  [key("Ideation", "Strategic")]: { best: "Generates options and picks the best path fast.", watch: "Moves on before others catch up; ask them to explain the leap." },
  [key("Includer", "Woo")]: { best: "Brings new people in and makes them feel at home fast.", watch: "Can spread themselves thin; help them choose where to invest." },
  [key("Input", "Learner")]: { best: "Absorbs everything and keeps learning.", watch: "Can collect more than they share; ask what they've found that others need." },
  [key("Intellection", "Learner")]: { best: "Reflects deeply and keeps getting sharper.", watch: "Can stay in their head; set a date to share their thinking." },
  [key("Positivity", "Woo")]: { best: "Brings energy into every room and lifts the mood.", watch: "Can gloss over bad news; ask them for the honest read, too." },
  [key("Relator", "Responsibility")]: { best: "Deep, trusted relationships built on keeping their word.", watch: "Feels let down when others miss commitments; talk about it openly." },
  [key("Competition", "Significance")]: { best: "Driven to win and to make a visible mark.", watch: "Can make it about themselves; recognize the {party}'s part in the win." },
  [key("Adaptability", "Positivity")]: { best: "Rolls with change and keeps everyone's spirits up.", watch: "Can skip planning ahead; agree the few things that need a plan." },
  [key("Maximizer", "Strategic")]: { best: "Finds the best path and makes the most of it.", watch: "Can lose interest in average work; explain why it still matters." },
}));

const DOMAIN_PAIR: Record<string, { best: string; watch: string }> = {
  "Executing+Executing": { best: "Finishes twice over: steady, reliable delivery.", watch: "Can overcommit; agree what comes off the list before anything goes on." },
  "Influencing+Influencing": { best: "Speaks up and moves people to act.", watch: "Can talk past quieter voices; ask them to bring others in first." },
  "Relationship Building+Relationship Building": { best: "Holds people together; others trust them and stay connected.", watch: "Can carry everyone's stress; check in on them, not just the work." },
  "Strategic Thinking+Strategic Thinking": { best: "Reflects deeply and connects the dots others miss.", watch: "Can stay in their head; set the point where thinking turns into a decision." },
  "Executing+Strategic Thinking": { best: "Shapes the plan, then gets it done: thinking that turns into results.", watch: "Can get impatient with people who think or move at a different speed." },
  "Influencing+Strategic Thinking": { best: "Shapes the idea and wins people over to it.", watch: "Can win the room before the idea is tested; invite challenge early." },
  "Relationship Building+Strategic Thinking": { best: "Brings the insight, and brings people along with it.", watch: "Can overthink how a decision will land; decide, then explain it with care." },
  "Executing+Influencing": { best: "Delivers the result and makes sure it moves others.", watch: "Can push hard for the win; check that the pace works for everyone." },
  "Executing+Relationship Building": { best: "Gets it done and keeps people with them along the way.", watch: "Can say yes to everyone's requests; help them protect their time." },
  "Influencing+Relationship Building": { best: "Rallies people and keeps their trust.", watch: "Can avoid a hard call to keep everyone on side; make tough feedback safe to give." },
};

// Two crawlers together, written for the order below (thinking, people, influence, delivery).
const TOGETHER: Record<string, string> = {
  "Executing+Executing": "Together they finish what they start, twice as reliably.",
  "Influencing+Influencing": "Together they can move a room and get people acting.",
  "Relationship Building+Relationship Building": "Together they keep people connected and trusting each other.",
  "Strategic Thinking+Strategic Thinking": "Together they think a problem all the way through.",
  "Executing+Strategic Thinking": "One shapes the plan, the other gets it done.",
  "Influencing+Strategic Thinking": "One shapes the idea, the other wins people over to it.",
  "Relationship Building+Strategic Thinking": "One brings the insight, the other brings people along.",
  "Executing+Influencing": "One moves people, the other delivers the result.",
  "Executing+Relationship Building": "One keeps people together, the other gets it done.",
  "Influencing+Relationship Building": "One keeps people's trust, the other rallies them.",
};

// Thinking comes before people, people before influence, influence before delivery.
const FLOW: Domain[] = ["Strategic Thinking", "Relationship Building", "Influencing", "Executing"];

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const domainKey = (a: Domain, b: Domain) => [a, b].sort().join("+");
const withWho = (use: string, who: string) => use.replace("{who}", who);
const dropCan = (risk: string) => (/^can't\b/.test(risk) ? risk : risk.replace(/^can /, ""));

/** The two themes in a natural working order: by domain flow, then name. */
function ordered(a: string, b: string): [string, string] {
  const fa = FLOW.indexOf(THEME_DOMAIN[a] as Domain);
  const fb = FLOW.indexOf(THEME_DOMAIN[b] as Domain);
  return fa !== fb ? (fa < fb ? [a, b] : [b, a]) : a.localeCompare(b) <= 0 ? [a, b] : [b, a];
}

/** How two of one person's themes work together, for any pair. The same either way round. */
export function synergyOf(a: string, b: string): { best: string; watch: string; use: string; curated: boolean } {
  const fa = THEME_FRAGMENTS[a];
  const fb = THEME_FRAGMENTS[b];
  const da = THEME_DOMAIN[a] as Domain | undefined;
  const db = THEME_DOMAIN[b] as Domain | undefined;
  if (!fa || !fb || !da || !db || a === b) {
    return { best: "Two strengths that can reinforce each other.", watch: "Notice when one crowds out the other.", use: "Ask them which of the two they lean on first.", curated: false };
  }
  const [x, y] = ordered(a, b);
  const fx = THEME_FRAGMENTS[x]!;
  const fy = THEME_FRAGMENTS[y]!;
  const use = `${cap(withWho(fx.use, "them"))}, then ${withWho(fy.use, "them")}.`;
  const c = CURATED[key(a, b)];
  if (c) return { ...c, use, curated: true };
  const dp = DOMAIN_PAIR[domainKey(da, db)]!;
  return {
    best: `${cap(fx.brings)}, with ${fy.brings}. ${dp.best}`,
    watch: `Under pressure they ${fx.risk} and ${dropCan(fy.risk)}.`,
    use,
    curated: false,
  };
}

/** Someone's top themes on file, up to five, from their top 10. */
const topFive = (p: Person) => p.themes.filter((t) => t.rank <= 10).slice(0, 5);

const pairScore = (aRank: number, bRank: number, curated: boolean) => weight(aRank) + weight(bRank) + (curated ? 1 : 0);

/** Every pair among someone's top five themes on file, strongest first. */
export function allSynergies(p: Person): Synergy[] {
  const top = topFive(p);
  const out: Synergy[] = [];
  for (let i = 0; i < top.length; i++)
    for (let j = i + 1; j < top.length; j++) {
      const x = top[i]!;
      const y = top[j]!;
      const s = synergyOf(x.theme, y.theme);
      out.push({ a: x.theme, b: y.theme, aRank: x.rank, bRank: y.rank, ...s, score: pairScore(x.rank, y.rank, s.curated) });
    }
  return out.sort((m, n) => n.score - m.score || m.aRank - n.aRank || m.bRank - n.bRank);
}

/** Someone's strongest synergies (three by default). */
export function synergies(p: Person, max = 3): Synergy[] {
  return allSynergies(p).slice(0, max);
}

/* ---------- Combos: synergies between two crawlers ---------- */

export interface Combo {
  /** The crawler the combo is read for. */
  person: string;
  partner: string;
  theirs: { theme: string; rank: number };
  partners: { theme: string; rank: number };
  best: string;
  watch: string;
  use: string;
  score: number;
}

/** The best way two crawlers' strengths combine: one top theme each, different themes. */
export function comboOf(p: Person, q: Person): Combo | null {
  let best: Combo | null = null;
  for (const x of topFive(p))
    for (const y of topFive(q)) {
      if (x.theme === y.theme) continue;
      const dx = THEME_DOMAIN[x.theme] as Domain | undefined;
      const dy = THEME_DOMAIN[y.theme] as Domain | undefined;
      const fx = THEME_FRAGMENTS[x.theme];
      const fy = THEME_FRAGMENTS[y.theme];
      if (!dx || !dy || !fx || !fy) continue;
      const curated = !!CURATED[key(x.theme, y.theme)];
      // Different domains cover more ground, so they score a little higher.
      const score = weight(x.rank) + weight(y.rank) + (dx !== dy ? 1 : 0) + (curated ? 1 : 0);
      if (best && score <= best.score) continue;
      const pFirst = FLOW.indexOf(dx) < FLOW.indexOf(dy) || (dx === dy && p.name.localeCompare(q.name) <= 0);
      const [n1, f1, n2, f2] = pFirst ? [firstName(p.name), fx, firstName(q.name), fy] : [firstName(q.name), fy, firstName(p.name), fx];
      best = {
        person: p.name,
        partner: q.name,
        theirs: { theme: x.theme, rank: x.rank },
        partners: { theme: y.theme, rank: y.rank },
        best: `${n1} brings ${f1.brings}; ${n2} brings ${f2.brings}. ${TOGETHER[domainKey(dx, dy)]!}`,
        watch: `${n1} ${f1.risk}, and ${n2} ${f2.risk}.`,
        use: `${cap(withWho(f1.use, n1))}, then ${withWho(f2.use, n2)}.`,
        score,
      };
    }
  return best;
}

/** The crawlers whose strengths combine best with this one's, strongest first. */
export function combosFor(p: Person, party: Person[], max = 3): Combo[] {
  return party
    .filter((q) => q.name !== p.name)
    .map((q) => comboOf(p, q))
    .filter((c): c is Combo => !!c)
    .sort((a, b) => b.score - a.score || a.partner.localeCompare(b.partner))
    .slice(0, max);
}

/** The party's strongest combos, with no crawler in more than two. */
export function partyCombos(party: Person[], max = 3): Combo[] {
  const all: Combo[] = [];
  for (let i = 0; i < party.length; i++)
    for (let j = i + 1; j < party.length; j++) {
      const c = comboOf(party[i]!, party[j]!);
      if (c) all.push(c);
    }
  all.sort((a, b) => b.score - a.score || a.person.localeCompare(b.person) || a.partner.localeCompare(b.partner));
  const uses = new Map<string, number>();
  const out: Combo[] = [];
  for (const c of all) {
    if ((uses.get(c.person) ?? 0) >= 2 || (uses.get(c.partner) ?? 0) >= 2) continue;
    out.push(c);
    uses.set(c.person, (uses.get(c.person) ?? 0) + 1);
    uses.set(c.partner, (uses.get(c.partner) ?? 0) + 1);
    if (out.length === max) break;
  }
  return out;
}

/** The synergy most crawlers share as their strongest, if two or more do. */
export function sharedSynergy(party: Person[]): { a: string; b: string; names: string[] } | null {
  const by = new Map<string, { a: string; b: string; names: string[] }>();
  for (const p of party) {
    const s = synergies(p, 1)[0];
    if (!s) continue;
    const k = key(s.a, s.b);
    const e = by.get(k) ?? { a: [s.a, s.b].sort()[0]!, b: [s.a, s.b].sort()[1]!, names: [] };
    e.names.push(p.name);
    by.set(k, e);
  }
  const top = [...by.values()].sort((x, y) => y.names.length - x.names.length || x.a.localeCompare(y.a))[0];
  return top && top.names.length >= 2 ? top : null;
}

/** All curated pairs, for checks. */
export const CURATED_PAIRS = Object.keys(CURATED);
