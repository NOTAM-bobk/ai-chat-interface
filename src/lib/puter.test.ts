import { describe, expect, it } from "vitest";
import type { ChatTurn } from "../types";
import { toPuterMessages } from "./ai";
import { PuterError, withTimeout } from "./puter";

describe("Puter messages", () => {
  const base = { id: "att_1", name: "dot.png", kind: "image" as const, mime: "image/png", size: 10 };

  it("sends an attached image as a content part", () => {
    const turns: ChatTurn[] = [
      {
        role: "user",
        content: "what is this?",
        attachments: [{ ...base, dataUrl: "data:image/png;base64,AAA" }],
      },
    ];

    expect(toPuterMessages(turns)).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "what is this?" },
          { type: "image_url", image_url: { url: "data:image/png;base64,AAA" } },
        ],
      },
    ]);
  });

  it("keeps plain turns as strings and drops metadata-only images", () => {
    const turns: ChatTurn[] = [
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi" },
      { role: "user", content: "old image", attachments: [base] },
    ];

    expect(toPuterMessages(turns)).toEqual([
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi" },
      { role: "user", content: "old image" },
    ]);
  });
});

describe("withTimeout", () => {
  it("passes a settled value through", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 50, () => new Error("late"))).resolves.toBe("ok");
  });

  it("rejects with the caller's message when the work hangs", async () => {
    const pending = new Promise<string>(() => undefined);
    await expect(withTimeout(pending, 10, () => new PuterError("Puter didn’t start replying."))).rejects.toThrow(
      "Puter didn’t start replying.",
    );
  });
});
