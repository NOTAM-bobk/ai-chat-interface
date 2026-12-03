// Removes the four mode presets, the streak, the sidebar footer hints, the
// "Saved on this device" pill and the "Aurora" branding. Every edit is an exact
// string replacement that must match, so this fails loudly instead of guessing.
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";

const edits = new Map();

function edit(path, replacements) {
  if (!edits.has(path)) edits.set(path, []);
  edits.get(path).push(...replacements);
}

function replaceAll(text, from, to, expected) {
  const count = text.split(from).length - 1;
  if (count !== expected) {
    throw new Error(`expected ${expected} × ${JSON.stringify(from.slice(0, 80))}, found ${count}`);
  }
  return text.split(from).join(to);
}

const one = (from, to) => ({ from, to, expected: 1 });

edit("src/types.ts", [
  one(
    `export type Mode = "Build" | "Plan" | "Mission" | "Skills";

export const MODES: Mode[] = ["Build", "Plan", "Mission", "Skills"];

export const MODE_PLACEHOLDERS: Record<Mode, string> = {
  Build: "Describe what you want to build…",
  Plan: "What should we plan?",
  Mission: "Give me a mission to run…",
  Skills: "What would you like to explore?",
};

export const MODE_HINTS: Record<Mode, string> = {
  Build: "Implementation-first answers with working code.",
  Plan: "Structure, sequencing, trade-offs and risks.",
  Mission: "Run it end to end: goal, steps, checks, done.",
  Skills: "Which capability fits, and how to apply it.",
};

`,
    "",
  ),
  one(`export interface Prefs {\n  mode: Mode;\n  provider: Provider;`, `export interface Prefs {\n  provider: Provider;`),
  one(`export const DEFAULT_PREFS: Prefs = {\n  mode: "Build",\n  provider: "puter",`, `export const DEFAULT_PREFS: Prefs = {\n  provider: "puter",`),
]);

edit("src/lib/storage.ts", [
  one(`  DEFAULT_SETTINGS,\n  MODES,\n  MODELS,`, `  DEFAULT_SETTINGS,\n  MODELS,`),
  one(
    `  return {\n    mode: MODES.includes(value.mode as Prefs["mode"]) ? (value.mode as Prefs["mode"]) : DEFAULT_PREFS.mode,\n`,
    `  return {\n`,
  ),
]);

edit("src/lib/ai.ts", [
  one(`import type { Attachment, ChatTurn, Mode, Personality, SourceRef } from "../types";`, `import type { Attachment, ChatTurn, Personality, SourceRef } from "../types";`),
  one(
    `/** The house style Aurora answers in, before mode or personality shape it. */`,
    `/** The house style the assistant answers in, before personality shapes it. */`,
  ),
  one(
    `    "You are Aurora, a careful, high-capability AI assistant running inside a small chat app.",`,
    `    "You are a careful, high-capability AI assistant running inside a small chat app.",`,
  ),
  one(
    `const MODE_SYSTEM: Record<Mode, string> = {
  Build:
    "Current mode — Build: give the concrete implementation. Working code, exact commands, real file paths, and the next action to take. Prefer a runnable answer over a survey of options.",
  Plan:
    "Current mode — Plan: focus on structure, sequencing, trade-offs and risks. Every step should be actionable and ordered, with what to do first and what could go wrong.",
  Mission:
    "Current mode — Mission: behave like an autonomous operator. State the goal, the steps, the verification, and what 'done' looks like. Do not stop at analysis when the work can be executed.",
  Skills:
    "Current mode — Skills: identify which capability, tool or technique fits the task, explain why, and show exactly how to apply it to reach the outcome.",
};

`,
    "",
  ),
  one(`export interface PromptOptions {\n  mode: Mode;\n  personality: Personality;`, `export interface PromptOptions {\n  personality: Personality;`),
  one(`export function systemPrompt({\n  mode,\n  personality,`, `export function systemPrompt({\n  personality,`),
  one(
    `  const parts = [baseSystem(), MODE_SYSTEM[mode], PERSONALITY_SYSTEM[personality]];`,
    `  const parts = [baseSystem(), PERSONALITY_SYSTEM[personality]];`,
  ),
  one(`  messages: ChatTurn[];\n  mode: Mode;\n  personality: Personality;`, `  messages: ChatTurn[];\n  personality: Personality;`),
]);

edit("src/hooks/useChatStream.ts", [
  one(
    `import type { Chat, ChatTurn, Message, Mode, Personality, PersistedState, Settings } from "../types";`,
    `import type { Chat, ChatTurn, Message, Personality, PersistedState, Settings } from "../types";`,
  ),
  one(`  history: ChatTurn[];\n  mode: Mode;\n  personality: Personality;`, `  history: ChatTurn[];\n  personality: Personality;`),
  one(`    history,\n    mode,\n    personality,`, `    history,\n    personality,`),
  one(`          messages: turns,\n          mode,\n          personality,`, `          messages: turns,\n          personality,`),
]);

