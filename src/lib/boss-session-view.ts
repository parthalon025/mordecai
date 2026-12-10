// Boss session view: what the live session page shows at each step, worked out from the
// session, the responses read so far and the group. Pure: the page renders it.
import { whyLines } from "@/lib/boss-why";
import { STEPS, addInject, chooseApproach, counterOptionsFor, debriefWindow, nextStep, raidNext, startCounter, startMerge, windowFor } from "@/lib/boss-session";
import { approachResult, chosenApproach, expectedVoters, points, roomLoadouts, shuffled, type ApproachResult, type Assignment } from "@/lib/boss-engine";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { DOMAINS, THEME_DOMAIN, type Domain } from "@/lib/roster";
import { MERGE, legacyPlan, walk, type RaidTree } from "@/lib/raid-tree";
import { APPROACH_IDS, type ApproachId } from "@/lib/boss-types";
import type { RawResponse, ReactionSet, Room, Session, SessionStatus, VoteWindow } from "@/lib/boss-types";
import { plural, capitalize } from "@/lib/text";
import { activeSkin, labelWord, lowerWord, midWord, productName, termCount } from "@/lib/skin";

/** The window votes go into right now, if a vote is open. */
export function openWindow(s: Session): VoteWindow | undefined {
  return s.status === "vote1" || s.status === "vote2" ? windowFor(s, s.status) : s.status === "panel" ? s.windows.find((x) => x.kind === "panel" && !x.close) : undefined;
}

export interface VoteTally {
  count: number;
  expected: number;
  duplicates: number;
  /** "Vote 1: lock in your loadout", or "" when no vote is open. */
  heading: string;
  /** Loadouts that repeat a strength, as a sentence, or "". */
  duplicatesText: string;
}

export function voteTally(s: Session, display: Assignment, members: string[]): VoteTally {
  const open = openWindow(s);
  const n = open ? s.loadouts.filter((l) => l.window === open.id && !l.flags.panel).length : 0;
  const duplicates = open ? display.flagged.filter((f) => f.window === open.id && f.reason === "duplicate").length : 0;
  return {
    count: n,
    expected: open ? expectedVoters(members, s.loadouts, open.id) : 0,
    duplicates,
    heading: `${s.status === "vote2" ? labelWord("vote2") : s.status === "panel" ? "Panel vote" : labelWord("vote1")}: lock in your ${midWord("loadout")}`,
    duplicatesText:
      duplicates > 0
        ? `${duplicates === 1 ? `One ${midWord("loadout")} picked a strength twice.` : `${termCount(duplicates, "loadout")} picked a strength twice.`} Vote again with three different strengths.`
        : "",
  };
}

export interface RaidState {
  isRaid: boolean;
  isCounter: boolean;
  cur: Session["moves"][number] | undefined;
  /** The room ran as a Raid before, on or before this session's date. */
  rerun: boolean;
  /** The boss's reaction in play during a counter move. */
  reaction: ReactionSet | undefined;
  /** Approach options for the vote that's on: counter options in a counter move. */
  options: Room["approaches"];
}

export function raidState(s: Session, sessions: Session[]): RaidState {
  const plan = legacyPlan(s.room);
  const isRaid = s.room.type === "raid";
  const isCounter = s.currentMove.startsWith("counter");
  const cur = s.moves.find((m) => m.id === s.currentMove);
  const tr = s.tree && isCounter ? s.tree.reactions.find((r) => r.id === cur?.reaction) : undefined;
  const treeReaction = tr && { inject: cur?.version === "heroic" ? tr.heroic : tr.normal, source: tr.source, presses: tr.presses };
  return {
    isRaid,
    isCounter,
    cur,
    rerun: sessions.some((x) => x.roomKey === s.roomKey && x.id !== s.id && x.room.type === "raid" && x.date <= s.date),
    reaction: s.tree ? treeReaction : isCounter && cur?.reaction ? plan?.reactions.find((r) => r.id === cur.reaction)?.[cur.version === "heroic" || cur.set === "dangerous" ? "dangerous" : "likely"] : undefined,
    options: s.tree && isCounter ? counterOptionsFor(s.tree, cur?.reaction) : isCounter && plan ? plan.counterOptions : s.room.approaches,
  };
}

