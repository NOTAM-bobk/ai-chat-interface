/** What the Worker's /api/health route says about the host serving this app. */
export interface BackendInfo {
  /** False when this host answers /api/* with the static app instead of the Worker. */
  available: boolean;
  groq: boolean;
  search: "tavily" | "keyless";
}

const PROBE_TIMEOUT_MS = 4_000;
const UNAVAILABLE: BackendInfo = { available: false, groq: false, search: "keyless" };

let cached: Promise<BackendInfo> | null = null;

/** The host the app is actually served from, for honest error copy. */
export function backendHost(): string {
  if (typeof window === "undefined") return "this host";
  return window.location.host || "this host";
}

async function readHealth(): Promise<BackendInfo> {
  if (typeof fetch !== "function") return UNAVAILABLE;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch("/api/health", {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return UNAVAILABLE;

    const contentType = response.headers.get("content-type") ?? "";
    // A static host answers unknown paths with the HTML shell, not this JSON.
    if (!contentType.includes("application/json")) return UNAVAILABLE;

    const data = (await response.json()) as { groq?: unknown; search?: unknown };
    return {
      available: true,
      groq: data.groq === true,
      search: data.search === "tavily" ? "tavily" : "keyless",
    };
  } catch {
    return UNAVAILABLE;
  } finally {
    clearTimeout(timer);
  }
}

/** Cached per page load; the route is tiny, but this keeps error paths cheap. */
export function probeBackend(): Promise<BackendInfo> {
  cached ??= readHealth();
  return cached;
}

/** Re-probe, e.g. after a secret is added or a host is re-enabled. */
export function refreshBackend(): Promise<BackendInfo> {
  cached = readHealth();
  return cached;
}
