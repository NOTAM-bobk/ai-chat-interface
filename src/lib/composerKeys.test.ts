import { describe, expect, it } from "vitest";
import { enterInsertsNewline, shouldSendOnEnter } from "./composerKeys";

const base = { key: "Enter", shiftKey: false, isComposing: false, touch: false };

describe("shouldSendOnEnter", () => {
  it("sends on Enter at a physical keyboard", () => {
    expect(shouldSendOnEnter(base)).toBe(true);
  });

  it("never sends on Shift+Enter", () => {
    expect(shouldSendOnEnter({ ...base, shiftKey: true })).toBe(false);
  });

  it("never sends on a touch keyboard", () => {
    expect(shouldSendOnEnter({ ...base, touch: true })).toBe(false);
  });

  it("leaves a composing IME alone", () => {
    expect(shouldSendOnEnter({ ...base, isComposing: true })).toBe(false);
  });

  it("lets the slash menu claim Enter", () => {
    expect(shouldSendOnEnter({ ...base, slashOpen: true })).toBe(false);
  });

  it("ignores other keys", () => {
    expect(shouldSendOnEnter({ ...base, key: "a" })).toBe(false);
  });
});

describe("enterInsertsNewline", () => {
  it("is true for Shift+Enter and touch Enter", () => {
    expect(enterInsertsNewline({ ...base, shiftKey: true })).toBe(true);
    expect(enterInsertsNewline({ ...base, touch: true })).toBe(true);
  });

  it("is false for a plain desktop Enter", () => {
    expect(enterInsertsNewline(base)).toBe(false);
  });
});
