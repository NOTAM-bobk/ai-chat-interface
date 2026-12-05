import { describe, expect, it } from "vitest";
import { autoTitle, isGreetingOnly, retitle } from "./useChatStream";

describe("chat titles", () => {
  it("recognises a greeting that says nothing about the subject", () => {
    expect(isGreetingOnly("hi")).toBe(true);
    expect(isGreetingOnly("Hey there!")).toBe(true);
    expect(isGreetingOnly("good morning")).toBe(true);
    expect(isGreetingOnly("hello there, what can you do?")).toBe(false);
  });

  it("keeps a title taken from a real first question", () => {
    const first = "hello there, what can you do?";
    expect(retitle(first, first, "and how do I stop a reply?")).toBe(first);
  });

  it("names the chat from the first real question after a greeting", () => {
    expect(retitle("Hi", "hi", "Plan a weekend in Lisbon")).toBe("Plan a weekend in Lisbon");
  });

  it("does not rename a chat on a later greeting", () => {
    expect(retitle("Plan a weekend in Lisbon", "hi", "thanks")).toBe("Plan a weekend in Lisbon");
  });

  it("builds a short, sentence-case title", () => {
    expect(autoTitle("  can you explain closures in JavaScript please  ")).toBe(
      "Explain closures in JavaScript please",
    );
  });
});
