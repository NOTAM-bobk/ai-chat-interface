import { describe, expect, it } from "vitest";
import type { Attachment, ChatTurn } from "../types";
import { hydrateTurnsWith, mergePayload, type AttachmentPayload } from "./attachmentStore";

const image: Attachment = {
  id: "att_1",
  name: "chart.png",
  kind: "image",
  mime: "image/png",
  size: 2048,
};

const textFile: Attachment = {
  id: "att_2",
  name: "notes.md",
  kind: "text",
  mime: "text/markdown",
  size: 120,
};

describe("mergePayload", () => {
  it("puts stored bytes back on a metadata-only attachment", () => {
    const merged = mergePayload(image, { dataUrl: "data:image/png;base64,abc" });
    expect(merged.dataUrl).toBe("data:image/png;base64,abc");
    expect(merged.name).toBe("chart.png");
  });

  it("keeps live bytes when the message already has them", () => {
    const live = { ...image, dataUrl: "data:image/png;base64,live" };
    expect(mergePayload(live, { dataUrl: "data:image/png;base64,stored" }).dataUrl).toBe(
      "data:image/png;base64,live",
    );
  });

  it("leaves the attachment alone when nothing was stored", () => {
    expect(mergePayload(image, undefined)).toEqual(image);
  });
});

describe("hydrateTurnsWith", () => {
  it("loads only the attachments that lost their bytes", async () => {
    const asked: string[][] = [];
    const turns: ChatTurn[] = [
      { role: "user", content: "look", attachments: [image, textFile] },
      { role: "assistant", content: "seen" },
    ];
    const result = await hydrateTurnsWith(turns, async (ids) => {
      asked.push(ids);
      const map = new Map<string, AttachmentPayload>();
      map.set("att_1", { dataUrl: "data:image/png;base64,abc" });
      map.set("att_2", { text: "hello" });
      return map;
    });

    expect(asked).toEqual([["att_1", "att_2"]]);
    expect(result[0].attachments?.[0].dataUrl).toBe("data:image/png;base64,abc");
    expect(result[0].attachments?.[1].text).toBe("hello");
    expect(result[1]).toEqual(turns[1]);
  });

  it("skips the lookup entirely when everything is already hydrated", async () => {
    let called = false;
    const turns: ChatTurn[] = [
      { role: "user", content: "look", attachments: [{ ...image, dataUrl: "data:image/png;base64,abc" }] },
    ];
    const result = await hydrateTurnsWith(turns, async () => {
      called = true;
      return new Map();
    });
    expect(called).toBe(false);
    expect(result).toBe(turns);
  });

  it("survives a payload that is gone, keeping the message sendable", async () => {
    const turns: ChatTurn[] = [{ role: "user", content: "look", attachments: [image] }];
    const result = await hydrateTurnsWith(turns, async () => new Map());
    expect(result[0].attachments?.[0]).toEqual(image);
  });
});
