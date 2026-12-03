// Replaces the last hard-coded hover tints with the surface token and drops
// the light-theme overrides that only existed to undo them.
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
  `.chat-menu-item:hover {\n  background: rgba(255, 255, 255, 0.06);\n  color: var(--text);\n}`,
  `.chat-menu-item:hover {\n  background: var(--surface-2);\n  color: var(--text);\n}`,
);
one(
  "src/styles.css",
  `.network-item:hover {\n  background: rgba(255, 255, 255, 0.05);\n}`,
  `.network-item:hover {\n  background: var(--surface-2);\n}`,
);
one(
  "src/styles.css",
  `.picker-list button:hover {\n  background: rgba(255, 255, 255, 0.05);\n}`,
  `.picker-list button:hover {\n  background: var(--surface-2);\n}`,
);
one(
  "src/appearance.css",
  `[data-theme="light"] .chat-item:hover,\n[data-theme="light"] .picker-list button:hover,\n[data-theme="light"] .network-item:hover,\n[data-theme="light"] .share-option:hover,\n[data-theme="light"] .settings-nav-btn:hover,\n[data-theme="light"] .setting-option:hover,\n[data-theme="light"] .chat-menu-item:hover {\n  background: var(--surface-2);\n}`,
  `[data-theme="light"] .chat-item:hover,\n[data-theme="light"] .share-option:hover,\n[data-theme="light"] .settings-nav-btn:hover,\n[data-theme="light"] .setting-option:hover {\n  background: var(--surface-2);\n}`,
);
one(
  "src/appearance.css",
  `\n[data-theme="light"] .network-item:hover {\n  background: rgba(18, 30, 44, 0.05);\n}\n`,
  "",
);

console.log("tokens applied");
