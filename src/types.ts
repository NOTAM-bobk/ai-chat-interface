export type Role = "user" | "assistant";

export interface Attachment {
  id: string;
  name: string;
  kind: "image" | "text";
  mime: string;
  size: number;
  /** Base64 data URL for images. Kept in memory only — never persisted. */
  dataUrl?: string;
  /** Extracted text for documents. Kept in memory only — never persisted. */
  text?: string;
}

export interface SourceRef {
  title: string;
  url: string;
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  stopped?: boolean;
  pending?: boolean;
  error?: string;
  /** Web pages the reply was grounded in. */
  sources?: SourceRef[];
  /** File names attached to a user message. */
  attachments?: Attachment[];
}

export interface ChatTurn {
  role: Role;
  content: string;
  attachments?: Attachment[];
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

export const MODE_HINTS: Record<Mode, string> = {
  Build: "Implementation-first answers with working code.",
  Plan: "Structure, sequencing, trade-offs and risks.",
  Mission: "Run it end to end: goal, steps, checks, done.",
  Skills: "Which capability fits, and how to apply it.",
};

export type Provider = "puter" | "groq" | "gemini";

export interface ModelOption {
  id: string;
  name: string;
  provider: Provider;
  /** The model id sent to the provider. */
  apiName: string;
  detail: string;
  vision?: boolean;
  badge?: string;
}

export const MODELS: ModelOption[] = [
  {
    id: "puter:auto",
    name: "Puter Auto",
    provider: "puter",
    apiName: "",
    detail: "No key needed · sign in once",
    badge: "Default",
  },
  {
    id: "groq:openai/gpt-oss-120b",
    name: "GPT-OSS 120B",
    provider: "groq",
    apiName: "openai/gpt-oss-120b",
    detail: "Groq · fast, strong reasoning",
  },
  {
    id: "groq:llama-3.3-70b-versatile",
    name: "Llama 3.3 70B",
    provider: "groq",
    apiName: "llama-3.3-70b-versatile",
    detail: "Groq · dependable general chat",
  },
  {
    id: "groq:meta-llama/llama-4-maverick-17b-128e-instruct",
    name: "Llama 4 Maverick",
    provider: "groq",
    apiName: "meta-llama/llama-4-maverick-17b-128e-instruct",
    detail: "Groq · can read images",
    vision: true,
  },
  {
    id: "gemini:gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "gemini",
    apiName: "gemini-2.5-flash",
    detail: "Your key · fast, reads images",
    vision: true,
  },
  {
    id: "gemini:gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "gemini",
    apiName: "gemini-2.5-pro",
    detail: "Your key · deepest reasoning",
    vision: true,
  },
];

export const DEFAULT_MODEL_ID = "puter:auto";

export function modelById(id: string): ModelOption {
  return MODELS.find((model) => model.id === id) ?? MODELS[0];
}

export function modelName(id: string): string {
  return modelById(id).name;
}

export function providerForModel(id: string): Provider {
  return modelById(id).provider;
}

export function defaultModelForProvider(provider: Provider): string {
  return (MODELS.find((model) => model.provider === provider) ?? MODELS[0]).id;
}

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

export type Personality = "balanced" | "concise" | "creative" | "tutor" | "engineer" | "coach";

export interface PersonalityOption {
  id: Personality;
  name: string;
  summary: string;
}

export const PERSONALITIES: PersonalityOption[] = [
  { id: "balanced", name: "Balanced", summary: "Clear, complete answers without padding." },
  { id: "concise", name: "Concise", summary: "The shortest correct answer, bullets first." },
  { id: "creative", name: "Creative", summary: "Ideas, voice and range over safe defaults." },
  { id: "tutor", name: "Tutor", summary: "Teach step by step and check understanding." },
  { id: "engineer", name: "Engineer", summary: "Precise, implementation-minded, trade-off aware." },
  { id: "coach", name: "Coach", summary: "Ask the right question, then push to action." },
];

export const DEFAULT_PERSONALITY: Personality = "balanced";

export function personalityById(id: Personality): PersonalityOption {
  return PERSONALITIES.find((personality) => personality.id === id) ?? PERSONALITIES[0];
}

export interface Prefs {
  mode: Mode;
  provider: Provider;
  model: string;
  personality: Personality;
  webSearch: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  mode: "Build",
  provider: "puter",
  model: DEFAULT_MODEL_ID,
  personality: DEFAULT_PERSONALITY,
  webSearch: false,
};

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
  /** Shown in the welcome heading when set. */
  userName: string;
  /** Lets the model run short scripts in the sandbox. */
  computerAccess: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "sand",
  width: "normal",
  reduceMotion: false,
  systemPrompt: "",
  geminiKey: "",
  notifyReplies: true,
  userName: "",
  computerAccess: false,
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
