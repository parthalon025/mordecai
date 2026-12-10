import type { Domain } from "@/lib/roster";
import type { RaidTree } from "@/lib/raid-tree";

// Boss Rooms data shapes. Everything here is structured data only: why text
// from voters is never part of a saved shape (it lives in session memory).

export type ApproachId = "A" | "B" | "C" | "D";
export const APPROACH_IDS: ApproachId[] = ["A", "B", "C", "D"];

export type RoomCategory =
  | "customer-escalation"
  | "renewal-and-growth"
  | "planning-and-priorities"
  | "change-and-adoption"
  | "conflict-and-alignment"
  | "delivery-under-pressure"
  | "people-and-growth"
  | "ethics-and-trust";

export type Pressure = "time" | "ambiguity" | "conflict" | "resources" | "failure" | "opportunity" | "ethics" | "change";

export type RoleId = "customer-success" | "sales" | "engineering" | "operations" | "program" | "people" | "general";

export interface ApproachOption {
  id: ApproachId;
  text: string;
  /** Hidden from voters; used for Raids and the watch-out. */
  domain: Domain;
}

export type ReferenceType = "judgment" | "consensus" | "none";

export interface ReferenceSummary {
  /** Theme → points from the panel (or the approved Gestalt draft). */
  points: Record<string, number>;
  top: { theme: string; reason: string }[];
  phaseNote: string;
  label: "panel" | "gestalt";
}

export interface ReactionSet {
  inject: string;
  /** Where it comes from, for realism: "Email from the CIO", "A call". */
  source: string;
  presses: Domain;
}

export interface Reaction {
  id: string;
  likely: ReactionSet;
  dangerous: ReactionSet;
}

/** A v1.5.0 Raid. Read only: rooms store Raid trees, and a stored plan converts on load (`treesOnLoad` in raid-tree.ts). Sessions started before trees still carry one in their room copy. */
export interface RaidPlan {
  /** Each approach maps onto one reaction (at most three distinct). */
  map: Record<ApproachId, string>;
  reactions: Reaction[];
  /** Approach options for the counteraction vote. */
  counterOptions: ApproachOption[];
  contingency: { id: string; kind: "speed-up" | "slow-down" | "redirect"; text: string }[];
  /** A shared phase every branch merges into. */
  merge: string;
  locked: boolean;
  /** The Raid tree version this plan was read from. */
  treeVersion?: number;
}

export interface Room {
  key: string;
  source: "starter" | "custom" | "gestalt";
  basedOn?: string;
  title: string;
  category: RoomCategory;
  role: RoleId;
  pressures: Pressure[];
  happening: string;
  involved: string;
  stakes: string;
  success: string;
  constraints: string;
  approaches: ApproachOption[];
  type: "single" | "raid";
  referenceType: ReferenceType;
  reference?: ReferenceSummary;
  archived?: boolean;
  /** A Gestalt room review, when one was claimed. */
  review?: { pass: boolean; notes: { rule: string; pass: boolean; note: string }[]; date: string };
  /** The manager confirmed the text names no customer or person. */
  anonymized?: boolean;
  updated: string;
}

/** "debrief": the short vote after the Merge (most useful strength, one thing to change); never a loadout. */
export type WindowKind = "panel" | "vote1" | "vote2" | "debrief";

export interface VoteWindow {
  id: string;
  kind: WindowKind;
  /** "main" for a Single room; a phase id for Raid moves. */
  move: string;
  open: string;
  /** ISO time, or "" while still open. */
  close: string;
}

export type SessionStatus =
  | "draft"
  | "panel"
  | "read"
  | "vote1"
  | "roundrobin"
  | "discussion"
  | "vote2"
  | "revealed"
  | "raid"
  | "merge"
  | "review"
  | "closed";

export interface LoadoutFlags {
  guest: boolean;
  manager: boolean;
  panel: boolean;
  duplicate: boolean;
  late: boolean;
  changed: boolean;
  /** Set by Remove (ADR 0013): the Crawler who cast this vote has left, so it is kept as an anonymous total and its voter is a label for this Session only. Never part of anyone's baseline. */
  left?: boolean;
}

export interface CountedLoadout {
  window: string;
  /** Sign-in address, lowercased. */
  voter: string;
  picks: [string, string, string];
  want: number | null;
  most: ApproachId | null;
  least: ApproachId | null;
  /** Where it came from, so it can be found again (response number, item id or row). */
  ref: string;
  submitted: string;
  flags: LoadoutFlags;
  /** "What will this situation test next?": kept only at the action's vote 1 (C4); absent when not asked. */
  next?: Domain | null;
  /** "How sure are you?" 1–5; absent when not asked. */
  sure?: number | null;
  /** Derived: seconds from the window opening to the vote. */
  seconds?: number;
  /** Derived (vote 2 of a Raid move, once the Party chose): this Crawler's "most like me" was the Party's choice. */
  won?: boolean;
  /** Derived (a counteraction's vote 2): this Crawler's "most like me" uses the domain the reaction pressed. */
  toward?: boolean;
}

