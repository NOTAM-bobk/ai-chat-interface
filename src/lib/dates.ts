import type { Chat } from "../types";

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
  const days = Math.round(
    (startOfDay(new Date(now)).getTime() - startOfDay(new Date(timestamp)).getTime()) / 86_400_000,
  );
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

export interface ChatGroup {
  label: string;
  chats: Chat[];
}

export function groupChats(chats: Chat[], now = new Date()): ChatGroup[] {
  const todayStart = startOfDay(now).getTime();
  const buckets: Record<string, Chat[]> = { Today: [], Yesterday: [], "Previous 7 days": [], Older: [] };

  for (const chat of chats) {
    const days = Math.round((todayStart - startOfDay(new Date(chat.updatedAt)).getTime()) / 86_400_000);
    if (days <= 0) buckets.Today.push(chat);
    else if (days === 1) buckets.Yesterday.push(chat);
    else if (days < 7) buckets["Previous 7 days"].push(chat);
    else buckets.Older.push(chat);
  }

  return Object.entries(buckets)
    .map(([label, list]) => ({ label, chats: [...list].sort((a, b) => b.updatedAt - a.updatedAt) }))
    .filter((group) => group.chats.length > 0);
}
