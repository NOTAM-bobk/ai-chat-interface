// Applies the component half of the redesign. Each targeted edit asserts its
// match, so a mismatch fails before anything is committed.
import { readFileSync, writeFileSync, rmSync } from "node:fs";

function one(path, from, to) {
  const text = readFileSync(path, "utf8");
  const count = text.split(from).length - 1;
  if (count !== 1) {
    throw new Error(`${path}: expected 1 match, found ${count} for ${JSON.stringify(from.slice(0, 70))}`);
  }
  writeFileSync(path, text.split(from).join(to));
}

one(
  "src/types.ts",
  `export type AccentId = "sand" | "violet" | "mint" | "rose" | "sky";`,
  `export type AccentId = "ink" | "moss" | "clay" | "plum";`,
);
one(
  "src/types.ts",
  `  { id: "sand", name: "Sand" },\n  { id: "violet", name: "Violet" },\n  { id: "mint", name: "Mint" },\n  { id: "rose", name: "Rose" },\n  { id: "sky", name: "Sky" },`,
  `  { id: "ink", name: "Ink" },\n  { id: "moss", name: "Moss" },\n  { id: "clay", name: "Clay" },\n  { id: "plum", name: "Plum" },`,
);
one("src/types.ts", `  accent: "sand",`, `  accent: "ink",`);

const types = readFileSync("src/types.ts", "utf8").split("\n");
const start = types.findIndex((line) => line.startsWith("export interface Suggestion {"));
if (start === -1) throw new Error("Suggestion interface not found");
const end = types.findIndex((line, index) => index > start && line === "];");
if (end === -1) throw new Error("SUGGESTIONS list not found");
types.splice(start - 1, end - start + 2);
writeFileSync("src/types.ts", types.join("\n"));

const hero = [
  'import { modelById } from "../types";',
  'import { ChevronIcon } from "./icons";',
  "",
  "const PROVIDER_NOTE: Record<string, string> = {",
  '  puter: "Sign in with Puter",',
  '  gemini: "Your own key",',
  '  groq: "Server key · rate limited",',
  "};",
  "",
  "interface HeroProps {",
  "  modelId: string;",
  "  onOpenSettings: () => void;",
  "}",
  "",
  "export function Hero({ modelId, onOpenSettings }: HeroProps) {",
  "  const model = modelById(modelId);",
  "",
  "  return (",
  '    <section className="hero" aria-labelledby="hero-title">',
  '      <div className="hero-head">',
  '        <div className="hero-copy">',
  '          <h1 id="hero-title">Work it through.</h1>',
  '          <p className="hero-sub">',
  "            Ask a question, attach a page of notes, or turn on web search. Nothing leaves this",
  "            browser unless you ask for the web.",
  "          </p>",
  "        </div>",
  "      </div>",
  "",
  '      <div className="context">',
  "        <button",
  '          type="button"',
  '          className="chip"',
  "          onClick={onOpenSettings}",
  "          aria-label={`Model: ${model.name}. Open settings`}",
  "        >",
  '          <span className={`model-dot model-dot--${model.provider}`} aria-hidden="true" />',
  "          <span>{model.name}</span>",
  '          <ChevronIcon className="chev" />',
  "        </button>",
  '        <span className="context-note">',
  '          {PROVIDER_NOTE[model.provider] ?? "Ready"}',
  "        </span>",
  "      </div>",
  "    </section>",
  "  );",
  "}",
  "",
].join("\n");
writeFileSync("src/components/Hero.tsx", hero);

one(
  "src/App.tsx",
  `  function applySuggestion(prompt: string) {\n    setDraft(prompt);\n    textareaRef.current?.focus();\n  }\n\n`,
  "",
);
one(
  "src/App.tsx",
  `              <Hero\n                modelId={state.prefs.model}\n                userName={state.settings.userName}\n                onOpenSettings={openSettings}\n                onSuggestion={applySuggestion}\n              />`,
  `              <Hero modelId={state.prefs.model} onOpenSettings={openSettings} />`,
);

one("src/components/Settings.tsx", `import { welcomeLines } from "../lib/welcome";\n`, "");
one(
  "src/components/Settings.tsx",
  `type SectionId = "you" | "ai" | "keys" | "appearance" | "prompt" | "notifications" | "data";`,
  `type SectionId = "ai" | "keys" | "appearance" | "prompt" | "notifications" | "data";`,
);
one("src/components/Settings.tsx", `  { id: "you", label: "You", icon: <PencilIcon /> },\n`, "");
one("src/components/Settings.tsx", `  PencilIcon,\n`, "");
one(
  "src/components/Settings.tsx",
  `const SWATCH: Record<AccentId, string> = {\n  sand: "#e8e2d5",\n  violet: "#8b7cf6",\n  mint: "#67d6a8",\n  rose: "#f2779a",\n  sky: "#5aa9f0",\n};`,
  `const SWATCH: Record<AccentId, string> = {\n  ink: "#7fa6f2",\n  moss: "#93c4a8",\n  clay: "#dda489",\n  plum: "#bda4e9",\n};`,
);

const settings = readFileSync("src/components/Settings.tsx", "utf8");
const stripped = settings.replace(
  /\n {12}\{section === "you" \? \([\s\S]*?\n {12}\) : null\}/,
  (match) => {
    if (match.length < 100) throw new Error("you section matched too little");
    return "";
  },
);
if (stripped === settings) throw new Error("you section not found");
writeFileSync("src/components/Settings.tsx", stripped);

one("index.html", `#08080a`, `#0e1116`);
one("src/lib/storage.test.ts", `        accent: "mint",`, `        accent: "moss",`);
rmSync("src/lib/welcome.ts", { force: true });

console.log("components patched");
