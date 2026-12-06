import { describe, expect, it } from "vitest";
import type { Chat } from "../types";
import { SHARE_HASH, SHARE_URL_LIMIT, createShareLink, decodeShare, encodePayload, shareUrl, toSharedChat } from "./share";

function chatWith(messages: { role: "user" | "assistant"; content: string; createdAt: number }[]): Chat {
  return {
    id: "chat_1",
    title: "A shared chat",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_100_000,
    messages: messages.map((message, index) => ({ id: `m${index}`, ...message })),
  };
}

const origin = { origin: "https://example.com", pathname: "/" };

describe("share links", () => {
  it("round-trips a conversation through the encoded payload", async () => {
    const chat = chatWith([
      { role: "user", content: "How do I center a div?", createdAt: 1 },
      { role: "assistant", content: "Use flexbox: `display: flex;` on the parent. **Then** center.", createdAt: 2 },
    ]);

    const { payload } = await encodePayload(toSharedChat(chat));
    const decoded = await decodeShare(payload);

    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe("A shared chat");
    expect(decoded?.messages).toEqual([
      { role: "user", content: "How do I center a div?", createdAt: 1 },
      { role: "assistant", content: "Use flexbox: `display: flex;` on the parent. **Then** center.", createdAt: 2 },
    ]);
  });

  it("keeps the payload URL-safe", async () => {
    const { payload } = await encodePayload(toSharedChat(chatWith([{ role: "user", content: "Héllo — “quotes” & <tags>", createdAt: 1 }])));
    expect(payload).toMatch(/^[zu][A-Za-z0-9_-]+$/);
    expect(shareUrl(payload, origin)).toBe(`https://example.com/${SHARE_HASH}${payload}`);
  });

  it("builds a link under the URL limit for a normal chat", async () => {
    const chat = chatWith([
      { role: "user", content: "Summarise the plot of a long novel in three sentences.", createdAt: 1 },
      { role: "assistant", content: "A sentence. Another sentence. A third one that closes it out.", createdAt: 2 },
    ]);
    const link = await createShareLink(chat, origin);
    expect(link.ok).toBe(true);
    if (link.ok) {
      expect(link.url.length).toBeLessThan(SHARE_URL_LIMIT);
      expect(link.url.startsWith(`https://example.com/${SHARE_HASH}`)).toBe(true);
    }
  });

  it("refuses to produce a link that would be truncated", async () => {
    // Random text does not compress away, so the payload is far past a URL.
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const noise = new Uint8Array(60_000);
    crypto.getRandomValues(noise);
    const body = Array.from(noise, (byte) => alphabet[byte % alphabet.length]).join("");
    const link = await createShareLink(chatWith([{ role: "user", content: body, createdAt: 1 }]), origin);
    expect(link).toEqual({ ok: false, reason: "too-large" });
  });

  it("returns empty for a chat with no text", async () => {
    const link = await createShareLink(chatWith([]), origin);
    expect(link).toEqual({ ok: false, reason: "empty" });
  });

  it("rejects damaged or foreign payloads", async () => {
    expect(await decodeShare("")).toBeNull();
    expect(await decodeShare("not-a-payload")).toBeNull();
    expect(await decodeShare("z%%%%")).toBeNull();
    expect(await decodeShare(`u${btoa("{\"v\":2,\"title\":\"x\",\"messages\":[]}")}`)).toBeNull();
  });

  it("drops empty messages from the shared copy", () => {
    const shared = toSharedChat(chatWith([{ role: "user", content: "  ", createdAt: 1 }, { role: "assistant", content: "Hi", createdAt: 2 }]));
    expect(shared.messages).toHaveLength(1);
    expect(shared.messages[0].content).toBe("Hi");
  });
});
