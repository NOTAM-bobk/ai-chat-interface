export type Role = "user" | "assistant";

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  attempt?: number;
  stopped?: boolean;
  pending?: boolean;
}

export interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}

export type Mode = "Build" | "Plan" | "Mission" | "Skills";

export const MODES: Mode[] = ["Build", "Plan", "Mission", "Skills"];

export const MODE_PLACEHOLDERS: Record<Mode, string> = {
  Build: "Describe what you want to build…",
  Plan: "What should we plan?",
  Mission: "Give me a mission to run…",
  Skills: "What would you like to explore?",
};

export interface ModelOption {
  id: string;
  name: string;
  note: string;
}

export const MODELS: ModelOption[] = [
  { id: "powerful-high", name: "Powerful High", note: "Deepest reasoning, slower" },
  { id: "balanced", name: "Balanced", note: "The everyday default" },
  { id: "fast", name: "Fast", note: "Quick drafts and small edits" },
];

export interface Attachment {
  id: string;
  name: string;
}

export interface Prefs {
  mode: Mode;
  modelId: string;
}

export interface PersistedState {
  version: 2;
  chats: Chat[];
  activity: string[];
  activeId: string | null;
  prefs: Prefs;
}

export interface Suggestion {
  title: string;
  description: string;
  prompt: string;
  icon: "spark" | "layout" | "bug" | "rocket";
}

export const SUGGESTIONS: Suggestion[] = [
  {
    title: "Design a landing page",
    description: "A clean page from a single prompt.",
    prompt: "Design a clean, responsive landing page for a small product studio.",
    icon: "layout",
  },
  {
    title: "Explain a codebase",
    description: "Walk through the structure and the risky parts.",
    prompt: "Explain how a typical React app is structured, and what to look at first.",
    icon: "spark",
  },
  {
    title: "Plan a two-week launch",
    description: "A week-by-week checklist from build to ship.",
    prompt: "Plan a two-week launch for a small product, from build to announcement.",
    icon: "rocket",
  },
  {
    title: "Debug a flaky test",
    description: "Find the cause instead of guessing at it.",
    prompt: "A React test fails only in CI. How should I debug it?",
    icon: "bug",
  },
];