/** Who a Session ran for: a Guild's name, or the whole Party in the Skin's word (whatever word was saved). */
export const groupName = (g: Session["group"]) => (g.key ? g.name : labelWord("party"));
/** Who will play, before a Session is set up: "Contoso account (2)", "the whole party (8)". */
export const whoPlaysLine = (g: Session["group"]) => (g.key ? `${g.name} (${g.members.length})` : `the whole ${midWord("party")} (${g.members.length})`);

/** The Sessions played on a room. */
export const runsOf = (sessions: Session[], roomKey: string) => sessions.filter((s) => s.roomKey === roomKey);

/**
 * A Raids tab row's line under its title: the room's work category, its tree state and its runs, as in
 * "Customer escalation · locked version 2 · run 3×". The tree state is the latest tree version's: "locked version n",
 * or "not locked yet" (also for a Raid with no tree yet). `history` is undefined while the versions load; `failed`
 * when they couldn't be read.
 */
export function raidRowLine(room: Pick<Room, "category">, history: RaidTree[] | undefined, failed: boolean, runs: number): string {
  const latest = history?.at(-1);
  const tree = failed ? `the ${midWord("raid")} tree could not be read` : !history ? `checking the ${midWord("raid")} tree…` : latest?.locked ? `locked version ${latest.version}` : "not locked yet";
  return `${CATEGORY_LABEL[room.category]} · ${tree} · ${runs ? `run ${runs}×` : "not run yet"}`;
}

/** Panel votes so far ("2 panel votes"). */
export const panelVotes = (s: Session) => s.loadouts.filter((l) => l.flags.panel).length;
export const panelVotesText = (n: number) => plural(n, "panel vote");

/** The draft step's checklist and, for Judgment rooms, the panel note. */
export function draftView(s: Session, link: string) {
  const panel = panelVotes(s);
  return {
    checklist: [
      "Presenting mode turns on when you start, so private sections stay hidden on a shared screen.",
      `${termCount(s.group.members.length, "crawler")} in ${groupName(s.group)}. Anyone else who votes counts toward demand only.`,
      `${labelWord("crawler", true)} vote at ${link ? "the link and QR code that show at each vote" : "your vote source (finish setup first)"}.`,
    ],
    canStart: !!link,
    judgment: s.room.referenceType === "judgment",
    panelNote: `Panel: invite 3–5 peer managers or top performers to vote on this room with the same form before your session. Their votes form the Judgment reference, stay out of your ${midWord("party")}'s numbers and stay hidden until the reveal.${
      panel ? ` ${panelVotesText(panel)} so far.` : s.room.reference ? " Without a panel, the room uses Gestalt's approved reference draft." : ""
    }`,
  };
}

/** The scenario's labelled details, empty ones left out. */
export function scenarioRows(r: Room): [string, string][] {
  return (
    [
      ["Who's involved", r.involved],
      ["Stakes and time horizon", r.stakes],
      ["What success looks like", r.success],
      ["Constraints", r.constraints],
    ] as [string, string][]
  ).filter(([, v]) => v);
}

/** Round robin: the why lines from vote 1, no names. */
export function roundRobin(s: Session, responses: RawResponse[]): string[] {
  const w1 = windowFor(s, "vote1");
  if (!w1) return [];
  const refs = s.loadouts.filter((l) => l.window === w1.id && !l.flags.panel).map((l) => l.ref);
  return whyLines(responses, refs);
}

/** The current move's vote 1 refs, Party only (no panel). */
export function vote1Refs(s: Session): string[] {
  const w1 = windowFor(s, "vote1");
  return w1 ? s.loadouts.filter((l) => l.window === w1.id && !l.flags.panel).map((l) => l.ref) : [];
}

