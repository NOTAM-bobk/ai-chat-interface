import type { Chat } from "../types";

export function dayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function startOfDay(date = new Date()): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round((startOfDay(new Date(now)).getTime() - startOfDay(new Date(timestamp)).getTime()) / 86_400_000);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function formatFullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const WEEK_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEK_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface WeekDay {
  key: string;
  label: string;
  title: string;
  state: "done" | "today" | "future" | "missed";
}

export interface StreakSummary {
  current: number;
  best: number;
  week: WeekDay[];
}

export function computeStreak(activity: string[], now = new Date()): StreakSummary {
  const days = new Set(activity);
  const today = dayKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = dayKey(yesterdayDate);

  let current = 0;
  if (days.has(today) || days.has(yesterday)) {
    const cursor = new Date(now);
    if (!days.has(today)) cursor.setDate(cursor.getDate() - 1);
    while (days.has(dayKey(cursor))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  const sorted = Array.from(new Set(activity)).sort();
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of sorted) {
    const date = new Date(`${key}T00:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    if (previous) {
      const next = new Date(previous);
      next.setDate(previous.getDate() + 1);
      run = dayKey(next) === key ? run + 1 : 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    previous = date;
  }

  const monday = startOfDay(now);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const todayStart = startOfDay(now).getTime();

  const week: WeekDay[] = WEEK_LABELS.map((label, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = dayKey(date);
    const state: WeekDay["state"] =
      key === today ? "today" : date.getTime() > todayStart ? "future" : days.has(key) ? "done" : "missed";
    return {
      key,
      label,
      title: `${WEEK_NAMES[index]} · ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}${
        state === "done" ? " · chatted" : ""
      }`,
      state,
    };
  });

  return { current, best, week };
}

export interface ChatGroup {
  id: string;
  label: string;
  chats: Chat[];
}

const DAY_MS = 86_400_000;

/**
 * Pinned chats first in a stable order, then today, yesterday, the last week,
 * the last month, and one group per earlier calendar month. Empty groups are
 * dropped so the sidebar never shows a heading with nothing under it.
 */
export function groupChats(chats: Chat[], now = new Date()): ChatGroup[] {
  const todayStart = startOfDay(now).getTime();
  const groups: ChatGroup[] = [];

  const pinned = chats
    .filter((chat) => chat.pinned)
    .sort((a, b) => (a.pinnedAt ?? a.updatedAt) - (b.pinnedAt ?? b.updatedAt));
  if (pinned.length > 0) groups.push({ id: "pinned", label: "Pinned", chats: pinned });

  const buckets = new Map<string, { label: string; chats: Chat[] }>();
  const recent = chats.filter((chat) => !chat.pinned).sort((a, b) => b.updatedAt - a.updatedAt);

  for (const chat of recent) {
    const days = Math.round((todayStart - startOfDay(new Date(chat.updatedAt)).getTime()) / DAY_MS);
    let id: string;
    let label: string;

    if (days <= 0) {
      id = "today";
      label = "Today";
    } else if (days === 1) {
      id = "yesterday";
      label = "Yesterday";
    } else if (days <= 7) {
      id = "last-week";
      label = "Previous 7 days";
    } else if (days <= 30) {
      id = "last-month";
      label = "Previous 30 days";
    } else {
      const date = new Date(chat.updatedAt);
      id = `month-${date.getFullYear()}-${date.getMonth()}`;
      label = date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }

    const bucket = buckets.get(id) ?? { label, chats: [] };
    bucket.chats.push(chat);
    buckets.set(id, bucket);
  }

  for (const [id, bucket] of buckets) {
    groups.push({ id, label: bucket.label, chats: [...bucket.chats].sort((a, b) => b.updatedAt - a.updatedAt) });
  }

  return groups;
}
