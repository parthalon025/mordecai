import { create } from "zustand";
import { usePresenting } from "@/lib/presenting";

// Focus mode: when the manager opens a collapsible section (or selects a
// Boss Rooms or Raid card to edit), the other sections fade and blur slightly
// so the open one stands out. Visual only: nothing becomes inert or hidden
// from screen readers. Focus starts only from a person's own action (a click,
// Enter or a card select), never from sections that are already open when a
// page loads, so stored "open" choices and "Open all" don't fade anything.

export type FocusEvent =
  | { type: "open"; id: string }
  | { type: "close"; id: string }
  | { type: "select"; id: string }
  | { type: "escape" }
  | { type: "show-all" }
  | { type: "navigate" };

export interface FocusState {
  /** The section or card that has focus, or null when everything is sharp. */
  focused: string | null;
}

export const FOCUS_IDLE: FocusState = { focused: null };

/** One focus at a time. Opening or selecting moves it; closing the focused one, Esc, Show all or a new page clears it. */
export function focusReduce(state: FocusState, ev: FocusEvent): FocusState {
  switch (ev.type) {
    case "open":
    case "select":
      return state.focused === ev.id ? state : { focused: ev.id };
    case "close":
      return state.focused === ev.id ? FOCUS_IDLE : state;
    case "escape":
    case "show-all":
    case "navigate":
      return state.focused === null ? state : FOCUS_IDLE;
  }
}

export type FocusLook = "none" | "focused" | "faded";

/** How one section looks. Off when the setting is off, while presenting, or when nothing has focus. */
export function focusLook(state: FocusState, id: string, opts: { enabled: boolean; presenting: boolean }): FocusLook {
  if (!opts.enabled || opts.presenting || state.focused === null) return "none";
  return state.focused === id ? "focused" : "faded";
}

/** The setting as saved with the Party settings: on unless explicitly turned off. */
export function parseFocusSetting(v: unknown): boolean {
  return v !== false;
}

interface FocusModeStore extends FocusState {
  enabled: boolean;
  dispatch: (ev: FocusEvent) => void;
  setEnabled: (on: boolean) => void;
}

export const useFocusMode = create<FocusModeStore>((set, get) => ({
  ...FOCUS_IDLE,
  enabled: true,
  dispatch: (ev) => {
    const next = focusReduce({ focused: get().focused }, ev);
    if (next.focused !== get().focused) set(next);
  },
  setEnabled: (on) => set(on ? { enabled: true } : { enabled: false, focused: null }),
}));

/** True while some section or card has focus and fading applies. */
export function useFocusActive(): boolean {
  const focused = useFocusMode((s) => s.focused);
  const enabled = useFocusMode((s) => s.enabled);
  const presenting = usePresenting((s) => s.on);
  return focusLook({ focused }, "", { enabled, presenting }) !== "none";
}

/**
 * Props for anything that takes part in focus mode: collapsible sections, and
 * Boss Rooms or Raid cards. Spread on the element. A press on a faded element
 * moves the focus to it (the press still goes through to what was pressed),
 * and Esc inside any of them shows everything again.
 */
export function useFocusProps(id: string) {
  const focused = useFocusMode((s) => s.focused);
  const enabled = useFocusMode((s) => s.enabled);
  const dispatch = useFocusMode((s) => s.dispatch);
  const presenting = usePresenting((s) => s.on);
  const look = focusLook({ focused }, id, { enabled, presenting });
  return {
    "data-focus-look": look,
    onPointerDownCapture:
      look === "faded"
        ? (e: { target: EventTarget | null }) => {
            // A press inside the focused card (nested in this section) keeps that focus.
            if (e.target instanceof Element && e.target.closest('[data-focus-look="focused"]')) return;
            dispatch({ type: "select", id });
          }
        : undefined,
    onKeyDown:
      look === "none"
        ? undefined
        : (e: { key: string; defaultPrevented: boolean }) => {
            if (e.key === "Escape" && !e.defaultPrevented) dispatch({ type: "escape" });
          },
  } as const;
}

/**
 * For Boss Rooms and Raid card editors: call `focusCard(id)` when a card is
 * selected for editing and `blurCard(id)` when editing ends, and spread
 * `useFocusProps(id)` on each card.
 */
export const focusCard = (id: string) => useFocusMode.getState().dispatch({ type: "select", id });
export const blurCard = (id: string) => useFocusMode.getState().dispatch({ type: "close", id });