/** Round robin in a random speaking order, new on each move (seeded by Session and move so a reload keeps it). No names.
 *  Takes the why view (saved quotes, or reason tags once text is deleted) and orders both. */
export function speakingOrder<T>(s: Session, why: { quotes: string[]; tags: T[] }): { note: string; quotes: string[]; tags: T[] } {
  const seed = `${s.id}:${s.currentMove}`;
  return {
    note: "Speaking order is random for this move. Speak when your line comes up.",
    quotes: shuffled(why.quotes, seed),
    tags: shuffled(why.tags, seed),
  };
}

export interface Vote1Spread {
  votes: number;
  /** Domains with any points, largest share first: "Executing 83%". */
  domains: { domain: Domain; share: number; label: string }[];
  /** The five Themes with the most points: "Achiever (2 picks)". */
  themes: { theme: string; label: string }[];
}

/** Vote 1 spread (C1): every first read at once, before the round robin. Counts only, no names. */
export function vote1Spread(s: Session): Vote1Spread {
  const w1 = windowFor(s, "vote1");
  const ls = w1 ? s.loadouts.filter((l) => l.window === w1.id && !l.flags.panel) : [];
  const pts = points(ls);
  const total = Object.values(pts).reduce((a, b) => a + b, 0);
  const byDomain = DOMAINS.map((d) => ({ domain: d, p: Object.entries(pts).filter(([t]) => THEME_DOMAIN[t] === d).reduce((a, [, v]) => a + v, 0) }));
  return {
    votes: ls.length,
    domains: total
      ? byDomain
          .filter((d) => d.p > 0)
          .sort((a, b) => b.p - a.p)
          .map((d) => ({ domain: d.domain, share: d.p / total, label: `${d.domain} ${Math.round((d.p / total) * 100)}%` }))
      : [],
    themes: Object.entries(pts)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([t]) => {
        const n = ls.filter((l) => l.picks.includes(t)).length;
        return { theme: t, label: `${t} (${plural(n, "pick")})` };
      }),
  };
}

const isRaidReveal = (s: Session) => s.room.type === "raid" && s.status === "revealed" && s.currentMove !== "merge";

/** "What will this test next?": a spoken moment before each reaction, once the move's option is decided. */
export function nextTestMoment(s: Session, next: "reaction" | "turn2" | "merge" | null): { heading: string; prompt: string; domains: Domain[] } | null {
  if (!isRaidReveal(s) || (next !== "reaction" && next !== "turn2")) return null;
  return {
    heading: "What will this test next?",
    prompt: `Before the ${lowerWord("reaction")}, each ${midWord("crawler")} names the domain they expect it to press next, in the speaking order. No votes, no names.`,
    domains: DOMAINS,
  };
}

const MOVE_NAME: Record<string, string> = { action: "the approach", "counter-1": "Turn 1", "counter-2": "Turn 2" };

/** A short spoken debrief after each Raid move (in the Skin's words). */
export function moveDebrief(s: Session): { heading: string; prompts: string[] } | null {
  if (!isRaidReveal(s)) return null;
  return {
    heading: `Debrief: ${MOVE_NAME[s.currentMove] ?? "this move"}`,
    prompts: [`What did this move ask of the ${midWord("party")}?`, "What did we read the same way, and where did our reads differ?", "What will we watch for on the next move?"],
  };
}

export interface NotTakenStep { id: string; heading: string; text: string; options: string[]; position: string; prompt: string }

/** "Paths not taken", walked one branch at a time: each reaction the Party never met and the options it would have had. */
export function notTakenWalk(s: Session): NotTakenStep[] {
  const t = s.tree;
  if (!t) return [];
  const rest = t.reactions.filter((x) => !s.moves.some((m) => m.reaction === x.id));
  return rest.map((x, i) => ({
    id: x.id,
    heading: `Turn ${x.turn} · ${x.source}`,
    text: x.normal,
    options: t.counteractions.filter((c) => c.afterReaction === x.id).map((c) => c.text),
    position: `${activeSkin().labels.branch} ${i + 1} of ${rest.length}`,
    prompt: `What would the ${midWord("party")} have done here, and which strengths would it have called on?`,
  }));
}

