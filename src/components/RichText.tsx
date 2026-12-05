import { useEffect, useRef, useState, type ReactNode } from "react";
import "../markdown.css";
import { copyText } from "../lib/utils";
import { CheckIcon, CopyIcon } from "./icons";

interface ParagraphBlock {
  type: "p";
  text: string;
}

interface HeadingBlock {
  type: "h";
  level: number;
  text: string;
}

interface UnorderedListBlock {
  type: "ul";
  items: string[];
}

interface OrderedListBlock {
  type: "ol";
  items: string[];
}

type ListBlock = UnorderedListBlock | OrderedListBlock;

interface CodeBlock {
  type: "code";
  text: string;
  lang: string;
}

interface QuoteBlock {
  type: "quote";
  text: string;
}

interface RuleBlock {
  type: "hr";
}

export type Block = ParagraphBlock | HeadingBlock | ListBlock | CodeBlock | QuoteBlock | RuleBlock;

const FENCE = /^\s*```\s*([A-Za-z0-9+#._-]*)\s*$/;
const ANY_FENCE = /^\s*```/;
const HEADING = /^(#{1,6})\s+(.*\S)\s*$/;
const BULLET = /^\s*[-*+]\s+(.*\S)\s*$/;
const ORDERED = /^\s*\d{1,3}[.)]\s+(.*\S)\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;

function startsBlock(line: string): boolean {
  return (
    ANY_FENCE.test(line) ||
    HEADING.test(line) ||
    BULLET.test(line) ||
    ORDERED.test(line) ||
    QUOTE.test(line) ||
    RULE.test(line)
  );
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const lang = fence[1].toLowerCase();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !ANY_FENCE.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", text: code.join("\n"), lang });
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "h", level: heading[1].length, text: heading[2] });
      index += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length) {
        const quote = QUOTE.exec(lines[index]);
        if (!quote) break;
        quoted.push(quote[1]);
        index += 1;
      }
      blocks.push({ type: "quote", text: quoted.join("\n") });
      continue;
    }

    const bullet = BULLET.exec(line);
    const ordered = ORDERED.exec(line);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered) && !bullet;
      const items: string[] = [];
      while (index < lines.length) {
        const nextBullet = BULLET.exec(lines[index]);
        const nextOrdered = ORDERED.exec(lines[index]);
        if (isOrdered) {
          if (!nextOrdered || nextBullet) break;
          items.push(nextOrdered[1]);
        } else {
          if (!nextBullet) break;
          items.push(nextBullet[1]);
        }
        index += 1;
      }
      blocks.push(isOrdered ? { type: "ol", items } : { type: "ul", items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !startsBlock(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "p", text: paragraph.join(" ") });
  }

  return blocks;
}

const INLINE_SOURCE = [
  "(`[^`\\n]+`)", // inline code
  "(\\*\\*\\*[^*\\n]+\\*\\*\\*)", // bold italic
  "(\\*\\*[\\s\\S]+?\\*\\*)", // bold
  "(\\*[^*\\n]+\\*)", // italic
  "(~~[^~\\n]+~~)", // strikethrough
  "(==[^=\\n]+==)", // highlight
  "(\\[[^\\]\\n]+\\]\\([^)\\s]+\\))", // [label](url)
  "(https?:\\/\\/[^\\s<>()\\[\\]\"']+)", // bare url
].join("|");

function safeHref(value: string): string | null {
  const href = value.trim();
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return href;
  if (href.startsWith("/") || href.startsWith("#")) return href;
  return null;
}

function externalProps(href: string): { target?: string; rel?: string } {
  return /^https?:/i.test(href) ? { target: "_blank", rel: "noreferrer noopener" } : {};
}

function inlineNodes(text: string, keyBase = "inline"): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = new RegExp(INLINE_SOURCE, "g");
  let lastIndex = 0;
  let counter = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyBase}-${counter++}`;

    if (match[1]) {
      nodes.push(
        <code className="md-inline" key={key}>
          {token.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      nodes.push(
        <strong key={key}>
          <em>{inlineNodes(token.slice(3, -3), key)}</em>
        </strong>,
      );
    } else if (match[3]) {
      nodes.push(<strong key={key}>{inlineNodes(token.slice(2, -2), key)}</strong>);
    } else if (match[4]) {
      nodes.push(<em key={key}>{inlineNodes(token.slice(1, -1), key)}</em>);
    } else if (match[5]) {
      nodes.push(<del key={key}>{inlineNodes(token.slice(2, -2), key)}</del>);
    } else if (match[6]) {
      nodes.push(
        <mark className="md-mark" key={key}>
          {inlineNodes(token.slice(2, -2), key)}
        </mark>,
      );
    } else if (match[7]) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const href = link ? safeHref(link[2]) : null;
      const label = inlineNodes(link?.[1] ?? token, `${key}-label`);
      nodes.push(
        href ? (
          <a className="md-link" href={href} key={key} {...externalProps(href)}>
            {label}
          </a>
        ) : (
          <span key={key}>{label}</span>
        ),
      );
    } else if (match[8]) {
      const trimmed = token.replace(/[.,;:!?]+$/, "");
      const tail = token.slice(trimmed.length);
      const href = safeHref(trimmed);
      if (href) {
        nodes.push(
          <a className="md-link" href={href} key={key} {...externalProps(href)}>
            {trimmed}
          </a>,
        );
        if (tail) nodes.push(tail);
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function CodeBlockView({ text, lang }: { text: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function copy() {
    if (!(await copyText(text))) return;
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="md-block">
      <div className="md-block-head">
        <span className="md-lang">{lang || "code"}</span>
        <button type="button" className="md-copy" onClick={copy} aria-label="Copy code">
          {copied ? <CheckIcon /> : <CopyIcon />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="md-code">
        <code>{text}</code>
      </pre>
    </div>
  );
}

export function RichText({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const blocks = parseMarkdown(text);

  return (
    <div className="rich">
      {blocks.map((block, index) => {
        const key = `block-${index}`;

        if (block.type === "code") {
          return <CodeBlockView key={key} text={block.text} lang={block.lang} />;
        }

        if (block.type === "hr") {
          return <hr className="md-rule" key={key} />;
        }

        if (block.type === "ul" || block.type === "ol") {
          const items = block.items.map((item, itemIndex) => (
            <li key={`item-${itemIndex}`}>{inlineNodes(item, `${key}-${itemIndex}`)}</li>
          ));
          return block.type === "ul" ? (
            <ul className="md-list" key={key}>
              {items}
            </ul>
          ) : (
            <ol className="md-list" key={key}>
              {items}
            </ol>
          );
        }

        if (block.type === "quote") {
          return (
            <blockquote className="md-quote" key={key}>
              {inlineNodes(block.text, key)}
            </blockquote>
          );
        }

        if (block.type === "h") {
          if (block.level <= 2) {
            return (
              <h3 className="md-heading" key={key}>
                {inlineNodes(block.text, key)}
              </h3>
            );
          }
          if (block.level === 3) {
            return (
              <h4 className="md-heading md-sub" key={key}>
                {inlineNodes(block.text, key)}
              </h4>
            );
          }
          return (
            <h5 className="md-heading md-minor" key={key}>
              {inlineNodes(block.text, key)}
            </h5>
          );
        }

        return (
          <p className="md-paragraph" key={key}>
            {inlineNodes(block.text, key)}
          </p>
        );
      })}
      {streaming ? <span className="caret" aria-hidden="true" /> : null}
    </div>
  );
}
