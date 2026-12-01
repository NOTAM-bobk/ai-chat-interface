import { describe, expect, it } from "vitest";
import { computeStreak, dayKey } from "./dates";

const now = new Date(2026, 10, 30, 12, 0, 0); // Monday, 30 November 2026 (local time)

function keyOffset(offset: number): string {
  const date = new Date(now);
  date.setDate(now.getDate() + offset);
  return dayKey(date);
}

describe("computeStreak", () => {
  it("counts today's activity as a one-day streak", () => {
    const streak = computeStreak([keyOffset(0)], now);
    expect(streak.current).toBe(1);
    expect(streak.best).toBe(1);
  });

  it("keeps a streak alive when it last ran yesterday", () => {
    const streak = computeStreak([-1, -2, -3].map(keyOffset), now);
    expect(streak.current).toBe(3);
    expect(streak.best).toBe(3);
  });

  it("breaks the current streak after a missed day but remembers the best", () => {
    const streak = computeStreak([-2, -3].map(keyOffset), now);
    expect(streak.current).toBe(0);
    expect(streak.best).toBe(2);
  });

  it("finds the longest run across gaps", () => {
    const streak = computeStreak([-10, -9, -8, -2].map(keyOffset), now);
    expect(streak.current).toBe(0);
    expect(streak.best).toBe(3);
  });

  it("ignores duplicate and malformed days", () => {
    const streak = computeStreak([keyOffset(0), keyOffset(0), "not-a-day"], now);
    expect(streak.current).toBe(1);
    expect(streak.best).toBe(1);
  });

  it("marks this week Monday-first and highlights today", () => {
    const streak = computeStreak([], now);
    expect(streak.week).toHaveLength(7);
    expect(streak.week[0].label).toBe("M");
    expect(streak.week.find((day) => day.state === "today")?.key).toBe(dayKey(now));
  });
});
