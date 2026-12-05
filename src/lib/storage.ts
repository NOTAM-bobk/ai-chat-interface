import type { Chat, Message, PersistedState, Prefs } from "../types";
import { MODES, PROVIDERS } from "../types";
import { uid } from "./utils";

export const STORAGE_KEY = "aurora-chat:v4";
export const LEGACY_STORAGE_KEYS = ["aurora-chat:v3", "aurora-chat:v2"] as const;

const DEFAULT_PREFS: Prefs = { mode: "Build", provider: "puter" };

function defaultState(): PersistedState {
  return { version: 4, chats: [], activeId: null, prefs: { ...DEFAULT_PREFS } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) return [];
  const messages: Message[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.content !== "string") continue;
    const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : null;
    if (!role) continue;

    const content = item.content;
    const error = typeof item.error === "string" && item.error.trim() ? item.error : undefined;
    if (role === "assistant" && !content.trim() && !error) continue;

    const wasPending = item.pending === true;
    messages.push({
      id: typeof item.id === "string" && item.id ? item.id : uid("msg"),
      role,
      content,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      stopped: item.stopped === true || wasPending ? true : undefined,
      error,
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

function sanitizePrefs(value: unknown): Prefs {
  if (!isRecord(value)) return { ...DEFAULT_PREFS };
  return {
    mode: MODES.includes(value.mode as Prefs["mode"]) ? (value.mode as Prefs["mode"]) : DEFAULT_PREFS.mode,
    provider: PROVIDERS.some((option) => option.id === value.provider)
      ? (value.provider as Prefs["provider"])
      : DEFAULT_PREFS.provider,
  };
}

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export function loadState(): PersistedState {
  if (typeof window === "undefined") return defaultState();

  const stored = readJson(STORAGE_KEY);
  const current = isRecord(stored) ? stored : null;

  let source = current;
  if (!source) {
    for (const key of LEGACY_STORAGE_KEYS) {
      const legacy = readJson(key);
      if (isRecord(legacy)) {
        source = legacy;
        break;
      }
    }
  }
  if (!source) return defaultState();

  const chats = sanitizeChats(source.chats);
  const activeId =
    typeof source.activeId === "string" && chats.some((chat) => chat.id === source.activeId)
      ? source.activeId
      : null;

  const state: PersistedState = {
    version: 4,
    chats,
    activeId,
    prefs: sanitizePrefs(source.prefs),
  };

  if (!current) {
    for (const key of LEGACY_STORAGE_KEYS) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* nothing to clean up */
      }
    }
    saveState(state);
  }

  return state;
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
