export type Role = "user" | "assistant";

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  stopped?: boolean;
  pending?: boolean;
  error?: string;
}

export interface ChatTurn {
  role: Role;
  content: string;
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

export type Provider = "puter" | "groq";

export interface ProviderOption {
  id: Provider;
  name: string;
  summary: string;
}

export const PROVIDERS: ProviderOption[] = [
  { id: "puter", name: "Puter", summary: "Sign in with your Puter account. No API key." },
  { id: "groq", name: "Groq", summary: "Uses the server-side key. Rate limited." },
];

export function providerName(id: Provider): string {
  return PROVIDERS.find((provider) => provider.id === id)?.name ?? "Puter";
}

export interface Prefs {
  mode: Mode;
  provider: Provider;
}

export interface PersistedState {
  version: 4;
  chats: Chat[];
  activeId: string | null;
  prefs: Prefs;
}

export interface Suggestion {
  title: string;
  prompt: string;
  icon: "spark" | "layout" | "bug" | "rocket";
}

export const SUGGESTIONS: Suggestion[] = [
  {
    title: "Design a landing page",
    prompt: "Design a clean, responsive landing page for a small product studio.",
    icon: "layout",
  },
  {
    title: "Explain a codebase",
    prompt: "Explain how a typical React app is structured, and what to look at first.",
    icon: "spark",
  },
  {
    title: "Plan a two-week launch",
    prompt: "Plan a two-week launch for a small product, from build to announcement.",
    icon: "rocket",
  },
  {
    title: "Debug a flaky test",
    prompt: "A React test fails only in CI. How should I debug it?",
    icon: "bug",
  },
];
