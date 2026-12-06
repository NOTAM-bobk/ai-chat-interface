import { describe, expect, it } from "vitest";
import { AiError } from "./ai";
import {
  RETRY_MAX_MS,
  backoffDelay,
  countdownLabel,
  rateLimitDelaySeconds,
  retryHint,
  shouldAutoRetry,
} from "./retry";

describe("backoffDelay", () => {
  it("doubles per attempt and caps out", () => {
    expect(backoffDelay(0)).toBe(1000);
    expect(backoffDelay(1)).toBe(2000);
    expect(backoffDelay(3)).toBe(8000);
    expect(backoffDelay(12)).toBe(RETRY_MAX_MS);
  });

  it("honours Retry-After, capped at 30s", () => {
    expect(backoffDelay(0, 7)).toBe(7000);
    expect(backoffDelay(0, 120)).toBe(RETRY_MAX_MS);
  });
});

describe("rateLimitDelaySeconds", () => {
  it("reads the provider’s Retry-After", () => {
    const error = new AiError("slow down", { status: 429, retryAfterSeconds: 7 });
    expect(rateLimitDelaySeconds(error)).toBe(7);
  });

  it("falls back to a visible wait when the provider sends none", () => {
    expect(rateLimitDelaySeconds(new AiError("slow down", { status: 429 }))).toBe(15);
  });

  it("is null for any other failure", () => {
    expect(rateLimitDelaySeconds(new AiError("nope", { status: 500 }))).toBeNull();
    expect(rateLimitDelaySeconds(new Error("nope"))).toBeNull();
  });
});

describe("retry copy", () => {
  it("counts down, then says it is retrying", () => {
    expect(countdownLabel(12)).toBe("Retrying in 12s");
    expect(countdownLabel(0)).toBe("Retrying now…");
  });

  it("points at a next step", () => {
    expect(retryHint(true)).toContain("switch models");
    expect(retryHint(false)).toContain("Retry");
  });

  it("stops after three automatic attempts", () => {
    expect(shouldAutoRetry(0)).toBe(true);
    expect(shouldAutoRetry(2)).toBe(true);
    expect(shouldAutoRetry(3)).toBe(false);
  });
});
