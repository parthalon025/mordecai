import { create } from "zustand";

// Presenting mode: while a manager shares their screen, every section marked
// private shows a placeholder instead of its content. Remembered for this
// browser session only, so a new day starts with it off.

const KEY = "mordecai.presenting";

function initial(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

interface PresentingState {
  on: boolean;
  /** Why it's on: the manager's choice, or a live Boss Room session. */
  reason: "manual" | "session" | "";
  set: (on: boolean, reason?: "manual" | "session") => void;
}

export const usePresenting = create<PresentingState>((set) => ({
  on: initial(),
  reason: initial() ? "manual" : "",
  set: (on, reason = "manual") => {
    try {
      if (on) sessionStorage.setItem(KEY, "1");
      else sessionStorage.removeItem(KEY);
    } catch {
      /* storage can be off; the toggle still works for this page */
    }
    set({ on, reason: on ? reason : "" });
  },
}));

export const HIDDEN_WHILE_PRESENTING = "Hidden while presenting";