edit("src/App.tsx", [
  one(`  Message,\n  Mode,\n  Personality,`, `  Message,\n  Personality,`),
  one(`import { StreakBar } from "./components/StreakBar";\n`, ""),
  one(`import { computeStreak, dayKey } from "./lib/dates";`, `import { dayKey } from "./lib/dates";`),
  one(`  const bestStreak = useMemo(() => computeStreak(state.activity).best, [state.activity]);\n`, ""),
  one(`        bestStreak={bestStreak}\n`, ""),
  { from: `      mode: state.prefs.mode,\n`, to: "", expected: 2 },
  one(
    `  function setMode(mode: Mode) {\n    setState((previous) => ({ ...previous, prefs: { ...previous.prefs, mode } }));\n  }\n\n`,
    "",
  ),
  one(`              mode={state.prefs.mode}\n              onModeChange={setMode}\n`, ""),
  one(`              mode={state.prefs.mode}\n`, ""),
  one(
    `          <StreakBar activity={state.activity} />\n          <span className="save-pill">\n            <span className={\`dot\${storageOk ? "" : " dot--off"}\`} aria-hidden="true" />\n            {storageOk ? "Saved on this device" : "Storage blocked"}\n          </span>\n`,
    "",
  ),
  one(
    `    const notification = new Notification(chat?.title ? \`Aurora · \${chat.title}\` : "Aurora — reply ready", {`,
    `    const notification = new Notification(chat?.title ?? "Reply ready", {`,
  ),
  one(`        notify("That file isn’t an Aurora backup.");`, `        notify("That file isn’t a chat backup.");`),
]);

edit("src/components/ChatView.tsx", [
  one(`import type { Chat, Message, Mode } from "../types";`, `import type { Chat, Message } from "../types";`),
  one(`  searchingId: string | null;\n  mode: Mode;\n`, `  searchingId: string | null;\n`),
  one(`  searchingId,\n  mode,\n`, `  searchingId,\n`),
  one(
    `            {chat.messages.length} {chat.messages.length === 1 ? "message" : "messages"} · {mode} ·{" "}\n            {modelName(modelId)}`,
    `            {chat.messages.length} {chat.messages.length === 1 ? "message" : "messages"} ·{" "}\n            {modelName(modelId)}`,
  ),
  one(`        {streamingId ? "Aurora is replying…" : "Reply ready."}`, `        {streamingId ? "Replying…" : "Reply ready."}`),
  one(`aria-label="Aurora is writing"`, `aria-label="Assistant is writing"`),
]);

edit("src/components/Composer.tsx", [
  one(`import type { Attachment, Mode, Personality } from "../types";`, `import type { Attachment, Personality } from "../types";`),
  one(`  MODES,\n  MODE_HINTS,\n  MODE_PLACEHOLDERS,\n  MODELS,`, `  MODELS,`),
  one(`  streaming: boolean;\n  mode: Mode;\n  onModeChange: (mode: Mode) => void;\n`, `  streaming: boolean;\n`),
  one(`  streaming,\n  mode,\n  onModeChange,\n`, `  streaming,\n`),
  one(`        Message Aurora`, `        Message`),
  one(
    `placeholder={attachments.length > 0 ? "Add a note about these files…" : MODE_PLACEHOLDERS[mode]}`,
    `placeholder={attachments.length > 0 ? "Add a note about these files…" : "Ask anything…"}`,
  ),
  one(
    `        <div className="modes" role="group" aria-label="Mode">\n          {MODES.map((option) => (\n            <button\n              key={option}\n              type="button"\n              className={\`mode\${option === mode ? " is-active" : ""}\`}\n              aria-pressed={option === mode}\n              title={MODE_HINTS[option]}\n              onClick={() => onModeChange(option)}\n            >\n              {option}\n            </button>\n          ))}\n        </div>\n\n`,
    "",
  ),
  one(
    `          <GlobeIcon /> Web search is on — Aurora will look this up before answering.`,
    `          <GlobeIcon /> Web search is on — this will be looked up before answering.`,
  ),
]);

