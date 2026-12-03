import { beforeEach, describe, expect, it } from "vitest";
import type { PersistedState } from "../types";
import { DEFAULT_PREFS, DEFAULT_SETTINGS } from "../types";

const memory = new Map<string, string>();
const storage: Storage = {
  get length() {
    return memory.size;
  },
  clear() {
    memory.clear();
  },
  getItem(key: string) {
    return memory.get(key) ?? null;
  },
  key(index: number) {
    return Array.from(memory.keys())[index] ?? null;
  },
  removeItem(key: string) {
    memory.delete(key);
  },
  setItem(key: string, value: string) {
    memory.set(key, value);
  },
};

Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: storage },
});

const { LEGACY_STORAGE_KEY, loadState, saveState, STORAGE_KEY } = await import("./storage");

const now = 1_800_000_000_000;

beforeEach(() => storage.clear());

describe("chat storage", () => {
  it("returns defaults when nothing is stored", () => {
    expect(loadState()).toEqual({
      version: 3,
      chats: [],
      activity: [],
      activeId: null,
      prefs: DEFAULT_PREFS,
      settings: DEFAULT_SETTINGS,
    });
  });

  it("drops empty replies, keeps errors and marks interrupted work as stopped", () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        chats: [
          {
            id: "c1",
            title: "Hello",
            createdAt: now - 10,
            updatedAt: now,
            messages: [
              { id: "u1", role: "user", content: "Hi", createdAt: now - 10 },
              { id: "a1", role: "assistant", content: "", createdAt: now },
              { id: "a2", role: "assistant", content: "", error: "Rate limited.", createdAt: now },
              { id: "a3", role: "assistant", content: "Partial answer", createdAt: now, pending: true },
            ],
          },
        ],
        activity: ["2026-11-30", "2026-11-30", "not-a-day"],
        activeId: "c1",
        prefs: { mode: "Plan", provider: "groq" },
      }),
    );

    const state = loadState();
    expect(state.chats[0].messages).toHaveLength(3);
    expect(state.chats[0].messages[1]).toMatchObject({ content: "", error: "Rate limited." });
    expect(state.chats[0].messages[2]).toMatchObject({ content: "Partial answer", stopped: true });
    expect(state.chats[0].messages[2].pending).toBeUndefined();
    expect(state.activity).toEqual(["2026-11-30"]);
    expect(state.prefs).toEqual({
      mode: "Plan",
      provider: "groq",
      model: "groq:openai/gpt-oss-120b",
      personality: "balanced",
      webSearch: false,
    });
  });

  it("clears a missing active chat and falls back for invalid preferences", () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        chats: [],
        activity: [],
        activeId: "missing-chat",
        prefs: { mode: "Nope", provider: "elsewhere" },
      }),
    );

    const state = loadState();
    expect(state.activeId).toBeNull();
    expect(state.prefs).toEqual(DEFAULT_PREFS);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips a saved conversation", () => {
    const state: PersistedState = {
      version: 3,
      chats: [
        {
          id: "c1",
          title: "A saved chat",
          createdAt: now - 1000,
          updatedAt: now,
          messages: [{ id: "m1", role: "user", content: "Hello", createdAt: now - 1000 }],
        },
      ],
      activity: ["2026-11-30"],
      activeId: "c1",
      prefs: {
        mode: "Plan",
        provider: "groq",
        model: "groq:llama-3.3-70b-versatile",
        personality: "engineer",
        webSearch: true,
      },
      settings: {
        theme: "light",
        accent: "mint",
        width: "wide",
        reduceMotion: true,
        systemPrompt: "Be brief.",
        geminiKey: "AIza-test",
        notifyReplies: true,
        userName: "Ben",
        computerAccess: true,
      },
    };

    saveState(state);
    expect(loadState()).toEqual(state);
  });

  it("migrates v2 chats and removes the old key", () => {
    storage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        chats: [
          {
            id: "old",
            title: "From v2",
            createdAt: now - 500,
            updatedAt: now,
            messages: [{ id: "m1", role: "user", content: "Still here", createdAt: now - 500 }],
          },
        ],
        activity: ["2026-11-29"],
        activeId: "old",
        prefs: { mode: "Mission", modelId: "balanced" },
      }),
    );

    const state = loadState();
    expect(state.chats).toHaveLength(1);
    expect(state.chats[0].title).toBe("From v2");
    expect(state.activeId).toBe("old");
    expect(state.prefs).toEqual({
      mode: "Mission",
      provider: "puter",
      model: "puter:auto",
      personality: "balanced",
      webSearch: false,
    });
    expect(storage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("recovers from malformed storage", () => {
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadState().chats).toEqual([]);
  });
});
