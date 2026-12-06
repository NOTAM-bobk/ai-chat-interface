import { describe, expect, it } from "vitest";
import { CONTEXT_MESSAGE_LIMIT, TRIMMED_MARKER, historyChars, selectContext } from "./context";
import type { ChatTurn } from "../types";

function turn(id: string, content: string): ChatTurn {
  return { id, role: "user", content };
}

describe("selectContext", () => {
  it("keeps the whole conversation when it fits", () => {
    const turns = [turn("a", "hello"), turn("b", "there")];
    const selection = selectContext(turns, 100);
    expect(selection.turns).toEqual(turns);
    expect(selection.dropped).toBe(0);
    expect(selection.fromId).toBe("a");
    expect(selection.chars).toBe(10);
  });

  it("drops the oldest turns whole and reports the cut", () => {
    const turns = [turn("a", "x".repeat(40)), turn("b", "y".repeat(40)), turn("c", "z".repeat(40))];
    const selection = selectContext(turns, 90);
    expect(selection.turns.map((item) => item.id)).toEqual(["b", "c"]);
    expect(selection.dropped).toBe(1);
    expect(selection.fromId).toBe("b");
  });

  it("never drops the newest turn, even when it alone blows the budget", () => {
    const turns = [turn("a", "x".repeat(40)), turn("b", "latest")];
    const selection = selectContext(turns, 10);
    expect(selection.turns.map((item) => item.id)).toEqual(["b"]);
    expect(selection.dropped).toBe(1);
  });

  it("caps the number of turns as well as characters", () => {
    const turns = [turn("a", "1"), turn("b", "2"), turn("c", "3")];
    const selection = selectContext(turns, 1000, 2);
    expect(selection.turns.map((item) => item.id)).toEqual(["b", "c"]);
    expect(selection.dropped).toBe(1);
  });

  it("clamps a single oversized message with a visible marker", () => {
    const huge = "q".repeat(CONTEXT_MESSAGE_LIMIT + 500);
    const selection = selectContext([turn("a", huge), turn("b", "reply")]);
    const first = selection.turns[0];
    expect(first.content.length).toBe(CONTEXT_MESSAGE_LIMIT + TRIMMED_MARKER.length);
    expect(first.content.endsWith(TRIMMED_MARKER)).toBe(true);
  });

  it("handles an empty history", () => {
    const selection = selectContext([]);
    expect(selection.turns).toEqual([]);
    expect(selection.dropped).toBe(0);
    expect(selection.fromId).toBeNull();
  });
});

describe("historyChars", () => {
  it("counts every character in the conversation", () => {
    expect(historyChars([{ content: "abc" }, { content: "de" }])).toBe(5);
    expect(historyChars([])).toBe(0);
  });
});
