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

export type Provider = "puter" | "groq" | "gemini";

export interface ProviderOption {
  id: Provider;
  name: string;
  summary: string;
}

export const PROVIDERS: ProviderOption[] = [
  { id: "puter", name: "Puter", summary: "Sign in with your Puter account. No API key." },
  { id: "groq", name: "Groq", summary: "Uses the server-side key. Rate limited." },
  {
    id: "gemini",
    name: "Gemini",
    summary: "Bring your own Google AI Studio key. It stays in this browser.",
  },
];

export function providerName(id: Provider): string {
  return PROVIDERS.find((provider) => provider.id === id)?.name ?? "Puter";
}

export const GEMINI_MODEL = "gemini-2.5-flash";

export interface Prefs {
  mode: Mode;
  provider: Provider;
}

export type Theme = "dark" | "light";

export type AccentId = "sand" | "violet" | "mint" | "rose" | "sky";

export const ACCENTS: { id: AccentId; name: string }[] = [
  { id: "sand", name: "Sand" },
  { id: "violet", name: "Violet" },
  { id: "mint", name: "Mint" },
  { id: "rose", name: "Rose" },
  { id: "sky", name: "Sky" },
];

export type MessageWidth = "narrow" | "normal" | "wide";

export const WIDTHS: { id: MessageWidth; name: string }[] = [
  { id: "narrow", name: "Narrow" },
  { id: "normal", name: "Normal" },
  { id: "wide", name: "Wide" },
];

export interface Settings {
  theme: Theme;
  accent: AccentId;
  width: MessageWidth;
  reduceMotion: boolean;
  systemPrompt: string;
  geminiKey: string;
  notifyReplies: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "sand",
  width: "normal",
  reduceMotion: false,
  systemPrompt: "",
  geminiKey: "",
  notifyReplies: false,
};

export interface PersistedState {
  version: 3;
  chats: Chat[];
  activity: string[];
  activeId: string | null;
  prefs: Prefs;
  settings: Settings;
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
