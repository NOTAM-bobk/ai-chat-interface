import type { ChatTurn, Mode, Provider } from "../types";
import { GEMINI_MODEL } from "../types";
import { streamPuterChat, type PuterMessage } from "./puter";

const BASE_SYSTEM =
  "You are Aurora, a concise, helpful assistant inside a minimal chat app. " +
  "Answer in Markdown: short paragraphs, tight lists, and fenced code blocks with a language tag. " +
  "Be direct, never pad, and ask a clarifying question only when the request is genuinely ambiguous.";

const MODE_SYSTEM: Record<Mode, string> = {
  Build: "You are in Build mode: focus on concrete implementation — working code, exact commands, file paths and the next action.",
  Plan: "You are in Plan mode: focus on structure, sequencing, trade-offs and risks. Keep every step actionable.",
  Mission: "You are in Mission mode: act like an autonomous operator. Name the goal, the steps, the checks, and what done looks like.",
  Skills: "You are in Skills mode: explain which capabilities fit the task and how to apply them to get the outcome.",
};

export function systemPrompt(mode: Mode, personalPrompt = ""): string {
  const base = `${BASE_SYSTEM}\n\n${MODE_SYSTEM[mode]}`;
  return personalPrompt.trim() ? `${base}\n\nThe user asked for this personal instruction:\n${personalPrompt.trim()}` : base;
}

export class AiError extends Error {
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(message: string, options: { status?: number; retryAfterSeconds?: number } = {}) {
    super(message);
    this.name = "AiError";
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) {
    if (error.status === 429) {
      const wait =
        error.retryAfterSeconds && error.retryAfterSeconds > 0
          ? ` Try again in ${Math.ceil(error.retryAfterSeconds)}s`
          : " Try again in a moment";
      return `Groq is rate limited.${wait}, or switch to Puter in Settings.`;
    }
    if (error.status === 401 || error.status === 403) {
      return "Groq rejected the API key. Check the GROQ_API_KEY secret on Cloudflare.";
    }
    if (error.message) return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}

export interface StreamReplyOptions {
  provider: Provider;
  messages: ChatTurn[];
  mode: Mode;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  /** Personal Gemini key, stored in the browser. */
  apiKey?: string;
  /** Extra instructions from Settings. */
  personalPrompt?: string;
}

export function streamReply(options: StreamReplyOptions): Promise<string> {
  const system = systemPrompt(options.mode, options.personalPrompt);
  if (options.provider === "groq") {
    return streamGroq({ ...options, system });
  }
  if (options.provider === "gemini") {
    return streamGemini({
      messages: options.messages,
      system,
      signal: options.signal,
      onDelta: options.onDelta,
      apiKey: options.apiKey ?? "",
    });
  }
  const messages: PuterMessage[] = [{ role: "system", content: system }, ...options.messages];
  return streamPuterChat({ messages, signal: options.signal, onDelta: options.onDelta });
}

/** Reads the text delta from one SSE event emitted by Gemini. */
export function textFromGeminiEvent(event: string): string {
  const data = event
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");

  if (!data || data === "[DONE]") return "";
  try {
    const parsed = JSON.parse(data) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const parts = parsed.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return "";
    return parts.map((part) => (typeof part?.text === "string" ? part.text : "")).join("");
  } catch {
    return "";
  }
}

async function geminiError(response: Response): Promise<AiError> {
  let detail = "";
  try {
    const payload = (await response.json()) as { error?: { message?: string } };
    if (typeof payload?.error?.message === "string") detail = payload.error.message;
  } catch {
    detail = "";
  }

  if (response.status === 400 || response.status === 403) {
    return new AiError(
      detail || "Gemini rejected the API key. Check it in Settings → API keys.",
      { status: response.status },
    );
  }
  if (response.status === 429) {
    return new AiError(detail || "Gemini rate limit reached for your key. Try again shortly.", {
      status: 429,
    });
  }
  return new AiError(detail || "Gemini couldn’t answer that request.", { status: response.status });
}

interface GeminiOptions {
  messages: ChatTurn[];
  system: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  apiKey: string;
}

async function streamGemini({ messages, system, signal, onDelta, apiKey }: GeminiOptions): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new AiError("Add your Gemini API key in Settings → API keys, or switch to Puter.");
  if (signal.aborted) return "";

