import type { Chat, Message, PersistedState, Prefs, Settings } from "../types";
import { ACCENTS, DEFAULT_SETTINGS, MODELS, MODES, WIDTHS } from "../types";
import { uid } from "./utils";

export const STORAGE_KEY = "aurora-chat:v2";

const DEFAULT_PREFS: Prefs = { mode: "Build", modelId: "powerful-high" };

function defaultState(): PersistedState {
  return {
    version: 2,
    chats: [],
    activity: [],
    activeId: null,
    prefs: DEFAULT_PREFS,
    settings: { ...DEFAULT_SETTINGS },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) return [];
  const messages: Message[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : null;
    if (!role || typeof item.content !== "string") continue;
    if (role === "assistant" && !item.content.trim()) continue;
    const wasPending = item.pending === true;
    messages.push({
      id: typeof item.id === "string" && item.id ? item.id : uid("msg"),
      role,
      content: item.content,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      attempt: typeof item.attempt === "number" && item.attempt >= 0 ? item.attempt : undefined,
      stopped: item.stopped === true || wasPending ? true : undefined,
    });
  }
  return messages;
}

function sanitizeChats(value: unknown): Chat[] {
  if (!Array.isArray(value)) return [];
  const chats: Chat[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    const messages = sanitizeMessages(item.messages);
    if (messages.length === 0) continue;
    const createdAt = typeof item.createdAt === "number" ? item.createdAt : messages[0].createdAt;
    chats.push({
      id: item.id,
      title: typeof item.title === "string" && item.title.trim() ? item.title.slice(0, 120) : "Untitled chat",
      createdAt,
      updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : messages[messages.length - 1].createdAt,
      messages,
    });
  }
  return chats.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 300);
}

function sanitizeActivity(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter((item): item is string => typeof item === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item));
  return Array.from(new Set(valid)).sort();
}

function sanitizePrefs(value: unknown): Prefs {
  if (!isRecord(value)) return { ...DEFAULT_PREFS };
  return {
    mode: MODES.includes(value.mode as Prefs["mode"]) ? (value.mode as Prefs["mode"]) : DEFAULT_PREFS.mode,
    modelId: MODELS.some((model) => model.id === value.modelId) ? String(value.modelId) : DEFAULT_PREFS.modelId,
  };
}

function sanitizeSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS };
  return {
    theme: value.theme === "light" ? "light" : "dark",
    accent: ACCENTS.some((accent) => accent.id === value.accent)
      ? (value.accent as Settings["accent"])
      : DEFAULT_SETTINGS.accent,
    width: WIDTHS.some((width) => width.id === value.width)
      ? (value.width as Settings["width"])
      : DEFAULT_SETTINGS.width,
    reduceMotion: value.reduceMotion === true,
    systemPrompt: typeof value.systemPrompt === "string" ? value.systemPrompt.slice(0, 4000) : "",
    geminiKey: typeof value.geminiKey === "string" ? value.geminiKey.trim().slice(0, 300) : "",
    notifyReplies: value.notifyReplies === true,
  };
}

function sanitizeState(parsed: unknown): PersistedState {
  if (!isRecord(parsed)) return defaultState();
  const chats = sanitizeChats(parsed.chats);
  const activeId =
    typeof parsed.activeId === "string" && chats.some((chat) => chat.id === parsed.activeId)
      ? parsed.activeId
      : null;
  return {
    version: 2,
    chats,
    activity: sanitizeActivity(parsed.activity),
    activeId,
    prefs: sanitizePrefs(parsed.prefs),
    settings: sanitizeSettings(parsed.settings),
  };
}

export function loadState(): PersistedState {
  if (typeof window === "undefined") return defaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed: unknown = JSON.parse(raw);
    return sanitizeState(parsed);
  } catch {
    return defaultState();
  }
}

export function parseState(raw: string): PersistedState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.chats)) return null;
    return sanitizeState(parsed);
  } catch {
    return null;
  }
}

export function saveState(state: PersistedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("Could not save chats to local storage", error);
  }
}

export function storageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const probe = `${STORAGE_KEY}:probe`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
