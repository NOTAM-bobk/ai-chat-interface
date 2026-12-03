// Keeps the hero chip on one line and gives its icons and the settings
// header's gear an explicit size. Each edit asserts its match.
import { readFileSync, writeFileSync } from "node:fs";

function one(path, from, to) {
  const text = readFileSync(path, "utf8");
  const count = text.split(from).length - 1;
  if (count !== 1) {
    throw new Error(`${path}: expected 1 match, found ${count} for ${JSON.stringify(from.slice(0, 60))}`);
  }
  writeFileSync(path, text.split(from).join(to));
}

const chip = [
  ".chip {",
  "  display: inline-flex;",
  "  flex: none;",
  "  align-items: center;",
  "  gap: 7px;",
  "  height: 28px;",
  "  padding: 0 9px;",
  "  border-radius: 7px;",
  "  border: 1px solid var(--line);",
  "  background: transparent;",
  "  color: var(--text-2);",
  "  font-size: 12.5px;",
  "  font-weight: 500;",
  "  white-space: nowrap;",
  "  transition: border-color 0.14s var(--ease), background 0.14s var(--ease);",
  "}",
  "",
  ".chip:hover {",
  "  border-color: var(--line-2);",
  "  background: var(--surface);",
  "}",
  "",
  ".chip svg {",
  "  flex: none;",
  "  width: 14px;",
  "  height: 14px;",
  "  stroke-width: 1.5;",
  "  opacity: 0.6;",
  "}",
  "",
  ".chip-icon {",
  "  width: 14px;",
  "  height: 14px;",
  "  opacity: 0.7;",
  "  stroke-width: 1.5;",
  "}",
].join("\n");

one(
  "src/styles.css",
  [
    ".chip {",
    "  display: inline-flex;",
    "  align-items: center;",
    "  gap: 7px;",
    "  height: 28px;",
    "  padding: 0 9px;",
    "  border-radius: 7px;",
    "  border: 1px solid var(--line);",
    "  background: transparent;",
    "  color: var(--text-2);",
    "  font-size: 12.5px;",
    "  font-weight: 500;",
    "  transition: border-color 0.14s var(--ease), background 0.14s var(--ease);",
    "}",
    "",
    ".chip:hover {",
    "  border-color: var(--line-2);",
    "  background: var(--surface);",
    "}",
    "",
    ".chip-icon {",
    "  width: 14px;",
    "  height: 14px;",
    "  opacity: 0.7;",
    "  stroke-width: 1.5;",
    "}",
  ].join("\n"),
  chip,
);

one(
  "src/styles.css",
  [
    ".settings-head h2 {",
    "  color: var(--text);",
    "  font-size: 15px;",
    "  font-weight: 500;",
    "}",
  ].join("\n"),
  [
    ".settings-head h2 {",
    "  display: inline-flex;",
    "  align-items: center;",
    "  gap: 8px;",
    "  color: var(--text);",
    "  font-size: 15px;",
    "  font-weight: 500;",
    "}",
    "",
    ".settings-head h2 svg {",
    "  width: 18px;",
    "  height: 18px;",
    "  stroke-width: 1.6;",
    "  color: var(--muted);",
    "}",
  ].join("\n"),
);

console.log("chrome fixed");
