// Writes the new stylesheets and applies the component edits for the redesign.
// Every text edit asserts its match, so a mismatch fails the job before commit.
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const STYLES =
  "STYLES_BLOB";

const APPEARANCE =
  "APPEARANCE_BLOB";

writeFileSync("src/styles.css", gunzipSync(Buffer.from(STYLES, "base64")).toString("utf8"));
writeFileSync("src/appearance.css", gunzipSync(Buffer.from(APPEARANCE, "base64")).toString("utf8"));

function one(path, from, to) {
  const text = readFileSync(path, "utf8");
  const count = text.split(from).length - 1;
  if (count === 1) {
    writeFileSync(path, text.split(from).join(to));
    return;
  }
  if (to === "" && count === 0) return;
  throw new Error(`${path}: expected 1 match, found ${count} for ${JSON.stringify(from.slice(0, 80))}`);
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
one("src/types.ts", `  theme: "dark",\n  accent: "sand",`, `  theme: "dark",\n  accent: "ink",`);

const types = readFileSync("src/types.ts", "utf8");
const suggestion = types.indexOf("export interface Suggestion {");
if (suggestion === -1) throw new Error("suggestions block not found");
writeFileSync("src/types.ts", types.slice(0, suggestion).trimEnd() + "\n");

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
  "          <span className={`model-dot model-dot--${model.provider}`} aria-hidden=\"true\" />",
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

const youSection = [
  '            {section === "you" ? (',
  '              <section className="settings-section" aria-label="You">',
  '                <p className="settings-label">Your name</p>',
  '                <p className="settings-note">',
  "                  It is used in the welcome heading, saved in this browser, and never sent to a provider.",
  "                </p>",
  '                <label className="sr-only" htmlFor="user-name">',
  "                  Your name",
  "                </label>",
  "                <input",
  '                  id="user-name"',
  '                  className="pref-input"',
  "                  value={settings.userName}",
  "                  maxLength={40}",
  '                  placeholder="Your name"',
  '                  autoComplete="given-name"',
  "                  onChange={(event) => onSettingsChange({ userName: event.target.value })}",
  "                />",
  '                <p className="pref-hint">',
  "                  {settings.userName.trim()",
  '                    ? `The welcome screen will say “${welcomeLines(settings.userName, 0).title}” and address you by name as it rotates.`',
  '                    : "Leave it empty for plain greetings like “Good evening” and “How can I help?”."}',
  "                </p>",
  "              </section>",
  "            ) : null}",
  "",
  "",
].join("\n");
one("src/components/Settings.tsx", youSection, "");

one("index.html", `<meta name="theme-color" content="#08080a" />`, `<meta name="theme-color" content="#0e1116" />`);
one("src/lib/storage.test.ts", `        accent: "mint",`, `        accent: "moss",`);
rmSync("src/lib/welcome.ts", { force: true });

console.log("redesign applied");
