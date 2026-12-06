import { describe, expect, it } from "vitest";
import { matchCommands, slashQuery } from "./slash";

describe("slashQuery", () => {
  it("reads a bare command token", () => {
    expect(slashQuery("/")).toBe("");
    expect(slashQuery("/re")).toBe("re");
    expect(slashQuery("/RENAME")).toBe("rename");
  });

  it("ignores prose that merely contains a slash", () => {
    expect(slashQuery("what is /etc/hosts?")).toBeNull();
    expect(slashQuery("/new and then some words")).toBeNull();
    expect(slashQuery("/new\nmore")).toBeNull();
  });
});

describe("matchCommands", () => {
  it("lists every command for a bare slash", () => {
    expect(matchCommands("")).toHaveLength(7);
  });

  it("ranks prefix matches before substring matches", () => {
    const ids = matchCommands("re").map((command) => command.id);
    expect(ids[0]).toBe("rename");
    expect(ids).not.toContain("new");
  });

  it("finds a command by its label", () => {
    expect(matchCommands("theme").map((command) => command.id)).toEqual(["theme"]);
  });

  it("returns nothing for an unknown command", () => {
    expect(matchCommands("zzz")).toEqual([]);
  });
});
