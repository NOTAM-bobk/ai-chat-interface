import type { Attachment, Chat, Message, PersistedState, Prefs, Settings, SourceRef } from "../types";
import {
  ACCENTS,
  DEFAULT_PREFS,
  DEFAULT_SETTINGS,
  MODELS,
  PERSONALITIES,
  WIDTHS,
  defaultModelForProvider,
  providerForModel,
} from "../types";
import { uid } from "./utils";

export const STORAGE_KEY = "aurora-chat:v3";
export const LEGACY_STORAGE_KEY = "aurora-chat:v2";

function defaultState(): PersistedState {
  return {
    version: 3,
    chats: [],
    activity: [],
    activeId: null,
    prefs: { ...DEFAULT_PREFS },
    settings: { ...DEFAULT_SETTINGS },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeAttachments(value: unknown): Attachment[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const attachments: Attachment[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.name !== "string" || !item.name.trim()) continue;
    const kind = item.kind === "image" ? "image" : item.kind === "text" ? "text" : null;
    if (!kind) continue;

    attachments.push({
      id: typeof item.id === "string" && item.id ? item.id : uid("att"),
      name: item.name.slice(0, 120),
      kind,
      mime: typeof item.mime === "string" ? item.mime.slice(0, 90) : "application/octet-stream",
      size: typeof item.size === "number" && Number.isFinite(item.size) ? item.size : 0,
    });
  }

  return attachments.length > 0 ? attachments.slice(0, 4) : undefined;
}

function sanitizeSources(value: unknown): SourceRef[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const sources: SourceRef[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.title !== "string" || typeof item.url !== "string") continue;
    if (!/^https?:\/\//i.test(item.url)) continue;

    sources.push({ title: item.title.slice(0, 140) || item.url, url: item.url.slice(0, 900) });
  }

  return sources.length > 0 ? sources.slice(0, 6) : undefined;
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
      feedback: item.feedback === "up" || item.feedback === "down" ? item.feedback : undefined,
      attachments: sanitizeAttachments(item.attachments),
      sources: sanitizeSources(item.sources),
      contextFrom: typeof item.contextFrom === "string" && item.contextFrom ? item.contextFrom : undefined,
      contextDropped:
        typeof item.contextDropped === "number" && item.contextDropped > 0
          ? Math.floor(item.contextDropped)
          : undefined,
      // A scheduled retry survives a reload so the countdown can resume.
      retryAt:
        typeof item.retryAt === "number" && item.retryAt > 0 ? Math.floor(item.retryAt) : undefined,
      retryAttempt:
        typeof item.retryAttempt === "number" && item.retryAttempt > 0
          ? Math.floor(item.retryAttempt)
          : undefined,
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
      pinned: item.pinned === true ? true : undefined,
      pinnedAt:
        item.pinned === true && typeof item.pinnedAt === "number" && Number.isFinite(item.pinnedAt)
          ? item.pinnedAt
          : undefined,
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

  let model = DEFAULT_PREFS.model;
  if (typeof value.model === "string" && MODELS.some((option) => option.id === value.model)) {
    model = value.model;
  } else if (typeof value.provider === "string") {
    model = defaultModelForProvider(value.provider as Prefs["provider"]);
  }

  return {
    provider: providerForModel(model),
    model,
    personality: PERSONALITIES.some((option) => option.id === value.personality)
      ? (value.personality as Prefs["personality"])
      : DEFAULT_PREFS.personality,
    webSearch: value.webSearch === true,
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
    notifyReplies: value.notifyReplies !== false,
    computerAccess: value.computerAccess === true,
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

  const current = readJson(STORAGE_KEY);
  const legacy = current === null ? readJson(LEGACY_STORAGE_KEY) : null;
  const source = isRecord(current) ? current : isRecord(legacy) ? legacy : null;
  if (!source) return defaultState();

  const chats = sanitizeChats(source.chats);
  const activeId =
    typeof source.activeId === "string" && chats.some((chat) => chat.id === source.activeId)
      ? source.activeId
      : null;

  const state: PersistedState = {
    version: 3,
    chats,
    activity: sanitizeActivity(source.activity),
    activeId,
    prefs: sanitizePrefs(source.prefs),
    settings: sanitizeSettings(source.settings),
  };

  if (!isRecord(current)) {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      /* nothing to clean up */
    }
    saveState(state);
  }

  return state;
}

export function parseState(raw: string): PersistedState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.chats)) return null;
    const chats = sanitizeChats(parsed.chats);
    if (chats.length === 0) return null;
    const activeId =
      typeof parsed.activeId === "string" && chats.some((chat) => chat.id === parsed.activeId)
        ? parsed.activeId
        : null;

    return {
      version: 3,
      chats,
      activity: sanitizeActivity(parsed.activity),
      activeId,
      prefs: sanitizePrefs(parsed.prefs),
      settings: sanitizeSettings(parsed.settings),
    };
  } catch {
    return null;
  }
}

/** Returns false when the browser refused the write (quota, private mode). */
export function saveState(state: PersistedState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export const storageAvailable = (() => {
  if (typeof window === "undefined") return false;
  try {
    const key = "aurora-chat:probe";
    window.localStorage.setItem(key, "1");
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
})();
