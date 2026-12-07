import type { Labels, Look } from "@/lib/skin";

// The Plain Skin: no game layer. Its words are the plain words (skins/plain-words.ts), its labels
// say what each thing is at work, and its look is light and quiet. It has no flourishes, so the
// Dungeon extras switch has nothing to offer.

export const PLAIN_LABELS: Labels = {
  paths: {
    specialist: { game: "Specialist", plain: "Deepen senior-IC leadership" },
    lead: { game: "Informal leader", plain: "Expand informal leadership" },
    guide: { game: "People manager", plain: "Explore people management" },
    crossroads: { game: "Still deciding", plain: "Still deciding" },
  },
  rapport: {
    natural: { game: "Natural fit", plain: "easy rapport" },
    complement: { game: "Complements", plain: "they bring what you don't" },
    flex: { game: "Adjustment needed", plain: "your styles pull apart" },
  },
  stages: { forming: "Forming", storming: "Storming", norming: "Norming", performing: "Performing" },
  teaming: {
    align: { game: "Align", plain: "Align" },
    act: { game: "Act", plain: "Act" },
    adapt: { game: "Adapt", plain: "Adapt" },
  },
  ruleStack: {
    culture: { game: "Culture", plain: "Culture" },
    values: { game: "Values", plain: "Values" },
  },
  lootKinds: {
    insight: "Insight",
    synergy: "Theme pairing",
    tactic: "Tactic",
    quest: "Growth goal idea",
    alliance: "Partnership idea",
    duel: "1:1 question",
    recognition: "Recognition idea",
  },
  rarities: { legendary: "Several people", gold: "Growth", silver: "This week", bronze: "Good to know" },
  branch: "Branch",
  rarityCount: "{n} for {lower}.",
};

/** Light, the app's own light palette; banners in ordinary type. */
export const PLAIN_LOOK: Look = {
  scheme: "light",
  tokens: {
    background: "oklch(1 0 0)",
    foreground: "oklch(0.145 0 0)",
    card: "oklch(1 0 0)",
    "card-foreground": "oklch(0.145 0 0)",
    popover: "oklch(1 0 0)",
    "popover-foreground": "oklch(0.145 0 0)",
    primary: "oklch(.509 .11 70)",
    "primary-foreground": "oklch(.99 0 0)",
    secondary: "oklch(0.97 0 0)",
    "secondary-foreground": "oklch(0.205 0 0)",
    muted: "oklch(0.97 0 0)",
    "muted-foreground": "oklch(0.53 0 0)",
    accent: "oklch(0.97 0 0)",
    "accent-foreground": "oklch(0.205 0 0)",
    destructive: "oklch(0.577 0.245 27.325)",
    "destructive-foreground": "oklch(0.985 0 0)",
    border: "oklch(0.922 0 0)",
    input: "oklch(0.922 0 0)",
    ring: "oklch(.509 .11 70)",
    "chart-1": "oklch(.509 .11 70)",
    "chart-2": "oklch(0.6 0.1 184.704)",
    "chart-3": "oklch(0.58 0.14 245)",
    "chart-4": "oklch(0.62 0.12 84.429)",
    "chart-5": "oklch(0.6 0.15 0)",
    sidebar: "oklch(0.985 0 0)",
    "sidebar-foreground": "oklch(0.145 0 0)",
    "sidebar-primary": "oklch(.509 .11 70)",
    "sidebar-primary-foreground": "oklch(.99 0 0)",
    "sidebar-accent": "oklch(0.97 0 0)",
    "sidebar-accent-foreground": "oklch(0.205 0 0)",
    "sidebar-border": "oklch(0.922 0 0)",
    "sidebar-ring": "oklch(.509 .11 70)",
  },
  announcer: { font: "sans", caps: false },
  icons: { party: "House", guilds: "Users", crawlers: "User", alliances: "Handshake", tactics: "Target", encounters: "Puzzle" },
};
