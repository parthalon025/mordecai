import { create } from "zustand";
import type { RawResponse } from "@/lib/boss-types";

// Responses read from the vote source, kept in this browser tab's memory only.
// Why text read live lives here; boss-why decides where any of it may go (ADR 0010).

interface LiveState {
  /** Session id → response ref → response. */
  responses: Record<string, Record<string, RawResponse>>;
  /** Session id → refs known not to exist (gaps). */
  absent: Record<string, Set<string>>;
  /** errors = failed reads in a row (pollDelay backs off on it). */
  status: Record<string, { state: "idle" | "reading" | "error"; message: string; at: number; errors: number }>;
  add: (session: string, rs: RawResponse[]) => void;
  markAbsent: (session: string, refs: string[]) => void;
  setStatus: (session: string, state: "idle" | "reading" | "error", message?: string) => void;
  forget: (session: string) => void;
}

export const useLive = create<LiveState>((set) => ({
  responses: {},
  absent: {},
  status: {},
  add: (session, rs) =>
    set((s) => {
      if (!rs.length) return s;
      const cur = { ...(s.responses[session] ?? {}) };
      for (const r of rs) cur[r.ref] = r;
      return { responses: { ...s.responses, [session]: cur } };
    }),
  markAbsent: (session, refs) =>
    set((s) => {
      const next = new Set(s.absent[session] ?? []);
      refs.forEach((r) => next.add(r));
      return { absent: { ...s.absent, [session]: next } };
    }),
  setStatus: (session, state, message = "") =>
    set((s) => {
      // Errors in a row: "reading" keeps the count, only a good read ("idle") resets it.
      const prev = s.status[session]?.errors ?? 0;
      const errors = state === "error" ? prev + 1 : state === "reading" ? prev : 0;
      return { status: { ...s.status, [session]: { state, message, at: Date.now(), errors } } };
    }),
  forget: (session) =>
    set((s) => {
      const responses = { ...s.responses };
      const absent = { ...s.absent };
      delete responses[session];
      delete absent[session];
      return { responses, absent };
    }),
}));

/** Next poll delay: every few seconds, backing off on errors up to 30 seconds. */
export function pollDelay(errors: number): number {
  return Math.min(30_000, 4_000 * 2 ** Math.min(errors, 3));
}
