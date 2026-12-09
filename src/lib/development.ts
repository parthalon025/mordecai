import { format, isValid, parseISO } from "date-fns";
import { isNotFound, mutateFile, readFile } from "@/lib/drive";
import { namesMatch } from "@/lib/names";
import { parseJsonPayload } from "@/lib/roster";
import { fill } from "@/lib/skin";

// Quests (development plans) live in the same OneDrive folder as Gestalt's
// roster, in their own file, so the agent's roster rewrites never touch them.
const DEV_FOLDER = "/Team Strengths Tracker";
const DEV_FILE = "development-plans.json";
const DEV_PATH = `${DEV_FOLDER}/${DEV_FILE}`;

export type PlanStatus = "not-started" | "in-progress" | "done";

export const PLAN_STATUSES: PlanStatus[] = ["not-started", "in-progress", "done"];

export const STATUS_LABEL: Record<PlanStatus, string> = {
  "not-started": "Not started",
  "in-progress": "In progress",
  done: "Done",
};

// State-tone map: gray inactive, blue active, green done.
export const STATUS_TONE: Record<PlanStatus, string> = {
  "not-started": "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
  "in-progress": "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100",
  done: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100",
};

export const STATUS_DOT: Record<PlanStatus, string> = {
  "not-started": "bg-zinc-500",
  "in-progress": "bg-blue-600",
  done: "bg-green-600",
};

export interface DevelopmentPlan {
  person: string;
  goal: string;
  leadTheme: string;
  approach: string;
  partner: string;
  email: string; // the person's work email, used to send them their summary
  keyResult: string; // the OKR key result this quest supports, or ""
  calendarEventId: string; // Outlook event for the check-in, or ""
  calendarFor: string; // the check-in date that event was created for
  calendarLink: string; // Outlook web link to the event
  checkIn: string; // yyyy-MM-dd, or "" when not scheduled
  status: PlanStatus;
  updatedAt: string; // ISO timestamp
}

interface DevelopmentFile {
  version: 1;
  plans: DevelopmentPlan[];
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function normalizePlan(v: unknown): DevelopmentPlan | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.person !== "string" || !o.person) return null;
  const status = PLAN_STATUSES.includes(o.status as PlanStatus)
    ? (o.status as PlanStatus)
    : "not-started";
  return {
    person: o.person,
    goal: str(o.goal),
    leadTheme: str(o.leadTheme),
    approach: str(o.approach),
    partner: str(o.partner),
    email: str(o.email),
    keyResult: str(o.keyResult),
    calendarEventId: str(o.calendarEventId),
    calendarFor: str(o.calendarFor),
    calendarLink: str(o.calendarLink),
    checkIn: /^\d{4}-\d{2}-\d{2}$/.test(str(o.checkIn)) ? str(o.checkIn) : "",
    status,
    updatedAt: str(o.updatedAt),
  };
}

function parseFile(raw: unknown): DevelopmentPlan[] {
  let obj: Record<string, unknown> | null;
  try {
    obj = parseJsonPayload(raw) as Record<string, unknown> | null;
  } catch (err) {
    console.error("development plans parse failed", (err as Error).message);
    throw new Error(fill("The {Quest:many} file could not be read."));
  }
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.plans)) {
    console.error("development plans file has no plans array", typeof raw);
    throw new Error(fill("The {Quest:many} file is not in the expected format."));
  }
  return obj.plans.map(normalizePlan).filter((p): p is DevelopmentPlan => p !== null);
}

export async function fetchPlans(): Promise<DevelopmentPlan[]> {
  const result = await readFile(DEV_PATH);
  if (!result.success) {
    if (isNotFound(result.error)) return [];
    console.warn("development plans read failed", result.error);
    throw result.error;
  }
  return parseFile(result.data);
}

// Read-modify-write against the latest file so a save never drops plans that
// were written elsewhere since this screen loaded.
export async function savePlan(plan: DevelopmentPlan): Promise<void> {
  await mutateFile(
    DEV_PATH,
    (raw) => {
      const plans = raw === undefined ? [] : parseFile(raw);
      const next: DevelopmentFile = {
        version: 1,
        plans: [...plans.filter((p) => p.person !== plan.person), plan].sort((a, b) =>
          a.person.localeCompare(b.person),
        ),
      };
      return JSON.stringify(next, null, 2);
    },
    { label: "development plans " },
  );
}

/** Every name the Quests file holds: each Quest's person and partner. */
export async function questNames(): Promise<string[]> {
  return (await fetchPlans()).flatMap((p) => [p.person, p.partner]).filter((n) => !!n.trim());
}

/** Remove (ADR 0013): how many Quests are these people's own, and how many others name them as partner. What removeQuestsOf takes. */
export async function questsNaming(names: readonly string[]): Promise<{ quests: number; partnerLinks: number }> {
  const plans = await fetchPlans();
  const is = (n: string) => names.some((x) => namesMatch(x, n));
  return { quests: plans.filter((p) => is(p.person)).length, partnerLinks: plans.filter((p) => !is(p.person) && is(p.partner)).length };
}

/** Remove (ADR 0013): the Quests of these people go, and their name leaves other Quests as partner; those Quests stay. */
export function removeQuestsOf(names: readonly string[]): Promise<void> {
  const leaving = (n: string) => names.some((x) => namesMatch(x, n));
  return mutateFile(
    DEV_PATH,
    (raw) => {
      const plans = raw === undefined ? [] : parseFile(raw);
      const next: DevelopmentFile = { version: 1, plans: plans.filter((p) => !leaving(p.person)).map((p) => (leaving(p.partner) ? { ...p, partner: "" } : p)) };
      return JSON.stringify(next, null, 2);
    },
    { label: "development plans " },
  );
}

export function emptyPlan(person: string): DevelopmentPlan {
  return {
    person,
    goal: "",
    leadTheme: "",
    approach: "",
    partner: "",
    email: "",
    keyResult: "",
    calendarEventId: "",
    calendarFor: "",
    calendarLink: "",
    checkIn: "",
    status: "not-started",
    updatedAt: "",
  };
}

export function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** "Next check-in", "Check-in was due" or "Last check-in", matching the quest's state. */
export function checkInPhrase(plan: DevelopmentPlan): string {
  if (plan.status === "done") return "Last check-in";
  return isOverdue(plan) ? "Check-in was due" : "Next check-in";
}

export function isOverdue(plan: DevelopmentPlan): boolean {
  return plan.status !== "done" && !!plan.checkIn && plan.checkIn < todayIso();
}

// Formats an ISO date or timestamp from the file; returns "" for anything that
// does not parse, so a hand-edited file can never crash a page.
export function formatDate(value: string, pattern: string): string {
  if (!value) return "";
  const d = parseISO(value);
  return isValid(d) ? format(d, pattern) : "";
}