edit("src/components/Sidebar.tsx", [
  one(`  FlameIcon,\n`, ""),
  one(`  isMobile: boolean;\n  bestStreak: number;\n`, `  isMobile: boolean;\n`),
  one(`  isMobile,\n  bestStreak,\n`, `  isMobile,\n`),
  one(`            <span className="brand-name">Aurora</span>\n`, ""),
  one(
    `        <div className="sidebar-foot">\n          <p>\n            <span className="dot" aria-hidden="true" />\n            Saved in this browser\n          </p>\n          <p>\n            <FlameIcon className="foot-flame" />\n            Best streak · {bestStreak} {bestStreak === 1 ? "day" : "days"}\n          </p>\n          <p className="shortcut-hint">\n            <kbd>⌘K</kbd> focus composer · <kbd>⌘⇧O</kbd> new chat\n          </p>\n        </div>\n`,
    "",
  ),
]);

edit("src/components/Settings.tsx", [
  one(
    `                  Aurora uses it in the welcome heading. It is saved in this browser and never sent to a provider.`,
    `                  It is used in the welcome heading, saved in this browser, and never sent to a provider.`,
  ),
  one(
    `<Row title="Accent" description="Used for the send button, the active mode and highlights.">`,
    `<Row title="Accent" description="Used for the send button and highlights.">`,
  ),
  one(
    `                  Added to Aurora’s instructions on every message. Leave it empty for the default assistant.`,
    `                  Added to the assistant’s instructions on every message. Leave it empty for the default assistant.`,
  ),
]);

edit("src/lib/utils.ts", [{ from: `? "You" : "Aurora"}`, to: `? "You" : "Assistant"}`, expected: 2 }]);

edit("src/lib/storage.test.ts", [
  one(`      mode: "Plan",\n      provider: "groq",`, `      provider: "groq",`),
  one(`      prefs: {\n        mode: "Plan",\n        provider: "groq",`, `      prefs: {\n        provider: "groq",`),
  one(`      mode: "Mission",\n      provider: "puter",`, `      provider: "puter",`),
]);

edit("src/styles.css", [
  one(
    `    grid-template-areas:\n      "modes modes modes modes"\n      "model . mic send";`,
    `    grid-template-areas: "model . mic send";`,
  ),
  one(
    `    grid-template-areas:\n      "modes modes modes modes modes modes"\n      "attach model personality web mic send";`,
    `    grid-template-areas: "attach model personality web mic send";`,
  ),
]);

const cssTargets = [
  ".streak",
  ".streak .flame",
  ".streak.is-lit .flame",
  ".streak-number",
  ".streak.is-lit .streak-number",
  ".week",
  ".day",
  ".day--done",
  ".day--today",
  ".day--future",
  ".save-pill",
  ".brand-name",
  ".sidebar-foot",
  ".sidebar-foot p",
  ".foot-flame",
  ".shortcut-hint",
  ".modes",
  ".modes::-webkit-scrollbar",
  ".mode",
  ".mode:hover",
  ".mode.is-active",
  ".mode:active",
  ".topbar-right .save-pill",
  '[data-theme="light"] .brand-name',
  '[data-theme="light"] .sidebar-foot',
  '[data-theme="light"] .foot-flame',
  '[data-theme="light"] .day',
  '[data-theme="light"] .day--done',
  '[data-theme="light"] .streak .flame',
  '[data-theme="light"] .streak-number',
  '[data-theme="light"] .streak.is-lit .streak-number',
  '[data-theme="light"] .save-pill',
  '[data-theme="light"] .modes',
  '[data-theme="light"] .mode',
  '[data-theme="light"] .mode:hover',
];

function matchBrace(text, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("unbalanced braces");
}

function pruneCss(text) {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf("{", index);
    if (open === -1) {
      out += text.slice(index);
      break;
    }

    const head = text.slice(index, open);
    const selector = head.trim();
    const end = matchBrace(text, open);

    if (selector.startsWith("@")) {
      out += `${head}{${pruneCss(text.slice(open + 1, end))}}`;
      index = end + 1;
      continue;
    }

    const parts = selector.split(",").map((part) => part.trim()).filter(Boolean);
    const kept = parts.filter((part) => !cssTargets.includes(part));
    const indent = /\n([ \t]*)\S/.exec(head)?.[1] ?? "";

    const lead = head.slice(0, head.length - head.trimStart().length);

    if (kept.length === parts.length) out += head + text.slice(open, end + 1);
    else if (kept.length > 0) out += `${lead}${kept.join(`,\n${indent}`)} ${text.slice(open, end + 1)}`;

    index = end + 1;
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

for (const path of ["src/styles.css", "src/appearance.css"]) {
  writeFileSync(path, pruneCss(readFileSync(path, "utf8")));
}

for (const [path, replacements] of edits) {
  let text = readFileSync(path, "utf8");
  for (const { from, to, expected } of replacements) {
    text = replaceAll(text, from, to, expected);
  }
  writeFileSync(path, text);
}

if (existsSync("src/components/StreakBar.tsx")) rmSync("src/components/StreakBar.tsx");

console.log("cleanup applied");
