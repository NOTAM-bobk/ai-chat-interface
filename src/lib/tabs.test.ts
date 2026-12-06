import { describe, expect, it } from "vitest";
import { isRovingKey, nextIndex } from "./tabs";

describe("nextIndex", () => {
  it("wraps horizontally in both directions", () => {
    expect(nextIndex(0, "ArrowRight", 4)).toBe(1);
    expect(nextIndex(3, "ArrowRight", 4)).toBe(0);
    expect(nextIndex(0, "ArrowLeft", 4)).toBe(3);
  });

  it("uses vertical keys for a vertical list", () => {
    expect(nextIndex(1, "ArrowDown", 4, "vertical")).toBe(2);
    expect(nextIndex(0, "ArrowDown", 4, "horizontal")).toBe(0);
  });

  it("jumps to the ends", () => {
    expect(nextIndex(2, "Home", 4)).toBe(0);
    expect(nextIndex(0, "End", 4)).toBe(3);
  });

  it("is safe with an empty list", () => {
    expect(nextIndex(0, "ArrowRight", 0)).toBe(-1);
  });
});

describe("isRovingKey", () => {
  it("only accepts keys for the list’s orientation", () => {
    expect(isRovingKey("ArrowLeft", "horizontal")).toBe(true);
    expect(isRovingKey("ArrowDown", "horizontal")).toBe(false);
    expect(isRovingKey("ArrowDown", "vertical")).toBe(true);
    expect(isRovingKey("Home", "vertical")).toBe(true);
    expect(isRovingKey("a", "vertical")).toBe(false);
  });
});
