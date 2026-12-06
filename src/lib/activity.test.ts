import { describe, expect, it } from "vitest";
import { recentDays, streakDays } from "./activity";

describe("streakDays", () => {
  it("counts consecutive days including today", () => {
    expect(streakDays(["2026-12-04", "2026-12-05", "2026-12-06"], "2026-12-06")).toBe(3);
  });

  it("keeps a streak alive when today has no message yet", () => {
    expect(streakDays(["2026-12-04", "2026-12-05"], "2026-12-06")).toBe(2);
  });

  it("breaks when neither today nor yesterday has a message", () => {
    expect(streakDays(["2026-12-03"], "2026-12-06")).toBe(0);
  });

  it("ignores duplicates and an empty history", () => {
    expect(streakDays(["2026-12-06", "2026-12-06"], "2026-12-06")).toBe(1);
    expect(streakDays([], "2026-12-06")).toBe(0);
  });
});

describe("recentDays", () => {
  it("returns a fixed window ending today with the active days marked", () => {
    const days = recentDays(["2026-12-01", "2026-12-06"], 7, "2026-12-06");
    expect(days).toHaveLength(7);
    expect(days[0].key).toBe("2026-11-30");
    expect(days[6]).toMatchObject({ key: "2026-12-06", active: true });
    expect(days.filter((day) => day.active)).toHaveLength(2);
  });
});