export const CONTINGENCY_LABEL = { "speed-up": "Speed up", "slow-down": "Slow down", redirect: "Redirect" } as const;

/** What deleting the session does, by vote source; Forms responses are listed for the manager to delete. */
export function deleteSessionText(s: Session, nums: (string | number)[]): string {
  return s.source === "list"
    ? `Its counted ${midWord("loadout", true)}, totals and shared ${midWord("bestiary")} row are deleted, and its votes are deleted from your SharePoint list.`
    : `Its counted ${midWord("loadout", true)}, totals and shared ${midWord("bestiary")} row are deleted from ${productName()}. ${productName()} can't delete Forms responses, so delete ${nums.length ? `responses ${nums.join(", ")}` : "the matching responses"} in Forms yourself.`;
}

/* ---------- Votes (private) ---------- */

const windowName = (v: VoteWindow) => labelWord(v.kind === "vote1" ? "vote1" : "vote2");

export interface HeldView {
  /** Nothing to show: no held, late or counted responses. */
  empty: boolean;
  windows: { id: string; heading: string; voters: string }[];
  /** Buttons to count a held response in a vote window. */
  targets: { id: string; label: string }[];
  heldHeading: string;
  lateText: string;
}

export function heldView(s: Session, display: Assignment, nameOf: (v: string) => string | undefined): HeldView {
  const votes = s.windows.filter((w) => w.kind !== "panel");
  const late = display.flagged.filter((f) => f.reason !== "duplicate");
  const who = (v: string) => nameOf(v) ?? v;
  return {
    empty: !s.held.length && !late.length && !s.loadouts.length,
    windows: votes.flatMap((w) => {
      const ls = s.loadouts.filter((l) => l.window === w.id);
      if (!ls.length) return [];
      return [
        {
          id: w.id,
          heading: `${windowName(w)}${w.move !== "main" ? ` · ${w.move}` : ""}: ${ls.length}`,
          voters: ls
            .map((l) => `${who(l.voter)}${l.flags.guest ? " (guest)" : ""}${l.flags.manager ? " (you)" : ""}`)
            .sort()
            .join(", "),
        },
      ];
    }),
    targets: votes.map((w) => ({ id: w.id, label: `Count in ${windowName(w).toLowerCase()}${w.move !== "main" ? ` (${w.move})` : ""}` })),
    heldHeading: `Held: outside every vote window (${s.held.length})`,
    lateText: late.length
      ? `${late.length} ${late.length === 1 ? "response was" : "responses were"} sent or changed after the reveal and ${late.length === 1 ? "isn't" : "aren't"} counted.`
      : "",
  };
}

/** Who sent a held response, for its line. */
export function heldVoter(h: RawResponse, nameOf: (v: string) => string | undefined): string {
  return (nameOf(h.voter) ?? h.voter) || "unknown voter";
}

/* ---------- After-action review ---------- */

export const REVIEW_FIELDS: [keyof Session["review"], string][] = [
  ["planned", "What did we plan?"],
  ["happened", "What happened?"],
  ["why", "Why was there a difference?"],
  ["sustain", "What do we keep doing?"],
  ["improve", "What do we change next time?"],
];

/** Raid branches the session never took, as "source: inject". */
export function branchesNotTaken(s: Session): { id: string; text: string }[] {
  if (s.tree) return s.tree.reactions.filter((x) => !s.moves.some((m) => m.reaction === x.id)).map((x) => ({ id: x.id, text: `${x.source}: ${x.normal}` }));
  return (legacyPlan(s.room)?.reactions ?? []).filter((x) => !s.moves.some((m) => m.reaction === x.id)).map((x) => ({ id: x.id, text: `${x.likely.source}: ${x.likely.inject}` }));
}

