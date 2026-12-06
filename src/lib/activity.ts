import { dayKey } from "./dates";

/**
 * The persisted `activity` list is the record of days a chat was sent. These
 * helpers turn it into what the Settings → General panel shows: a day strip and
 * a current streak, so the tracking never sits unused.
 */
export function normalizeActivity(activity: string[]): string[] {
  return [...new Set(activity)].sort();
}

/** Consecutive days ending today (or yesterday, so a streak survives the night). */
export function streakDays(activity: string[], today = dayKey()): number {
  const days = new Set(normalizeActivity(activity));
  const cursor = new Date(`${today}T00:00:00`);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface ActivityDay {
  key: string;
  label: string;
  active: boolean;
}

/** The last `days` days, oldest first, for the mini bar strip. */
export function recentDays(activity: string[], days = 14, today = dayKey()): ActivityDay[] {
  const active = new Set(normalizeActivity(activity));
  const cursor = new Date(`${today}T00:00:00`);
  cursor.setDate(cursor.getDate() - (days - 1));
  const result: ActivityDay[] = [];
  for (let index = 0; index < days; index += 1) {
    const key = dayKey(cursor);
    result.push({
      key,
      label: cursor.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      active: active.has(key),
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}
