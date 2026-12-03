import { useEffect, useMemo, useState } from "react";
import { computeStreak } from "../lib/dates";
import { FlameIcon } from "./icons";

export function StreakBar({ activity }: { activity: string[] }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const streak = useMemo(() => computeStreak(activity, now), [activity, now]);
  const activityDays = useMemo(() => new Set(activity), [activity]);
  const activeDays = streak.week.filter((day) => activityDays.has(day.key)).length;

  return (
    <div
      className={`streak${streak.current > 0 ? " is-lit" : ""}`}
      title={`Current streak: ${streak.current} ${streak.current === 1 ? "day" : "days"} · Best: ${streak.best}`}
    >
      <span className="sr-only">
        Current streak {streak.current} {streak.current === 1 ? "day" : "days"}. Best {streak.best}. Chat activity on{" "}
        {activeDays} {activeDays === 1 ? "day" : "days"} this week.
      </span>
      <FlameIcon className="flame" />
      <span className="streak-number" aria-hidden="true">
        {streak.current}
      </span>
      <div className="week" aria-hidden="true">
        {streak.week.map((day) => (
          <span key={day.key} className={`day day--${day.state}`} title={day.title}>
            {day.label}
          </span>
        ))}
      </div>
    </div>
  );
}