/* ---------- Raid tree: ties, path, Walk a path ---------- */

/**
 * The shared-screen line at a decision point the Manager decides: a tie, or no leading option at all, which means
 * Vote 2 had no "Most like me" answer. Empty when one option leads. No names, no counts. The no-answers line says
 * "the leader decides" like the tie line, by the owner's choice (#66); rewording the tie line, this line and
 * "Leader's pick" to the glossary is #206.
 */
export function tieLine(result: { leaders: ApproachId[] }): string {
  if (!result.leaders.length) return 'No "Most like me" answers: the leader decides';
  return result.leaders.length > 1 ? "Tie: the leader decides" : "";
}

/** Vote 2 "most like me" counts per option, recorded when the Manager decides (all zero when nobody answered). */
export function tieSplit(result: { counts: Record<ApproachId, { most: number }> }): Partial<Record<ApproachId, number>> {
  return Object.fromEntries(APPROACH_IDS.map((id) => [id, result.counts[id].most]));
}

export interface PathNode {
  id: string;
  kind: "approach" | "reaction" | "counteraction" | "merge";
  /** 0 approaches, 1 Turn 1 reactions, 2 Turn 1 options, 3 Turn 2 reactions, 4 Turn 2 options, 5 the Merge. */
  column: number;
  /** The card this one follows. */
  after: string;
  text: string;
  lit: boolean;
}

/** The played tree's column headings, the last in the Skin's word. */
export const pathColumns = () => ["Approaches", "Turn 1 reactions", "Turn 1 options", "Turn 2 reactions", "Turn 2 options", labelWord("merge")];

/** Every card in the played tree, the path the Party took lit and the rest faint. Null without a tree. */
export function pathMap(s: Session): { label: string; nodes: PathNode[]; litCount: number } | null {
  const t = s.tree;
  if (!t) return null;
  const action = s.moves.find((m) => m.id === "action");
  const c1 = s.moves.find((m) => m.id === "counter-1")?.counteraction;
  const c2 = s.moves.find((m) => m.id === "counter-2")?.counteraction;
  const lit = new Set<string>(action?.chosen ? walk(t, { approach: action.chosen, counter1: c1, counter2: c2 }).map((x) => ("id" in x ? x.id : MERGE)) : []);
  if (s.moves.some((m) => m.type === "merge")) lit.add(MERGE);
  const nodes: PathNode[] = [
    ...t.approaches.map((a) => ({ id: a.id, kind: "approach" as const, column: 0, after: "", text: a.text })),
    ...t.reactions.map((r) => ({ id: r.id, kind: "reaction" as const, column: r.turn === 1 ? 1 : 3, after: "", text: r.normal })),
    ...t.counteractions.map((c) => ({ id: c.id, kind: "counteraction" as const, column: c.turn === 1 ? 2 : 4, after: c.afterReaction, text: c.text })),
    { id: MERGE, kind: "merge" as const, column: 5, after: "", text: t.merge.text },
  ].map((n) => ({ ...n, lit: lit.has(n.id) }));
  return { label: `The path the ${midWord("party")} took`, nodes, litCount: nodes.filter((n) => n.lit).length };
}

export interface WalkPreviewStep { id: string; label: string; text: string }

