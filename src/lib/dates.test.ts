import { describe, expect, it } from "vitest";
import type { Chat } from "../types";
import { computeStreak, dayKey, groupChats } from "./dates";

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

function chat(id: string, daysAgo: number, extra: Partial<Chat> = {}): Chat {
  const updatedAt = startOfDayLocal(daysAgo) + 12 * 3_600_000;
  return { id, title: id, createdAt: updatedAt, updatedAt, messages: [], ...extra };
}

function startOfDayLocal(daysAgo: number): number {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

describe("groupChats", () => {
  it("splits chats into today, yesterday, last week, last month and older months", () => {
    const groups = groupChats(
      [chat("today", 0), chat("yesterday", 1), chat("week", 4), chat("month", 20), chat("old", 95)],
      now,
    );
    expect(groups.map((group) => group.label)).toEqual([
      "Today",
      "Yesterday",
      "Previous 7 days",
      "Previous 30 days",
      expect.stringMatching(/^[A-Z][a-z]+ \d{4}$/),
    ]);
    expect(groups[4].id).toMatch(/^month-/);
    expect(groups.flatMap((group) => group.chats.map((item) => item.id))).toEqual([
      "today",
      "yesterday",
      "week",
      "month",
      "old",
    ]);
  });

  it("puts pinned chats first, in pin order, and never repeats them below", () => {
    const groups = groupChats(
      [
        chat("fresh", 0),
        chat("pin-b", 0, { pinned: true, pinnedAt: 2000 }),
        chat("old-pin", 0, { pinned: true, pinnedAt: 1000 }),
        chat("older", 3),
      ],
      now,
    );
    expect(groups[0].label).toBe("Pinned");
    expect(groups[0].chats.map((item) => item.id)).toEqual(["old-pin", "pin-b"]);
    expect(groups.slice(1).flatMap((group) => group.chats.map((item) => item.id))).toEqual(["fresh", "older"]);
  });

  it("does not let a new message reorder pinned chats", () => {
    const before = groupChats([chat("a", 2, { pinned: true, pinnedAt: 1 }), chat("b", 0, { pinned: true, pinnedAt: 2 })], now);
    const after = groupChats([chat("a", 0, { pinned: true, pinnedAt: 1 }), chat("b", 0, { pinned: true, pinnedAt: 2 })], now);
    expect(before[0].chats.map((item) => item.id)).toEqual(["a", "b"]);
    expect(after[0].chats.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("omits empty groups and handles an empty list", () => {
    expect(groupChats([], now)).toEqual([]);
    expect(groupChats([chat("only", 0)], now).map((group) => group.label)).toEqual(["Today"]);
  });
});
