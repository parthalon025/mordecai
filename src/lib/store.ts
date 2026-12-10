import { create } from "zustand";
import type { LootBox } from "@/lib/loot";
import type { UnreachableReason } from "@/lib/agent";

// Global client state shared across routes. Connector data stays in TanStack
// Query; this store holds only the in-app agent conversation, in session
// memory (never persisted).

export interface ChatMessage {
  id: string;
  role: "user" | "agent";
  text: string;
  /** Set on an agent message that reports a failure. */
  error?: boolean;
}

export interface QuestDraft {
  person: string;
  goal: string;
  approach: string;
  leadTheme: string;
  lootId?: string;
  /** The box it came from, so claiming it on save can be announced (none for a Boss Rooms plan). */
  box?: LootBox;
}

interface AppState {
  agentOpen: boolean;
  agentDraft: string;
  messages: ChatMessage[];
  conversationId: string | null;
  /** Why the agent can't be reached from the app, once a call shows it (its harness or environment, or no Copilot Studio connection); null while it can be tried. */
  agentUnreachable: UnreachableReason | null;
  /** The guild being viewed ("" = the whole party). Kept for this browser session. */
  scopeKey: string;
  setScopeKey: (key: string) => void;
  whatsNewOpen: boolean;
  setWhatsNewOpen: (open: boolean) => void;
  /** A quest idea from a loot box, waiting for that crawler's quest form to open. */
  questDraft: QuestDraft | null;
  setQuestDraft: (draft: QuestDraft | null) => void;
  introOpen: boolean;
  /** Set once the walkthrough has been shown (or dismissed) this session. */
  introSeen: boolean;
  setIntroOpen: (open: boolean) => void;
  setAgentUnreachable: (v: UnreachableReason | null) => void;
  openAgent: (draft?: string) => void;
  closeAgent: () => void;
  setAgentOpen: (open: boolean) => void;
  setAgentDraft: (draft: string) => void;
  addMessage: (message: Omit<ChatMessage, "id">) => void;
  setConversationId: (id: string | null) => void;
  resetConversation: () => void;
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const SCOPE_STORAGE = "mordecail.scope";
function readScope(): string {
  try {
    return sessionStorage.getItem(SCOPE_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export const useAppStore = create<AppState>((set) => ({
  scopeKey: readScope(),
  setScopeKey: (key) => {
    try {
      if (key) sessionStorage.setItem(SCOPE_STORAGE, key);
      else sessionStorage.removeItem(SCOPE_STORAGE);
    } catch {
      // Storage can be unavailable in embedded players; the choice still holds in memory.
    }
    set({ scopeKey: key });
  },
  agentOpen: false,
  agentDraft: "",
  messages: [],
  conversationId: null,
  agentUnreachable: null,
  whatsNewOpen: false,
  setWhatsNewOpen: (open) => set({ whatsNewOpen: open }),
  questDraft: null,
  setQuestDraft: (draft) => set({ questDraft: draft }),
  introOpen: false,
  introSeen: false,
  setIntroOpen: (open) => set({ introOpen: open, introSeen: true }),
  setAgentUnreachable: (v) => set({ agentUnreachable: v }),
  openAgent: (draft) => set((s) => ({ agentOpen: true, agentDraft: draft ?? s.agentDraft })),
  closeAgent: () => set({ agentOpen: false }),
  setAgentOpen: (open) => set({ agentOpen: open }),
  setAgentDraft: (draft) => set({ agentDraft: draft }),
  addMessage: (message) => set((s) => ({ messages: [...s.messages, { ...message, id: newId() }] })),
  setConversationId: (id) => set({ conversationId: id }),
  resetConversation: () => set({ messages: [], conversationId: null, agentDraft: "" }),
}));
