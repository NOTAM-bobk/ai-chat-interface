import { describe, expect, it } from "vitest";
import type { Chat } from "../types";
import { buildSnippet, matchChats, splitMatches } from "./searchChats";

function chat(id: string, title: string, bodies: string[], updatedAt = 1): Chat {
  return {
    id,
    title,
    createdAt: updatedAt,
    updatedAt,
    messages: bodies.map((content, index) => ({ id: `${id}-${index}`, role: index % 2 === 0 ? "user" : "assistant", content, createdAt: updatedAt })),
  };
}

describe("splitMatches", () => {
  it("highlights every occurrence, case-insensitively", () => {
    expect(splitMatches("React and react and REACT", "react")).toEqual([
      { text: "React", match: true },
      { text: " and ", match: false },
      { text: "react", match: true },
      { text: " and ", match: false },
      { text: "REACT", match: true },
    ]);
  });

  it("returns one plain segment when there is no query or no hit", () => {
    expect(splitMatches("plain", " ")).toEqual([{ text: "plain", match: false }]);
    expect(splitMatches("plain", "zzz")).toEqual([{ text: "plain", match: false }]);
  });
});

describe("buildSnippet", () => {
  it("wraps a long body match in a window with ellipses", () => {
    const body = `${"a".repeat(200)} needle ${"b".repeat(200)}`;
    const snippet = buildSnippet(body, "needle", 20);
    expect(snippet?.[0]).toEqual({ text: "…", match: false });
    expect(snippet?.some((segment) => segment.match && segment.text === "needle")).toBe(true);
    expect(snippet?.[snippet.length - 1]).toEqual({ text: "…", match: false });
  });

  it("collapses whitespace and is null when the text does not match", () => {
    const snippet = buildSnippet("line one\n\n   needle here", "needle");
    expect(snippet?.map((segment) => segment.text).join("")).toBe("line one needle here");
    expect(buildSnippet("nothing", "needle")).toBeNull();
  });
});

describe("matchChats", () => {
  const chats = [
    chat("old", "Weekend plans", ["Let's hike"], 10),
    chat("new", "Deployment notes", ["The rollout was smooth"], 30),
    chat("body", "Random thoughts", ["I should deploy on Friday"], 20),
  ];

  it("finds title matches first, then body matches", () => {
    const matches = matchChats(chats, "deploy");
    expect(matches.map((match) => match.chat.id)).toEqual(["new", "body"]);
    expect(matches[0].snippet).toBeNull();
    expect(matches[1].snippet?.some((segment) => segment.match)).toBe(true);
  });

  it("returns nothing for a blank query or no hit", () => {
    expect(matchChats(chats, "   ")).toEqual([]);
    expect(matchChats(chats, "zzz")).toEqual([]);
  });

  it("highlights the title it matched", () => {
    const [match] = matchChats(chats, "weekend");
    expect(match.title).toEqual([
      { text: "Weekend", match: true },
      { text: " plans", match: false },
    ]);
  });
});
