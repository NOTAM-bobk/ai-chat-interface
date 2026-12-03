// Fixes the undefined Puter model and the opaque Groq error, removes the reply
// avatar, moves the network dropdown into the sidebar head and adds the sandbox
// tool to the composer. Every edit is an exact replacement that must match.
import { readFileSync, writeFileSync } from "node:fs";

const edits = new Map();
const edit = (path, replacements) => {
  if (!edits.has(path)) edits.set(path, []);
  edits.get(path).push(...replacements);
};

const one = (from, to) => ({ from, to, expected: 1 });

function replaceAll(text, from, to, expected) {
  const count = text.split(from).length - 1;
  if (count !== expected) {
    throw new Error(`expected ${expected} × ${JSON.stringify(from.slice(0, 90))}, found ${count}`);
  }
  return text.split(from).join(to);
}

edit("src/types.ts", [
  one(`    apiName: "",
    detail: "No key needed · sign in once",
    badge: "Default",`, `    apiName: "gpt-5.4-nano",
    detail: "No key needed · sign in once",`),
]);

edit("src/lib/ai.ts", [
  one(`    model: model.apiName || undefined,`, `    model: model.apiName,`),
  one(`  if (!response.body) throw new AiError("Groq returned an empty response. Try again.");`,
    `  if (!response.body) throw new AiError("Groq returned an empty response. Try again.");
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    throw new AiError(
      "Groq isn’t reachable from this deployment. Add GROQ_API_KEY to the Worker, or pick Puter Auto.",
    );
  }`),
  one(`  return new AiError(detail || "Groq couldn’t answer that request.", {
    status: response.status,
    retryAfterSeconds,
  });`, `  return new AiError(
    detail || \`Groq couldn’t answer that request (HTTP \${response.status}). Try again or pick another model.\`,
    { status: response.status, retryAfterSeconds },
  );`),
]);

edit("src/components/ChatView.tsx", [
  one(`              {message.role === "assistant" ? (
                <div className="avatar" aria-hidden="true">
                  <Mascot />
                </div>
              ) : null}
`, ""),
]);

edit("src/components/Sidebar.tsx", [
  one(`          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Mascot />
            </span>
          </div>`, `          <NetworkMenu />`),
  one(`} from "./icons";`, `} from "./icons";
import { NetworkMenu } from "./NetworkMenu";`),
]);

edit("src/App.tsx", [
  one(`import { NetworkMenu } from "./components/NetworkMenu";\n`, ""),
  one(`          <NetworkMenu />\n`, ""),
  one(`              webSearch={state.prefs.webSearch}
              onWebSearchChange={setWebSearch}`, `              webSearch={state.prefs.webSearch}
              onWebSearchChange={setWebSearch}
              computerAccess={state.settings.computerAccess}
              onComputerAccessChange={setComputerAccess}`),
  one(`  function updateSettings(patch: Partial<Settings>) {`, `  function setComputerAccess(computerAccess: boolean) {
    updateSettings({ computerAccess });
  }

  function updateSettings(patch: Partial<Settings>) {`),
]);

edit("src/components/Composer.tsx", [
  one(`  onWebSearchChange: (enabled: boolean) => void;`, `  onWebSearchChange: (enabled: boolean) => void;
  computerAccess: boolean;
  onComputerAccessChange: (computerAccess: boolean) => void;`),
  one(`  webSearch,
  onWebSearchChange,`, `  webSearch,
  onWebSearchChange,
  computerAccess,
  onComputerAccessChange,`),
  one(`icon={<span className="personality-glyph" aria-hidden="true">◍</span>}`, `icon={<PromptIcon />}`),
  one(`            <GlobeIcon />
          </button>
        </div>

        <div className="bar-right">`, `            <GlobeIcon />
          </button>

          <button
            type="button"
            className={\`icon-btn web\${computerAccess ? " is-on" : ""}\`}
            aria-label="Run code in a sandbox"
            aria-pressed={computerAccess}
            title={computerAccess ? "Sandbox code is on" : "Run code in a sandbox"}
            onClick={() => onComputerAccessChange(!computerAccess)}
          >
            <PromptIcon />
          </button>
        </div>

        <div className="bar-right">`),
  one(`          <GlobeIcon /> Web search is on — this will be looked up before answering.
        </p>
      ) : null}`, `          <GlobeIcon /> Web search is on — this will be looked up before answering.
        </p>
      ) : null}

      {computerAccess ? (
        <p className="composer-hint">
          <PromptIcon /> Sandbox code is on — replies may run short scripts to check their work.
        </p>
      ) : null}`),
  one(`) from "./icons";`, ""),
]);

edit("src/styles.css", [
  one(`.avatar {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  color: #e8e4dc;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.02));
  border: 1px solid var(--line);
  margin-top: 2px;
}

.avatar svg {
  width: 18px;
  height: 18px;
}

`, ""),
]);

edit("src/appearance.css", [
  one(`[data-theme="light"] .avatar,\n`, ""),
  one(`.network {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 45;
}`, `.network {
  position: relative;
}`),
  one(`  background: linear-gradient(180deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.02));
  color: var(--ink);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: -0.005em;
  white-space: nowrap;`, `  background: rgba(255, 255, 255, 0.04);
  color: var(--ink);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;`),
  one(`  background: var(--panel-2);
  box-shadow: 0 30px 70px rgba(0, 0, 0, 0.55);
  animation: menuIn 0.16s ease-out both;`, `  background: var(--panel-2);
  animation: menuIn 0.16s ease-out both;`),
  one(`.network-menu-title {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--ink-soft);
}`, `.network-menu-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-soft);
}`),
  one(`[data-theme="light"] .network-trigger {
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(22, 22, 28, 0.06);
}`, `[data-theme="light"] .network-trigger {
  background: #ffffff;
}`),
]);

edit("src/components/Composer.tsx", [
  one(
    `import { ArrowUpIcon, GlobeIcon, MicIcon, PlusIcon, StopIcon, XIcon } from "./icons";`,
    `import {
  ArrowUpIcon,
  GlobeIcon,
  MicIcon,
  PlusIcon,
  PromptIcon,
  StopIcon,
  XIcon,
} from "./icons";`,
  ),
]);

for (const [path, replacements] of edits) {
  let text = readFileSync(path, "utf8");
  for (const { from, to, expected } of replacements) text = replaceAll(text, from, to, expected);
  writeFileSync(path, text);
}

// The mascot import is only kept where the mascot still renders.
for (const path of ["src/components/ChatView.tsx", "src/components/Sidebar.tsx"]) {
  let text = readFileSync(path, "utf8");
  if (!/<Mascot/.test(text)) text = replaceAll(text, `\n  Mascot,`, "", 1);
  writeFileSync(path, text);
}

console.log("fixes applied");
