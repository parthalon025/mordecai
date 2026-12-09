import { create } from "zustand";
import { activeSkin, flourishesOf, fromSkin, skinFlourishes, subscribeSkin, type FlourishLines } from "@/lib/skin";

// The extras switch's easter eggs: one-time achievements and game-guide quips, from
// the Skin's flourishes. Purely for fun; managers can switch it off in the
// footer. Kept in this browser only (nothing is saved to OneDrive).

const FUN_KEY = "mordecai.fun";
const SEEN_KEY = "mordecai.achievements";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in embedded players; fall back to this session only.
  }
}

export interface Banner {
  id: number;
  kind: "achievement" | "quip";
  title: string;
  text: string;
  reward?: string;
}

export interface Achievement {
  title: string;
  text: string;
  reward: string;
}

/** Every achievement, by the id the app awards it under. */
export type AchievementId =
  | "first-crawler"
  | "first-quest"
  | "first-alliance"
  | "first-guild"
  | "first-note"
  | "first-recognition"
  | "first-path"
  | "first-campaign"
  | "full-combo"
  | "loot-goblin"
  | "konami"
  | "nat-20"
  | "nat-1"
  | "annoy-guide"
  | "off-the-map"
  | "first-boss-room"
  | "hive-mind"
  | "full-clear"
  | "called-shot"
  | "counterpunch"
  | "night-shift";

// The flourishes of the Skin in use. A Skin without them leaves these empty.
export const ACHIEVEMENTS: Record<AchievementId, Achievement> = fromSkin(() => skinFlourishes().achievements);

export const QUIPS: string[] = fromSkin(() => skinFlourishes().quips);

/** A light-hearted tabletop class for the domain someone leads with. */
export const DOMAIN_CLASS: Record<string, { cls: string; why: string }> = fromSkin(() => skinFlourishes().classes);

/** A comment for every face of the d20 (index 0 = a roll of 1). */
export const DICE_LINES: string[] = fromSkin(() => skinFlourishes().dice);

let nextId = 1;

interface FunState {
  enabled: boolean;
  banners: Banner[];
  seen: string[];
  setEnabled: (on: boolean) => void;
  dismiss: (id: number) => void;
  /** Shows an achievement the first time only. */
  achieve: (id: AchievementId) => void;
  /** Shows an achievement every time (dice rolls). */
  announce: (a: Achievement) => void;
  quip: (text?: string, title?: string) => void;
}

function push(set: (fn: (s: FunState) => Partial<FunState>) => void, b: Omit<Banner, "id">) {
  const banner = { ...b, id: nextId++ };
  set((s) => ({ banners: [...s.banners.slice(-2), banner] }));
}

/** On only while the switch is on and the Skin has flourishes to show. */
const extras = (switchOn: boolean) => flourishesOf(activeSkin(), switchOn) !== null;

export const useFun = create<FunState>((set, get) => ({
  enabled: extras(read(FUN_KEY) !== "off"),
  banners: [],
  seen: (read(SEEN_KEY) ?? "").split(",").filter(Boolean),
  setEnabled: (on) => {
    write(FUN_KEY, on ? "on" : "off");
    const enabled = extras(on);
    set({ enabled, banners: enabled ? get().banners : [] });
  },
  dismiss: (id) => set((s) => ({ banners: s.banners.filter((b) => b.id !== id) })),
  achieve: (id) => {
    const s = get();
    if (!s.enabled || s.seen.includes(id)) return;
    const seen = [...s.seen, id];
    write(SEEN_KEY, seen.join(","));
    set({ seen });
    const a = ACHIEVEMENTS[id];
    push(set, { kind: "achievement", title: a.title, text: a.text, reward: a.reward });
  },
  announce: (a) => {
    if (!get().enabled) return;
    push(set, { kind: "achievement", title: a.title, text: a.text, reward: a.reward });
  },
  quip: (text, title) => {
    if (!get().enabled) return;
    push(set, { kind: "quip", title: title ?? "Your game guide", text: text ?? QUIPS[Math.floor(Math.random() * QUIPS.length)]! });
  },
}));

// A switch of Skin turns the extras off when the new Skin has no flourishes, and back on (as the
// switch was left) when it has.
subscribeSkin(() => {
  const enabled = extras(read(FUN_KEY) !== "off");
  useFun.setState((s) => ({ enabled, banners: enabled ? s.banners : [] }));
});

/** The Skin's one-off flourish lines while the extras switch is on; null while it's off, or in a Skin without flourishes. */
export function extraLines(): FlourishLines | null {
  return useFun.getState().enabled ? skinFlourishes().lines : null;
}

/** extraLines for a screen, which draws again when the extras switch or the Skin changes. */
export function useExtraLines(): FlourishLines | null {
  const on = useFun((s) => s.enabled);
  return on ? skinFlourishes().lines : null;
}

/** Achievement for a real action, plus the late-night nudge. Safe to call from anywhere. */
export function achieve(id: AchievementId) {
  useFun.getState().achieve(id);
  const h = new Date().getHours();
  if (h >= 22 || h < 5) useFun.getState().achieve("night-shift");
}
