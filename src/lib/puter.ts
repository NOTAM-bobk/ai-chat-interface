export interface PuterUser {
  username?: string | null;
  email?: string | null;
}

export type PuterContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface PuterMessage {
  role: "system" | "user" | "assistant";
  content: string | PuterContentPart[];
}

interface PuterSdk {
  ai: {
    chat: (messages: PuterMessage[], options?: { stream?: boolean; model?: string }) => Promise<unknown>;
  };
  auth: {
    isSignedIn: () => boolean;
    signIn: (options?: Record<string, unknown>) => Promise<unknown>;
    signOut: () => void;
    getUser: () => Promise<PuterUser>;
  };
}

declare global {
  interface Window {
    puter?: PuterSdk;
  }
}

const SDK_URL = "https://js.puter.com/v2/";
let sdkPromise: Promise<PuterSdk> | null = null;

/** A sign-in window the browser blocked never settles, so cap the wait. */
const SIGN_IN_TIMEOUT_MS = 90_000;
/** Puter opens the sign-in window from inside chat(); this covers that too. */
const FIRST_RESPONSE_TIMEOUT_MS = 60_000;

const SIGN_IN_HELP =
  "Puter is waiting for a sign-in that never finished. Open Settings → AI provider, choose Sign in to Puter, then send again.";
const SLOW_HELP =
  "Puter didn’t start replying. Open Settings → AI provider and sign in to Puter, then try again.";

/** An error we wrote ourselves, passed through instead of being reworded. */
export class PuterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PuterError";
  }
}

/** Rejects with a readable error if the work doesn’t settle in time. */
export function withTimeout<T>(work: Promise<T>, ms: number, failure: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(failure()), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Loads the Puter browser SDK once, on demand. */
export function loadPuter(): Promise<PuterSdk> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Puter only runs in a browser."));
  }
  if (window.puter) return Promise.resolve(window.puter);
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise<PuterSdk>((resolve, reject) => {
    const settle = () => {
      if (window.puter) resolve(window.puter);
      else reject(new Error("Puter couldn’t start. Reload the page and try again."));
    };

    document.querySelector("script[data-puter-sdk]")?.remove();
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.dataset.puterSdk = "true";
    script.addEventListener("load", settle, { once: true });
    script.addEventListener(
      "error",
      () =>
        reject(
          new Error(
            "Puter couldn’t load from js.puter.com. If this network blocks it, use Gemini with your own key, or Groq when this site has a backend.",
          ),
        ),
      { once: true },
    );
    document.head.append(script);
    window.setTimeout(settle, 20_000);
  }).catch((error: unknown) => {
    sdkPromise = null;
    throw error;
  });

  return sdkPromise;
}

function contentText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : ""))
      .join("");
  }
  return "";
}

function partText(part: unknown): string {
  if (typeof part === "string") return part;
  if (!isRecord(part)) return "";
  if (typeof part.text === "string") return part.text;
  if (isRecord(part.message)) return contentText(part.message.content);
  return "";
}

function responseText(response: unknown): string {
  if (typeof response === "string") return response;
  if (!isRecord(response)) return "";
  const direct = contentText(response.text);
  if (direct) return direct;
  if (isRecord(response.message)) return contentText(response.message.content);
  return "";
}

function streamError(part: Record<string, unknown>): string | null {
  if (typeof part.message === "string") return part.message;
  if (typeof part.error === "string") return part.error;
  if (isRecord(part.error) && typeof part.error.message === "string") return part.error.message;
  return null;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return isRecord(value) && Symbol.asyncIterator in value;
}

function puterError(error: unknown): Error {
  if (error instanceof PuterError) return error;

  const message =
    error instanceof Error
      ? error.message
      : isRecord(error) && typeof error.message === "string"
        ? error.message
        : typeof error === "string"
          ? error
          : "";

  if (/sign[- ]?in|auth|login|permission|credential|unauthori[sz]ed|not_authorized/i.test(message)) {
    return new Error("Puter needs you to sign in. Open Settings and choose Sign in to Puter.");
  }
  if (/popup|blocked/i.test(message)) {
    return new Error("Your browser blocked the Puter sign-in window. Allow pop-ups for this site and try again.");
  }
  if (/failed to fetch|network ?error|load failed|econn|timed? ?out/i.test(message)) {
    return new Error(
      "Puter couldn’t be reached from this browser. Check your connection, or switch to Gemini (with your own key) in the model picker.",
    );
  }
  return new Error(message || "Puter couldn’t answer. Try again.");
}

export interface PuterStreamOptions {
  messages: PuterMessage[];
  signal: AbortSignal;
  onDelta: (text: string) => void;
  /** Optional Puter model name; the SDK picks its default when omitted. */
  model?: string;
}

/** Streams a reply from Puter and returns the full text. */
export async function streamPuterChat({ messages, signal, onDelta, model }: PuterStreamOptions): Promise<string> {
  const puter = await loadPuter();
  if (signal.aborted) return "";

  // chat() opens the sign-in window itself; when the browser blocks it the call
  // never settles and the reply spinner runs forever. Ask explicitly first.
  const signedIn = (() => {
    try {
      return puter.auth.isSignedIn() !== false;
    } catch {
      return true;
    }
  })();

  if (!signedIn) {
    try {
      await withTimeout(Promise.resolve(puter.auth.signIn()), SIGN_IN_TIMEOUT_MS, () => new PuterError(SIGN_IN_HELP));
    } catch (error) {
      throw puterError(error);
    }
    if (signal.aborted) return "";
  }

  let response: unknown;
  try {
    response = await withTimeout(
      Promise.resolve(puter.ai.chat(messages, model ? { stream: true, model } : { stream: true })),
      FIRST_RESPONSE_TIMEOUT_MS,
      () => new PuterError(SLOW_HELP),
    );
  } catch (error) {
    throw puterError(error);
  }

  if (isAsyncIterable(response)) {
    let full = "";
    try {
      for await (const part of response) {
        if (signal.aborted) break;
        if (isRecord(part) && part.type === "error") {
          throw new Error(streamError(part) ?? "Puter stopped the reply.");
        }
        const text = partText(part);
        if (text) {
          full += text;
          onDelta(text);
        }
      }
    } catch (error) {
      if (signal.aborted) return full;
      throw puterError(error);
    }
    return full;
  }

  const text = responseText(response);
  if (text) onDelta(text);
  return text;
}
