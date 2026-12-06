/** Arrow-key movement shared by the settings tablist and the menu popovers. */
export type RovingKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

export function nextIndex(
  current: number,
  key: RovingKey,
  count: number,
  orientation: "horizontal" | "vertical" = "horizontal",
): number {
  if (count <= 0) return -1;
  const start = current < 0 ? 0 : current;
  const forward = orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
  const back = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";

  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === forward) return (start + 1) % count;
  if (key === back) return (start - 1 + count) % count;
  return start;
}

export function isRovingKey(key: string, orientation: "horizontal" | "vertical"): key is RovingKey {
  if (key === "Home" || key === "End") return true;
  return orientation === "horizontal"
    ? key === "ArrowLeft" || key === "ArrowRight"
    : key === "ArrowUp" || key === "ArrowDown";
}
