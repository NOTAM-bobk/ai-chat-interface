import { AiError } from "./ai";

export const RETRY_BASE_MS = 1000;
export const RETRY_MAX_MS = 30_000;
export const RETRY_MAX_AUTO_ATTEMPTS = 3;
/** How long to wait when the provider is rate limited but sends no Retry-After. */
export const RATE_LIMIT_FALLBACK_SECONDS = 15;

/**
 * Exponential backoff for an automatic retry: 1s, 2s, 4s … capped at 30s.
 * A provider’s `Retry-After` wins when it is longer than nothing else.
 */
export function backoffDelay(attempt: number, retryAfterSeconds?: number): number {
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    return Math.min(Math.ceil(retryAfterSeconds) * 1000, RETRY_MAX_MS);
  }
  const step = Math.min(Math.max(0, attempt), 5);
  return Math.min(RETRY_BASE_MS * 2 ** step, RETRY_MAX_MS);
}

/** Seconds until an automatic retry when the failure was a 429, else null. */
export function rateLimitDelaySeconds(error: unknown): number | null {
  if (!(error instanceof AiError) || error.status !== 429) return null;
  const reported = error.retryAfterSeconds;
  const seconds =
    reported && reported > 0 ? Math.ceil(reported) : RATE_LIMIT_FALLBACK_SECONDS;
  return Math.max(1, Math.min(seconds, RETRY_MAX_MS / 1000));
}

export function countdownLabel(secondsLeft: number): string {
  if (secondsLeft <= 0) return "Retrying now…";
  return `Retrying in ${secondsLeft}s`;
}

/** What the reader should do when a reply failed and will not retry itself. */
export function retryHint(rateLimited: boolean): string {
  return rateLimited
    ? "Wait for the countdown, or switch models in the message bar."
    : "Select Retry to send it again, or pick another model in the message bar.";
}

/** True when an automatic retry is still worth scheduling. */
export function shouldAutoRetry(attempt: number): boolean {
  return attempt < RETRY_MAX_AUTO_ATTEMPTS;
}