/** Walk a path (private): the steps a set of choices plays, counteraction options picked by letter A–D. */
export function walkPreview(tree: RaidTree, choice: { approach: ApproachId; counter1?: string; counter2?: string }, rerun: boolean): WalkPreviewStep[] {
  const byLetter = (after: string | undefined, letter: string | undefined) =>
    letter ? tree.counteractions.filter((c) => c.afterReaction === after)[APPROACH_IDS.indexOf(letter as ApproachId)]?.id : undefined;
  const first = tree.approaches.find((a) => a.id === choice.approach)?.goesTo;
  const c1 = byLetter(first, choice.counter1);
  const second = tree.counteractions.find((c) => c.id === c1)?.goesTo;
  const steps = walk(tree, { approach: choice.approach, counter1: c1, counter2: byLetter(second, choice.counter2) }, rerun);
  return steps.map((x) => {
    if (x.kind === "approach") return { id: x.id, label: `Approach ${x.id}`, text: x.text };
    if (x.kind === "reaction") return { id: x.id, label: `Turn ${x.turn} reaction (${labelWord(x.version === "heroic" ? "heroic" : "normal")}) · ${x.source}`, text: x.text };
    if (x.kind === "counteraction") {
      const letter = APPROACH_IDS[tree.counteractions.filter((c) => c.afterReaction === tree.counteractions.find((k) => k.id === x.id)?.afterReaction).findIndex((c) => c.id === x.id)];
      return { id: x.id, label: `Turn ${x.turn} option ${letter}`, text: x.text };
    }
    return { id: MERGE, label: `${labelWord("merge")} · ${x.source}`, text: x.text };
  });
}

/* ---------- Session flow: what happens now ---------- */

export interface FlowInput {
  /** Every Session, to tell a rerun (Heroic) from a first run. */
  sessions: Session[];
  /** The current move's approach result (from the reveal). */
  approaches: ApproachResult;
  presenting: boolean;
  /** The reveal countdown has finished. */
  counted: boolean;
  link: string;
  /** Crawlers in the group, for the debrief count. */
  members: number;
}

/** A button that moves the Session on; `next()` is the Session after it. */
export interface FlowAction {
  label: string;
  disabled: boolean;
  next: () => Session;
}

/** The debrief vote after the Merge, once opened. */
export interface DebriefView {
  heading: string;
  /** "3 of 5 debrief answers in". */
  status: string;
  showLink: boolean;
}

export interface SessionFlow {
  step: SessionStatus;
  steps: { id: SessionStatus; label: string; current: boolean; done: boolean }[];
  /** The step clock's label, and where its skip goes. */
  stepLabel: string;
  nextStep: SessionStatus | null;
  clock: boolean;
  /** A live step turns Presenting mode on. */
  presentingOn: boolean;
  /** "Boss Room · Raid · Category · Party". */
  kicker: string;
  raid: RaidState;
  /** The current move's option: the one that leads Vote 2, or the Manager's pick at a tie or with no "Most like me" answers. */
  chosen: ApproachId | null;
  /** The Session with that option recorded. */
  decided: Session;
  /** A clear approach-round winner not yet recorded. */
  autoChoice: ApproachId | null;
  /** The manager picks on the reveal itself (Single rooms only). */
  chooseInReveal: boolean;
  panels: {
    inject: ReactionSet | null;
    injects: string[];
    draft: ReturnType<typeof draftView> | null;
    panelVote: boolean;
    merge: { text: string; debrief: DebriefView | null } | null;
    review: boolean;
    scenario: { big: boolean } | null;
    vote: boolean;
    approachBoard: boolean;
    roundRobin: boolean;
    discussion: boolean;
    reveal: "countdown" | "result" | null;
    moveMoments: { debrief: ReturnType<typeof moveDebrief>; next: ReturnType<typeof nextTestMoment> } | null;
    underPressure: boolean;
    controls: boolean;
    contingency: boolean;
    closed: boolean;
    partyRead: boolean;
    walkPath: boolean;
  };
  actions: {
    advance: { label: string; to: SessionStatus } | null;
    reveal: boolean;
    checkNow: boolean;
    /** The Manager's pick at a revealed Raid move: its shared-screen line, the options offered (the tied ones, or all four with no "Most like me" answers) and the choice. The line is empty, and the page shows no pick, when one option leads or on the Merge. */
    managerPick: { line: string; options: ApproachId[]; pick: (id: ApproachId) => Session } | null;
    releaseReaction: FlowAction | null;
    playTurn2: FlowAction | null;
    merge: FlowAction | null;
    contingency: { id: string; label: string; next: () => Session }[];
    closeSession: boolean;
    matchup: boolean;
    delete: boolean;
  };
  /** Private sections on this screen, in page order. */
  private: string[];
  /** What Presenting mode hides right now. */
  hidden: string[];
}

