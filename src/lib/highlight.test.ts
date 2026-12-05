import { describe, expect, it } from "vitest";
import { grammarFor, languageLabel, tokenizeCode, tokensToText } from "./highlight";
import type { Token } from "./highlight";

function typesOf(tokens: Token[]): string[] {
  return tokens.filter((token) => token.type !== "plain").map((token) => token.type);
}

function tokensFor(code: string, lang: string): Token[] {
  const tokens = tokenizeCode(code, lang);
  if (!tokens) throw new Error("expected tokens for " + lang);
  return tokens;
}

describe("tokenizeCode", () => {
  it("keeps the source byte-for-byte, so nothing is lost or re-escaped", () => {
    const samples: Array<[string, string]> = [
      ["const a = 1; // note\n", "js"],
      ['{"a": [1, true]}', "json"],
      ["npm i # install\n", "bash"],
      ['<p class="x">hi</p>', "html"],
      [".a { color: red; }", "css"],
      ["def hi():\n    return 1\n", "python"],
    ];
    for (const [code, lang] of samples) {
      expect(tokensToText(tokensFor(code, lang))).toBe(code);
    }
  });

  it("highlights JavaScript keywords, strings, comments and calls", () => {
    const tokens = tokensFor('const answer = add("x"); // done', "js");
    const types = typesOf(tokens);
    expect(types).toContain("keyword");
    expect(types).toContain("string");
    expect(types).toContain("comment");
    expect(types).toContain("function");
    expect(tokens.find((token) => token.type === "keyword")?.text).toBe("const");
  });

  it("treats TypeScript types as keywords", () => {
    const tokens = tokensFor("interface Reply { text: string }", "ts");
    expect(tokens[0]).toMatchObject({ text: "interface", type: "keyword" });
  });

  it("separates JSON keys from string values", () => {
    const tokens = tokensFor('{"name": "tea", "n": 2}', "json");
    expect(tokens.find((token) => token.text === '"name"')?.type).toBe("property");
    const value = tokens.find((token) => token.text === '"tea"');
    expect(value?.type).toBe("string");
    expect(tokens.find((token) => token.text === "2")?.type).toBe("number");
  });

  it("highlights shell comments, variables and keywords", () => {
    const tokens = tokensFor("if [ -n $HOME ]; then # check\n  echo hi\nfi", "bash");
    const types = typesOf(tokens);
    expect(types).toContain("comment");
    expect(types).toContain("property");
    expect(tokens.find((token) => token.type === "keyword")?.text).toBe("if");
  });

  it("highlights HTML tags, attributes and values", () => {
    const tokens = tokensFor('<a class="link" href="/x">go</a>', "html");
    expect(tokens[0]).toMatchObject({ text: "<a", type: "tag" });
    expect(tokens.find((token) => token.text === "class")?.type).toBe("property");
    expect(tokens.find((token) => token.text === '"link"')?.type).toBe("string");
  });

  it("highlights CSS selectors, properties and values in the right context", () => {
    const tokens = tokensFor(".bubble:hover { color: var(--text); }", "css");
    expect(tokens.find((token) => token.text === ".bubble")?.type).toBe("function");
    expect(tokens.find((token) => token.text === "color")?.type).toBe("property");
    expect(tokens.find((token) => token.text === "var")?.type).toBe("function");
    // the pseudo-class name must not be mistaken for a declaration
    expect(tokens.find((token) => token.text === "color")?.type).not.toBe("plain");
  });

  it("highlights Python keywords, strings and comments", () => {
    const tokens = tokensFor('def hi(name):\n    return f"hello {name}"  # greet', "python");
    expect(tokens[0]).toMatchObject({ text: "def", type: "keyword" });
    expect(typesOf(tokens)).toContain("string");
    expect(typesOf(tokens)).toContain("comment");
  });

  it("returns null for unknown languages so the caller can stay plain", () => {
    expect(tokenizeCode("hello", "brainfuck")).toBeNull();
    expect(tokenizeCode("hello", "")).toBeNull();
    expect(grammarFor("markdown")).toBeNull();
  });
});

describe("languageLabel", () => {
  it("uses short human labels and falls back to the raw tag", () => {
    expect(languageLabel("js")).toBe("JavaScript");
    expect(languageLabel("ts")).toBe("TypeScript");
    expect(languageLabel("sh")).toBe("Shell");
    expect(languageLabel("html")).toBe("HTML");
    expect(languageLabel("python")).toBe("Python");
    expect(languageLabel("zig")).toBe("zig");
    expect(languageLabel("")).toBe("Code");
  });
});
