export interface SandboxResult {
  ok: boolean;
  output: string;
  durationMs: number;
}

/** Hard limits: each run is short, capped in output, and rate limited per hour. */
export const SANDBOX_TIMEOUT_MS = 3000;
export const SANDBOX_MAX_OUTPUT = 4000;
export const SANDBOX_MAX_CODE = 20_000;
export const COMPUTER_STEPS_PER_REPLY = 3;
export const COMPUTER_RUNS_PER_HOUR = 30;

const BUDGET_KEY = "aurora-computer:runs";
const BUDGET_WINDOW_MS = 60 * 60 * 1000;

/** Runs inside a Worker: no DOM, no storage, no network, no imports. */
const WORKER_SOURCE = `
self.fetch = () => { throw new Error("Network access is disabled in the computer sandbox."); };
self.XMLHttpRequest = undefined;
self.WebSocket = undefined;
self.EventSource = undefined;
self.importScripts = () => { throw new Error("Loading scripts is disabled in the computer sandbox."); };

function format(value) {
  if (typeof value === "string") return value;
  if (typeof value === "undefined") return "undefined";
  if (value instanceof Error) return value.stack || value.message;
  try {
    const seen = new WeakSet();
    const json = JSON.stringify(value, (key, item) => {
      if (typeof item === "object" && item !== null) {
        if (seen.has(item)) return "[Circular]";
        seen.add(item);
      }
      if (typeof item === "bigint") return item.toString() + "n";
      if (typeof item === "function") return "[Function " + (item.name || "anonymous") + "]";
      return item;
    });
    return json === undefined ? String(value) : json;
  } catch (error) {
    return String(value);
  }
}

self.onmessage = async (event) => {
  const code = typeof event.data === "string" ? event.data : "";
  const lines = [];
  const log = (...args) => lines.push(args.map(format).join(" "));
  const sandboxConsole = {
    log,
    info: log,
    debug: log,
    table: log,
    warn: (...args) => lines.push("warn: " + args.map(format).join(" ")),
    error: (...args) => lines.push("error: " + args.map(format).join(" ")),
  };

  try {
    const run = new Function("console", '"use strict";\\nreturn (async () => {\\n' + code + '\\n})();');
    const value = await run(sandboxConsole);
    if (typeof value !== "undefined") lines.push(format(value));
    self.postMessage({ ok: true, output: lines.join("\\n") });
  } catch (error) {
    lines.push("Error: " + format(error));
    self.postMessage({ ok: false, output: lines.join("\\n") });
  }
};
`;

/** Pulls the last ```computer block out of a reply. */
export function extractComputerBlock(text: string): string | null {
  const matches = Array.from(text.matchAll(/```computer[^\n]*\n([\s\S]*?)```/g));
  const last = matches[matches.length - 1];
  if (!last) return null;
  const code = last[1].trim();
  return code ? code.slice(0, SANDBOX_MAX_CODE) : null;
}

function readRuns(): number[] {
  try {
    const raw = window.localStorage.getItem(BUDGET_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is number => typeof item === "number" && Number.isFinite(item));
  } catch {
    return [];
  }
}

function writeRuns(runs: number[]): void {
  try {
    window.localStorage.setItem(BUDGET_KEY, JSON.stringify(runs));
  } catch {
    /* storage blocked: the limit just resets each session */
  }
}

export function computerBudget(now = Date.now()): { used: number; limit: number; resetInMinutes: number } {
  const runs = readRuns().filter((time) => now - time < BUDGET_WINDOW_MS);
  const oldest = runs[0] ?? now;
  return {
    used: runs.length,
    limit: COMPUTER_RUNS_PER_HOUR,
    resetInMinutes: Math.max(1, Math.ceil((BUDGET_WINDOW_MS - (now - oldest)) / 60_000)),
  };
}

/** Claims one run from the hourly budget. */
export function takeComputerRun(now = Date.now()): boolean {
  const runs = readRuns().filter((time) => now - time < BUDGET_WINDOW_MS);
  if (runs.length >= COMPUTER_RUNS_PER_HOUR) {
    writeRuns(runs);
    return false;
  }
  runs.push(now);
  writeRuns(runs);
  return true;
}

/** Runs a snippet in a disposable Worker and returns what it printed. */
export function runInSandbox(code: string): Promise<SandboxResult> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let settled = false;
    let worker: Worker | null = null;
    let objectUrl = "";

    const finish = (result: SandboxResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker?.terminate();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = window.setTimeout(
      () => finish({ ok: false, output: `Timed out after ${SANDBOX_TIMEOUT_MS / 1000}s.`, durationMs: SANDBOX_TIMEOUT_MS }),
      SANDBOX_TIMEOUT_MS + 250,
    );

    try {
      objectUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
      worker = new Worker(objectUrl);
      worker.onmessage = (event: MessageEvent<{ ok?: boolean; output?: string }>) => {
        finish({
          ok: event.data?.ok === true,
          output: String(event.data?.output ?? "").slice(0, SANDBOX_MAX_OUTPUT),
          durationMs: Date.now() - startedAt,
        });
      };
      worker.onerror = (event) => {
        finish({
          ok: false,
          output: `Sandbox error: ${event.message || "unknown"}`,
          durationMs: Date.now() - startedAt,
        });
      };
      worker.postMessage(code.slice(0, SANDBOX_MAX_CODE));
    } catch (error) {
      finish({
        ok: false,
        output: error instanceof Error ? error.message : "The sandbox couldn’t start.",
        durationMs: 0,
      });
    }
  });
}

/** The turn the model receives after a run. */
export function computerResultPrompt(result: SandboxResult): string {
  const output = result.output.trim() || "(no output)";
  return [
    "<computer_output>",
    `status: ${result.ok ? "ok" : "error"}`,
    `duration: ${result.durationMs}ms`,
    "output:",
    output,
    "</computer_output>",
    "Continue the answer for the user with this output. Do not repeat the code unless they ask for it, and do not call the computer again unless the output shows you still need to.",
  ].join("\n");
}