const advance = (): Partial<Record<SessionStatus, [string, SessionStatus]>> => ({
  read: [`Open ${lowerWord("vote1")}`, "vote1"],
  vote1: [`Close ${lowerWord("vote1")}: round robin`, "roundrobin"],
  roundrobin: ["Discussion", "discussion"],
  discussion: [`Open ${lowerWord("vote2")}`, "vote2"],
});

/** The one place the live session decides what happens now: the page and its parts only draw this. */
export function sessionFlow(s: Session, i: FlowInput): SessionFlow {
  const st = s.status;
  const raid = raidState(s, i.sessions);
  const { isRaid, isCounter, cur, rerun, reaction } = raid;
  const revealed = st === "revealed";
  const curIdx = STEPS.findIndex((x) => x.id === st);
  const plan = legacyPlan(s.room);

  const chosenId = isRaid ? (cur?.chosen ?? null) : s.chosen;
  const raidControls = revealed && isRaid;
  // The one rule for who chooses. At a revealed Raid decision point (any move but the Merge) where Vote 2 had no
  // "Most like me" answer, no option leads: the Manager decides among all four, and the saved choice is the Party's,
  // recorded like a tie's. Anywhere else the engine's tie-break decides (the leading option, or the Manager's pick
  // among the tied ones), so a Single room with no answers closes without a choice.
  const managerDecides = raidControls && s.currentMove !== "merge" && !i.approaches.leaders.length;
  const pick = managerDecides ? { id: chosenId, tie: true } : chosenApproach(i.approaches, chosenId);
  const options = managerDecides ? [...APPROACH_IDS] : i.approaches.leaders;
  const decided = pick.id ? chooseApproach(s, pick.id, pick.tie, pick.tie ? tieSplit(i.approaches) : undefined) : s;
  const after = s.tree ? raidNext(decided) : null;
  const turn2Legacy = (cur?.turn ?? 1) < 2;
  const nextTest = nextTestMoment(decided, s.tree ? after : !isCounter ? "reaction" : turn2Legacy ? "turn2" : "merge");

  const vote2 = revealed && s.settings.approachRound ? approachResult(roomLoadouts(s.loadouts, windowFor(s, "vote2")?.id ?? "", s.settings.excludeManager)) : null;
  const autoChoice = vote2 && vote2.leaders.length === 1 && chosenId !== vote2.leaders[0] ? vote2.leaders[0]! : null;

  const dw = debriefWindow(s);
  const controls = st !== "closed" && st !== "review";
  const contingency = s.tree
    ? s.tree.injects.map((x) => ({ id: x.id, label: capitalize(x.purpose), text: x.text }))
    : (plan?.contingency ?? []).map((c) => ({ id: c.id, label: CONTINGENCY_LABEL[c.kind], text: c.text }));
  const walkPath = isRaid && !!s.tree && st !== "closed" && st !== "review" && st !== "draft";
  const priv = [...(walkPath ? ["Walk a path"] : []), "Who voted and held responses", "Why text and reason tags"];
  const adv = advance()[st];

  let playTurn2: FlowAction | null = null;
  let merge: FlowAction | null = null;
  if (raidControls && isCounter) {
    if (s.tree) {
      const early = after === "turn2";
      if (early) playTurn2 = { label: "Play turn 2", disabled: false, next: () => startCounter(decided, rerun) };
      merge = { label: early ? `End the ${midWord("raid")} early: go to the ${midWord("merge")}` : `Go to the ${lowerWord("merge")} phase`, disabled: !pick.id, next: () => startMerge(decided, early) };
    } else {
      if (turn2Legacy) playTurn2 = { label: "Play turn 2", disabled: !pick.id, next: () => startCounter(decided, true) };
      merge = { label: `Go to the ${lowerWord("merge")} phase`, disabled: false, next: () => startMerge(s, turn2Legacy) };
    }
  }

  return {
    step: st,
    steps: STEPS.map((x, k) => ({ id: x.id, label: x.label, current: x.id === st, done: k < curIdx })),
    stepLabel: STEPS.find((x) => x.id === st)?.label ?? "Step",
    nextStep: nextStep(st),
    clock: s.stepSeconds > 0 && !!s.stepAt && st !== "closed",
    presentingOn: st !== "closed" && st !== "draft" && st !== "panel",
    kicker: `${labelWord("bossRoom")}${isRaid ? ` · ${labelWord("raid")}` : ""} · ${CATEGORY_LABEL[s.room.category]} · ${groupName(s.group)}`,
    raid,
    chosen: pick.id,
    decided,
    autoChoice,
    chooseInReveal: !isRaid,
    panels: {
      inject: isRaid && isCounter && reaction && !revealed ? reaction : null,
      injects: isRaid ? (cur?.injects ?? []) : [],
      draft: st === "draft" ? draftView(s, i.link) : null,
      panelVote: st === "panel",
      merge:
        st === "merge"
          ? {
              text: s.tree?.merge.text ?? plan?.merge ?? "",
              debrief: dw ? { heading: `Debrief vote${dw.close ? " (closed)" : ""}`, status: `${s.debrief?.length ?? 0} of ${i.members} debrief answers in`, showLink: !!i.link && !dw.close } : null,
            }
          : null,
      review: st === "review",
      scenario: st === "read" || st === "roundrobin" || st === "discussion" ? { big: st === "read" } : null,
      vote: st === "vote1" || st === "vote2",
      approachBoard: (st === "vote1" || st === "vote2") && s.settings.approachRound && raid.options.length === 4,
      roundRobin: st === "roundrobin",
      discussion: st === "discussion",
      reveal: revealed ? (i.counted ? "result" : "countdown") : null,
      moveMoments: revealed && i.counted && isRaid && s.currentMove !== "merge" ? { debrief: moveDebrief(s), next: pick.id ? nextTest : null } : null,
      underPressure: isRaid && isCounter && revealed && !!reaction,
      controls,
      contingency: controls && isRaid && contingency.length > 0 && st !== "draft",
      closed: st === "closed",
      partyRead: st === "closed",
      walkPath,
    },
    actions: {
      advance: adv ? { label: adv[0], to: adv[1] } : null,
      reveal: st === "vote2",
      checkNow: st === "vote1" || st === "vote2",
      // A line only where there is something to pick from: the Merge has no options, so no no-answers line.
      managerPick: raidControls ? { line: options.length ? tieLine(i.approaches) : "", options, pick: (id) => chooseApproach(s, id, true, tieSplit(i.approaches)) } : null,
      releaseReaction: raidControls && !isCounter ? { label: "Release the reaction", disabled: !pick.id || !(s.tree || plan?.locked), next: () => startCounter(decided, rerun) } : null,
      playTurn2,
      merge,
      contingency: contingency.map((c) => ({ id: c.id, label: c.label, next: () => addInject(s, c.text) })),
      closeSession: revealed && (!isRaid || s.currentMove === "merge"),
      matchup: revealed,
      delete: controls,
    },
    private: priv,
    hidden: i.presenting ? [...priv.slice(0, walkPath ? 1 : 0), ...(revealed ? [`${labelWord("matchup")} (private)`] : []), ...priv.slice(walkPath ? 1 : 0)] : [],
  };
}

/* ---------- Session lists ---------- */

/** Sessions started and not yet closed. */
export const openSessionCount = (sessions: Session[]) => sessions.filter((s) => s.status !== "closed" && s.status !== "draft").length;
/** The list link: a closed Session opens, any other continues. */
export const sessionLinkLabel = (s: Session) => (s.status === "closed" ? "Open" : "Continue");
/** Any Session has been revealed. */
export const anyRevealed = (sessions: Session[]) => sessions.some((s) => s.revealedAt);
