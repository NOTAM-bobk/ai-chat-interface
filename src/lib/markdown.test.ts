import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../components/RichText";

describe("parseMarkdown", () => {
  it("splits paragraphs on blank lines", () => {
    expect(parseMarkdown("First line\nwrapped.\n\nSecond paragraph.")).toEqual([
      { type: "p", text: "First line wrapped." },
      { type: "p", text: "Second paragraph." },
    ]);
  });

  it("keeps headings with their level", () => {
    expect(parseMarkdown("## Overview\n### Details\n#### Fine print")).toEqual([
      { type: "h", level: 2, text: "Overview" },
      { type: "h", level: 3, text: "Details" },
      { type: "h", level: 4, text: "Fine print" },
    ]);
  });

  it("captures fenced code with its language and keeps blank lines", () => {
    expect(parseMarkdown("Here:\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\nDone.")).toEqual([
      { type: "p", text: "Here:" },
      { type: "code", lang: "ts", text: "const a = 1;\n\nconst b = 2;" },
      { type: "p", text: "Done." },
    ]);
  });

  it("closes an unterminated fence at the end of a streaming reply", () => {
    expect(parseMarkdown("```js\nconsole.log(1)")).toEqual([
      { type: "code", lang: "js", text: "console.log(1)" },
    ]);
  });

  it("collects bullet and ordered lists", () => {
    expect(parseMarkdown("- one\n- two\n\n1. first\n2. second")).toEqual([
      { type: "ul", items: ["one", "two"] },
      { type: "ol", items: ["first", "second"] },
    ]);
  });

  it("parses quotes and horizontal rules", () => {
    expect(parseMarkdown("> keep it short\n\n---")).toEqual([
      { type: "quote", text: "keep it short" },
      { type: "hr" },
    ]);
  });

  it("does not treat a dash inside a paragraph as a list", () => {
    expect(parseMarkdown("Use a-b for that.")).toEqual([{ type: "p", text: "Use a-b for that." }]);
  });
});