/** One Crawler's debrief vote after the Merge. */
export interface DebriefAnswer {
  voter: string;
  useful: string;
  change: string;
  ref: string;
  submitted: string;
}

/** One response, normalized from any vote source. Why text is saved only in Session.whyText. */
export interface RawResponse {
  source: "forms" | "excel" | "list";
  ref: string;
  voter: string;
  submitted: string;
  modified?: string;
  picks: string[];
  why?: string;
  want: number | null;
  most: ApproachId | null;
  least: ApproachId | null;
  /** Optional v1.6.0 answers: absent when the form doesn't ask, null or "" when skipped. */
  next?: Domain | null;
  sure?: number | null;
  useful?: string;
  change?: string;
}

export type Decision = { name: string; role: "lead" | "support" | "stretch"; guide?: string; date: string };
export type Outcome = { id: string; name: string; role: "lead" | "support" | "stretch"; result: "well" | "mixed" | "poor"; date: string; note?: string };

export interface RaidMove {
  /** "action", then "counter-1", "counter-2", "merge". */
  id: string;
  turn: number;
  type: "action" | "counter" | "merge";
  chosen: ApproachId | null;
  tieBreak: boolean;
  reaction?: string;
  /** Sessions saved before v1.6.0: the version played under its old name ("likely" = Normal, "dangerous" = Heroic). Read only. */
  set?: "likely" | "dangerous";
  /** The reaction's version played (Raid tree): Normal on a first run, Heroic on reruns; Turn 2 is always Normal. */
  version?: "normal" | "heroic";
  /** The counteraction option the Party chose (Raid tree ID). */
  counteraction?: string;
  /** Vote 2 "most like me" counts per option when the Manager decided: at a tie, or all zero when Vote 2 had no "Most like me" answer. */
  split?: Partial<Record<ApproachId, number>>;
  injects: string[];
}

export interface Session {
  id: string;
  /** The Raid tree version played (Raids built in the tree builder). */
  treeVersion?: number;
  /** The locked Raid tree version this Session plays, frozen at start. */
  tree?: RaidTree;
  roomKey: string;
  room: Room;
  group: { key: string; name: string; members: string[] };
  date: string;
  settings: { wantToLead: boolean; approachRound: boolean; managerVotes: boolean; excludeManager: boolean };
  windows: VoteWindow[];
  status: SessionStatus;
  approachOrder: ApproachId[];
  domainOrder: Domain[];
  /** The chosen approach for a Single room (Approach round). */
  chosen: ApproachId | null;
  tieBreak: boolean;
  moves: RaidMove[];
  endedEarly: boolean;
  revealedAt: string;
  review: { planned: string; happened: string; why: string; sustain: string; improve: string };
  loadouts: CountedLoadout[];
  /** Responses that fit no window, for the manager to assign or delete. */
  held: RawResponse[];
  /** The debrief vote after the Merge, latest per Crawler. */
  debrief?: DebriefAnswer[];
  /** Response numbers whose voter has left the Party (Remove, ADR 0013): kept as anonymous totals, or dropped (a held response, a debrief answer). A recount never reads them by name again, and deleting the Session still lists them. Numbers only. */
  anonymousRefs?: string[];
  decisions: Decision[];
  outcomes: Outcome[];
  /** Highest response number already read, for the Forms path (or rows read, for Excel). */
  cursor: number;
  /** The cursor when the session started: responses at or below it belong to earlier sessions. */
  startRef: number;
  /** Manager decisions on held or flagged responses: assign to a window, or ignore. */
  overrides: { assign: Record<string, string>; ignore: string[] };
  /** The move being played: "main" for a Single room; "action", "counter-1", "counter-2" or "merge" in a Raid. */
  currentMove: string;
  /** When the current step started, and its clock in seconds (the manager can extend it). */
  stepAt: string;
  stepSeconds: number;
  /** The vote source this session read from. */
  source: "forms" | "excel" | "list";
  /** A shared-Bestiary row was written for this session. */
  sharedRow?: string;
  totalsKey: string;
  /** Why text per response ref, kept privately until the manager deletes it (ADR 0010); read and written only by boss-why. Never in totals, exports other than an opted-in Private one, or Gestalt. */
  whyText?: Record<string, string>;
  /** Reason tags per response ref; kept after the text is deleted. */
  reasons?: Record<string, ReasonEntry>;
}

/** Rule-based reason tags for one why line, and whether it agrees with its picks (null when untagged). */
export interface ReasonEntry {
  tags: string[];
  matches: boolean | null;
}

export interface TotalsRow {
  key: string;
  roomKey: string;
  title: string;
  category: RoomCategory;
  role: RoleId;
  date: string;
  voters: number;
  move: "action" | "counter";
  points: Record<string, number>;
  split: Record<Domain, number>;
  agreement: number | null;
  shift: number | null;
  contested: boolean;
  referenceType: ReferenceType;
}
