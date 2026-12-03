import { beforeEach, describe, expect, it } from "vitest";
import type { PersistedState } from "../types";
import { DEFAULT_SETTINGS } from "../types";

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

const { loadState, saveState, STORAGE_KEY } = await import("./storage");

const now = 1_800_000_000_000;

beforeEach(() => storage.clear());

describe("chat storage", () => {
  it("returns defaults when nothing is stored", () => {
    expect(loadState()).toEqual({
      version: 2,
      chats: [],
      activity: [],
      activeId: null,
      prefs: { mode: "Build", modelId: "powerful-high" },
      settings: DEFAULT_SETTINGS,
    });
  });

  it("drops empty assistant messages and marks interrupted replies as stopped", () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        chats: [
          {
            id: "c1",
            title: "Hello",
            createdAt: now - 10,
            updatedAt: now,
            messages: [
              { id: "u1", role: "user", content: "Hi", createdAt: now - 10 },
              { id: "a1", role: "assistant", content: "", createdAt: now },
              { id: "a2", role: "assistant", content: "Partial answer", createdAt: now, pending: true, attempt: 2 },
            ],
          },
        ],
        activity: ["2026-11-30", "2026-11-30", "not-a-day"],
        activeId: "c1",
        prefs: { mode: "Plan", modelId: "balanced" },
      }),
    );

    const state = loadState();
    expect(state.chats[0].messages).toHaveLength(2);
    expect(state.chats[0].messages[1]).toMatchObject({ content: "Partial answer", stopped: true, attempt: 2 });
    expect(state.chats[0].messages[1].pending).toBeUndefined();
    expect(state.activity).toEqual(["2026-11-30"]);
    expect(state.prefs).toEqual({ mode: "Plan", modelId: "balanced" });
  });

  it("clears a missing active chat and falls back for invalid preferences", () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        chats: [],
        activity: [],
        activeId: "missing-chat",
        prefs: { mode: "Nope", modelId: "unknown-model" },
      }),
    );

    const state = loadState();
    expect(state.activeId).toBeNull();
    expect(state.prefs).toEqual({ mode: "Build", modelId: "powerful-high" });
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips a saved conversation", () => {
    const state: PersistedState = {
      version: 2,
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
      prefs: { mode: "Plan", modelId: "balanced" },
      settings: {
        theme: "light",
        accent: "mint",
        width: "wide",
        reduceMotion: true,
        systemPrompt: "Be brief.",
        geminiKey: "AIza-test",
        notifyReplies: true,
      },
    };

    saveState(state);
    expect(loadState()).toEqual(state);
  });

  it("recovers from malformed storage", () => {
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadState().chats).toEqual([]);
  });
});