  const contents = messages
    .filter((turn) => turn.content.trim())
    .map((turn) => ({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.content }],
    }));
  if (contents.length === 0) throw new AiError("There’s nothing to send yet.");

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: system }] },
          generationConfig: { temperature: 0.6 },
        }),
        signal,
      },
    );
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiError("Couldn’t reach Google. Check your connection and try again.");
  }

  if (!response.ok) throw await geminiError(response);
  if (!response.body) throw new AiError("Gemini returned an empty response. Try again.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  const consume = (events: string[]) => {
    for (const event of events) {
      const text = textFromGeminiEvent(event);
      if (text) {
        full += text;
        onDelta(text);
      }
    }
  };

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      const { events, rest } = splitSseBuffer(buffer);
      buffer = rest;
      consume(events);
    }

    if (buffer.trim() && !signal.aborted) {
      buffer += decoder.decode();
      consume([buffer]);
    }
  } catch (error) {
    if (signal.aborted) return full;
    throw new AiError("The reply was cut off. Try again.");
  } finally {
    if (signal.aborted) void reader.cancel().catch(() => undefined);
  }

  return full;
}

/** Splits a text/event-stream buffer into complete events plus the unfinished tail. */
export function splitSseBuffer(buffer: string): { events: string[]; rest: string } {
  const events: string[] = [];
  let rest = buffer;
  let index = rest.indexOf("\n\n");
  while (index !== -1) {
    events.push(rest.slice(0, index));
    rest = rest.slice(index + 2);
    index = rest.indexOf("\n\n");
  }
  return { events, rest };
}

/** Reads the text delta from one SSE event emitted by Groq. */
export function textFromSseEvent(event: string): string {
  const data = event
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");

  if (!data || data === "[DONE]") return "";
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null) return "";
    const choices = (parsed as { choices?: unknown }).choices;
    if (!Array.isArray(choices) || choices.length === 0) return "";
    const delta = (choices[0] as { delta?: { content?: unknown } }).delta;
    return typeof delta?.content === "string" ? delta.content : "";
  } catch {
    return "";
  }
}

async function groqError(response: Response): Promise<AiError> {
  const retryAfter = Number(response.headers.get("retry-after"));
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined;

  let detail = "";
  try {
    const payload: unknown = await response.json();
    if (typeof payload === "object" && payload !== null) {
      const error = (payload as { error?: unknown }).error;
      if (typeof error === "string") detail = error;
      else if (typeof error === "object" && error !== null) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === "string") detail = message;
      }
    }
  } catch {
    detail = "";
  }

  if (response.status === 429) {
    return new AiError(detail || "Groq is rate limited.", { status: 429, retryAfterSeconds });
  }
  return new AiError(detail || "Groq couldn’t answer that request.", {
    status: response.status,
    retryAfterSeconds,
  });
}

interface GroqOptions {
  messages: ChatTurn[];
  system: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}

async function streamGroq({ messages, system, signal, onDelta }: GroqOptions): Promise<string> {
  if (signal.aborted) return "";

  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "system", content: system }, ...messages],
      }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiError("Couldn’t reach the server. Check your connection and try again.");
  }

  if (!response.ok) throw await groqError(response);
  if (!response.body) throw new AiError("Groq returned an empty response. Try again.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  const consume = (events: string[]) => {
    for (const event of events) {
      const text = textFromSseEvent(event);
      if (text) {
        full += text;
        onDelta(text);
      }
    }
  };

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      const { events, rest } = splitSseBuffer(buffer);
      buffer = rest;
      consume(events);
    }

    if (buffer.trim() && !signal.aborted) {
      buffer += decoder.decode();
      consume([buffer]);
    }
  } catch (error) {
    if (signal.aborted) return full;
    throw new AiError("The reply was cut off. Try again.");
  } finally {
    if (signal.aborted) void reader.cancel().catch(() => undefined);
  }

  return full;
}
