// Restores visible focus rings on the two text fields, lifts the small mono
// labels above AA contrast and removes the dead rules and state left by the
// redesign. Each targeted edit asserts its match.
import { readFileSync, writeFileSync } from "node:fs";

function one(path, from, to) {
  const text = readFileSync(path, "utf8");
  const count = text.split(from).length - 1;
  if (count !== 1) {
    throw new Error(`${path}: expected 1 match, found ${count} for ${JSON.stringify(from.slice(0, 60))}`);
  }
  writeFileSync(path, text.split(from).join(to));
}

one(
  "src/styles.css",
  `.search:focus-within {\n  border-color: var(--line-2);\n}`,
  `.search:focus-within {\n  border-color: var(--accent);\n  box-shadow: 0 0 0 3px var(--accent-soft);\n}`,
);
one(
  "src/styles.css",
  `.composer:focus-within {\n  border-color: rgba(127, 166, 242, 0.45);\n  background: var(--surface-2);\n}`,
  `.composer:focus-within {\n  border-color: var(--accent);\n  background: var(--surface-2);\n  box-shadow: 0 0 0 3px var(--accent-soft);\n}`,
);
one("src/styles.css", `  --muted-2: #737c88;`, `  --muted-2: #808894;`);
one(
  "src/styles.css",
  `\n.chip-icon {\n  width: 14px;\n  height: 14px;\n  opacity: 0.7;\n  stroke-width: 1.5;\n}\n`,
  "",
);
one(
  "src/styles.css",
  `\n.pref-input {\n  width: 100%;\n  height: 34px;\n  margin-top: 8px;\n  padding: 0 11px;\n  border-radius: var(--r-control);\n  border: 1px solid var(--line-2);\n  background: var(--bg);\n  font-size: 13px;\n  outline: 0;\n  transition: border-color 0.14s var(--ease);\n}\n\n.pref-input:focus {\n  border-color: var(--accent);\n}\n\n.pref-input::placeholder {\n  color: var(--muted-2);\n}\n`,
  "",
);
one(
  "src/styles.css",
  `.msg-actions .icon-btn {\n  opacity: 0;\n  transition: opacity 0.12s var(--ease);\n}`,
  `.msg-actions .icon-btn {\n  opacity: 0.55;\n  transition: opacity 0.12s var(--ease);\n}`,
);
one(
  "src/styles.css",
  `.attachment-remove {\n  flex: none;\n  display: inline-grid;\n  place-items: center;\n  width: 20px;\n  height: 20px;`,
  `.attachment-remove {\n  flex: none;\n  display: inline-grid;\n  place-items: center;\n  width: 24px;\n  height: 24px;`,
);
one("src/appearance.css", `  --muted-2: #6b7682;`, `  --muted-2: #626d79;`);
one("index.html", `family=Inter:wght@400;500;600&`, `family=Inter:wght@400;500&`);
one(
  "src/types.ts",
  `  /** Shown in the welcome heading when set. */\n  userName: string;\n`,
  "",
);
one("src/types.ts", `  userName: "",\n`, "");
one(
  "src/lib/storage.ts",
  `    userName: typeof value.userName === "string" ? value.userName.trim().slice(0, 40) : "",\n`,
  "",
);
one("src/lib/storage.test.ts", `        userName: "Ben",\n`, "");

console.log("a11y and cleanup applied");
