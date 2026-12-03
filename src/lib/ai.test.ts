import { describe, expect, it } from "vitest";
import { splitSseBuffer, textFromSseEvent } from "./ai";

describe("Groq SSE parsing", () => {
  it("reads a content delta", () => {
    expect(textFromSseEvent('data: {"choices":[{"delta":{"content":"Hello"}}]}')).toBe("Hello");
  });

  it("ignores the done marker, empty events and malformed JSON", () => {
    expect(textFromSseEvent("data: [DONE]")).toBe("");
    expect(textFromSseEvent("event: ping")).toBe("");
    expect(textFromSseEvent("data: {oops")).toBe("");
    expect(textFromSseEvent('data: {"choices":[{"delta":{}}]}')).toBe("");
  });

  it("splits complete events from the unfinished tail", () => {
    const { events, rest } = splitSseBuffer('data: a\n\ndata: b\n\ndata: par');
    expect(events).toEqual(["data: a", "data: b"]);
    expect(rest).toBe("data: par");
  });

  it("keeps multi-line data payloads together", () => {
    expect(textFromSseEvent('data: {"choices":\ndata: [{"delta":{"content":"Hi"}}]}')).toBe("Hi");
  });
});
