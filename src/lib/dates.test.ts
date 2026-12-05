import { describe, expect, it } from "vitest";
import type { Chat } from "../types";
import { formatRelativeTime, groupChats, startOfDay } from "./dates";

const now = new Date(2026, 10, 30, 12, 0, 0); // Monday, 30 November 2026 (local time)

function chatAt(id: string, updatedAt: number): Chat {
  return {
    id,
    title: id,
    createdAt: updatedAt,
    updatedAt,
    messages: [{ id: `${id}-m`, role: "user", content: "Hi", createdAt: updatedAt }],
  };
}

describe("dates", () => {
  it("starts the day at local midnight", () => {
    const start = startOfDay(now);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getDate()).toBe(30);
  });

  it("formats recent timestamps relative to now", () => {
    const base = now.getTime();
    expect(formatRelativeTime(base - 10_000, base)).toBe("Just now");
    expect(formatRelativeTime(base - 5 * 60_000, base)).toBe("5m ago");
    expect(formatRelativeTime(base - 3 * 3_600_000, base)).toBe("3h ago");
  });

  it("labels yesterday and older days", () => {
    const base = now.getTime();
    expect(formatRelativeTime(new Date(2026, 10, 29, 9, 0, 0).getTime(), base)).toBe("Yesterday");
    expect(formatRelativeTime(new Date(2026, 10, 26, 9, 0, 0).getTime(), base)).toBe("4d ago");
  });

  it("groups chats by recency and sorts each group newest first", () => {
    const groups = groupChats(
      [
        chatAt("today-older", new Date(2026, 10, 30, 8, 0, 0).getTime()),
        chatAt("today-newer", new Date(2026, 10, 30, 11, 0, 0).getTime()),
        chatAt("yesterday", new Date(2026, 10, 29, 9, 0, 0).getTime()),
        chatAt("week", new Date(2026, 10, 26, 9, 0, 0).getTime()),
        chatAt("older", new Date(2026, 9, 1, 9, 0, 0).getTime()),
      ],
      now,
    );

    expect(groups.map((group) => group.label)).toEqual(["Today", "Yesterday", "Previous 7 days", "Older"]);
    expect(groups[0].chats.map((chat) => chat.id)).toEqual(["today-newer", "today-older"]);
  });

  it("omits empty groups", () => {
    const groups = groupChats([chatAt("only", now.getTime())], now);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Today");
  });
});
