import { create } from "zustand";

// Progressive disclosure: which collapsible sections are open. A section
// starts at its own default (most secondary sections start closed) and then
// remembers what the manager chose, on this device.

const KEY = "mordecai.open";

function load(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : {};
    if (!v || typeof v !== "object") return {};
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, b]) => typeof b === "boolean")) as Record<string, boolean>;
  } catch {
    return {};
  }
}

function save(open: Record<string, boolean>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(open));
  } catch {
    // Storage can be unavailable in embedded players; the choice still holds for this visit.
  }
}

interface DisclosureState {
  open: Record<string, boolean>;
  set: (id: string, open: boolean) => void;
  setMany: (ids: string[], open: boolean) => void;
}

export const useDisclosure = create<DisclosureState>((set, get) => ({
  open: load(),
  set: (id, open) => {
    const next = { ...get().open, [id]: open };
    save(next);
    set({ open: next });
  },
  setMany: (ids, open) => {
    const next = { ...get().open };
    for (const id of ids) next[id] = open;
    save(next);
    set({ open: next });
  },
}));

export function isOpen(id: string, defaultOpen: boolean): boolean {
  const v = useDisclosure.getState().open[id];
  return v === undefined ? defaultOpen : v;
}

/** Open a section (if it's collapsible) and bring it into view: for in-page links. */
export function revealSection(id: string) {
  useDisclosure.getState().set(id, true);
  // Let the section render its content before scrolling to it.
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
}
