import { describe, expect, it } from "vitest";
import { parseMarkdown, safeHref } from "./markdown";
import type { Block } from "./markdown";

function blocks(source: string): Block[] {
  return parseMarkdown(source);
}

describe("parseMarkdown fences", () => {
  it("reads the language and keeps the body verbatim", () => {
    const [block] = blocks("```ts\nconst x = 1;\n```");
    expect(block).toEqual({ type: "code", lang: "ts", text: "const x = 1;" });
  });

  it("renders an unterminated fence (mid-stream) as a code block", () => {
    const [block] = blocks("```js\nconst a = 1;");
    expect(block.type).toBe("code");
    expect(block).toMatchObject({ lang: "js", text: "const a = 1;" });
  });
});

describe("parseMarkdown lists", () => {
  it("nests a child list under its parent item", () => {
    const [block] = blocks("- parent\n  - child\n  - second\n- last");
    expect(block.type).toBe("list");
    if (block.type !== "list") return;
    expect(block.items).toHaveLength(2);
    expect(block.items[0].text).toBe("parent");
    expect(block.items[0].children[0]).toMatchObject({ type: "list", ordered: false });
    if (block.items[0].children[0].type === "list") {
      expect(block.items[0].children[0].items.map((item) => item.text)).toEqual(["child", "second"]);
    }
    expect(block.items[1].text).toBe("last");
  });

  it("keeps ordered lists numbered from their first marker", () => {
    const [block] = blocks("3. third\n4. fourth");
    expect(block).toMatchObject({ type: "list", ordered: true, start: 3 });
    if (block.type === "list") expect(block.items).toHaveLength(2);
  });

  it("marks task items and strips the checkbox syntax from the text", () => {
    const [block] = blocks("- [x] done\n- [ ] todo");
    if (block.type !== "list") throw new Error("expected a list");
    expect(block.items[0]).toMatchObject({ task: true, text: "done" });
    expect(block.items[1]).toMatchObject({ task: false, text: "todo" });
  });

  it("keeps a list together across blank lines", () => {
    const [block] = blocks("- one\n\n- two");
    if (block.type !== "list") throw new Error("expected a list");
    expect(block.items.map((item) => item.text)).toEqual(["one", "two"]);
  });
});

describe("parseMarkdown tables", () => {
  it("parses the header, alignment and rows", () => {
    const [block] = blocks("| Name | Qty |\n| :--- | ---: |\n| Tea | 2 |\n| Pot | 10 |");
    expect(block).toMatchObject({
      type: "table",
      head: ["Name", "Qty"],
      align: ["left", "right"],
      rows: [
        ["Tea", "2"],
        ["Pot", "10"],
      ],
    });
  });

  it("pads short rows so columns line up", () => {
    const [block] = blocks("| A | B | C |\n| - | - | - |\n| 1 | 2 |");
    if (block.type !== "table") throw new Error("expected a table");
    expect(block.rows[0]).toEqual(["1", "2", ""]);
  });

  it("does not treat a plain paragraph with a pipe as a table", () => {
    const [block] = blocks("a | b is just text");
    expect(block.type).toBe("paragraph");
  });
});

describe("parseMarkdown blocks", () => {
  it("keeps blockquotes as nested blocks", () => {
    const [block] = blocks("> first\n>\n> second");
    expect(block.type).toBe("quote");
    if (block.type === "quote") {
      expect(block.blocks.map((item) => item.type)).toEqual(["paragraph", "paragraph"]);
    }
  });

  it("does not turn a heading without a space into a heading", () => {
    const [block] = blocks("#not-a-heading");
    expect(block.type).toBe("paragraph");
  });
});

describe("safeHref", () => {
  it("allows http, https, mailto, anchors and root paths", () => {
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHref("http://example.com")).toBe("http://example.com");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(safeHref("#part")).toBe("#part");
    expect(safeHref("/docs")).toBe("/docs");
  });

  it("rejects script URLs and protocol-relative links", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("JavaScript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<script>")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
  });
});
