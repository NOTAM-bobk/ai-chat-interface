import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { copyText } from "../lib/utils";
import { languageLabel, tokenizeCode } from "../lib/highlight";
import { parseMarkdown, safeHref } from "../lib/markdown";
import type { Block } from "../lib/markdown";
import { CheckIcon, CopyIcon } from "./icons";
import "../markdown.css";

interface RichTextProps {
  text: string;
  streaming?: boolean;
}

/* ---------- inline formatting ------------------------------------------ */

const INLINE =
  /(`[^`\n]+`|\[[^\]\n]*\]\([^)\s]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|==[^=\n]+==|\*[^*\n]+\*|_[^_\n]+_|https?:\/\/[^\s<>"')]+)/g;

const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

function trailingUrl(raw: string): string {
  let url = raw;
  // Keep a sentence period or a closing bracket out of the link.
  url = url.replace(TRAILING_PUNCTUATION, "");
  if (url.endsWith(")") && !url.includes("(")) url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, "");
  return url;
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  // A fresh matcher per call: a shared /g regex is reset by the recursive
  // calls below, which would rewind this loop to the same match forever.
  const pattern = new RegExp(INLINE.source, "g");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const token = match[0];
    if (match.index > last) nodes.push(text.slice(last, match.index));
    last = match.index + token.length;
    key += 1;

    if (token.startsWith("`")) {
      nodes.push(
        <code className="md-inline" key={key}>
          {token.slice(1, -1)}
        </code>,
      );
      continue;
    }

    if (token.startsWith("[")) {
      const link = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(token);
      const href = link ? safeHref(link[2]) : null;
      if (link && href) {
        const external = href.startsWith("http");
        nodes.push(
          <a
            className="md-link"
            key={key}
            href={href}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            {link[1] || href}
          </a>,
        );
      } else {
        nodes.push(token);
      }
      continue;
    }

    if (token.startsWith("http")) {
      const url = trailingUrl(token);
      const rest = token.slice(url.length);
      nodes.push(
        <a className="md-link" key={key} href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>,
      );
      if (rest) nodes.push(rest);
      continue;
    }

    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2))}</strong>);
      continue;
    }

    if (token.startsWith("~~")) {
      nodes.push(<del key={key}>{renderInline(token.slice(2, -2))}</del>);
      continue;
    }

    if (token.startsWith("==")) {
      nodes.push(
        <mark className="md-mark" key={key}>
          {renderInline(token.slice(2, -2))}
        </mark>,
      );
      continue;
    }

    if (token.startsWith("_")) {
      // Underscores inside identifiers (file_name_here) are not emphasis.
      const before = text[match.index - 1] ?? " ";
      const after = text[match.index + token.length] ?? " ";
      if (/[A-Za-z0-9]/.test(before) || /[A-Za-z0-9]/.test(after)) {
        nodes.push(token);
        continue;
      }
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1))}</em>);
      continue;
    }

    nodes.push(<em key={key}>{renderInline(token.slice(1, -1))}</em>);
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/* ---------- code blocks ------------------------------------------------- */

const CodeBlock = memo(function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);
  const tokens = useMemo(() => tokenizeCode(code, lang), [code, lang]);
  const label = languageLabel(lang);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy() {
    const copied = await copyText(code);
    setState(copied ? "copied" : "failed");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1600);
  }

  return (
    <div className="md-block">
      <div className="md-block-head">
        <span className="md-lang">{label}</span>
        <button
          type="button"
          className="md-copy"
          onClick={handleCopy}
          aria-label={state === "copied" ? "Code copied" : `Copy ${label} code`}
        >
          {state === "copied" ? <CheckIcon /> : <CopyIcon />}
          <span aria-hidden="true">
            {state === "copied" ? "Copied" : state === "failed" ? "Press ⌘C" : "Copy"}
          </span>
        </button>
      </div>
      <pre className="md-code">
        <code>
          {tokens
            ? tokens.map((token, index) =>
                token.type === "plain" ? (
                  token.text
                ) : (
                  <span className={`tok tok-${token.type}`} key={index}>
                    {token.text}
                  </span>
                ),
              )
            : code}
        </code>
      </pre>
      <span className="sr-only" role="status">
        {state === "copied" ? "Code copied to the clipboard" : ""}
      </span>
    </div>
  );
});

/* ---------- blocks ------------------------------------------------------ */

function BlockView({ block, caret }: { block: Block; caret: boolean }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="md-paragraph">
          {renderInline(block.text)}
          {caret ? <span className="caret" /> : null}
        </p>
      );

    case "heading": {
      const level = Math.min(Math.max(block.level, 1), 6);
      const className =
        level === 2 ? "md-heading md-sub" : level >= 4 ? "md-heading md-minor" : "md-heading";
      const Tag = `h${level}` as "h1";
      return (
        <Tag className={className}>
          {renderInline(block.text)}
          {caret ? <span className="caret" /> : null}
        </Tag>
      );
    }

    case "code":
      return (
        <>
          <CodeBlock code={block.text} lang={block.lang} />
          {caret ? <span className="caret" /> : null}
        </>
      );

    case "rule":
      return <hr className="md-rule" />;

    case "quote":
      return (
        <blockquote className="md-quote">
          {block.blocks.map((child, index) => (
            <BlockView block={child} caret={false} key={index} />
          ))}
        </blockquote>
      );

    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag className="md-list" {...(block.ordered ? { start: block.start } : {})}>
          {block.items.map((item, index) => (
            <li key={index} className={item.task !== null ? "md-list-item md-task" : "md-list-item"}>
              {item.task !== null ? (
                <input
                  type="checkbox"
                  className="md-check"
                  checked={item.task}
                  readOnly
                  tabIndex={-1}
                  aria-label={item.task ? "Done" : "Not done"}
                />
              ) : null}
              {item.text ? <span>{renderInline(item.text)}</span> : null}
              {item.children.length > 0 ? (
                <div className="md-list-children">
                  {item.children.map((child, childIndex) => (
                    <BlockView block={child} caret={false} key={childIndex} />
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ListTag>
      );
    }

    case "table":
      return (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {block.head.map((cell, index) => (
                  <th key={index} style={block.align[index] ? { textAlign: block.align[index] } : undefined}>
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      style={block.align[cellIndex] ? { textAlign: block.align[cellIndex] } : undefined}
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    default:
      return null;
  }
}

/* ---------- entry point ------------------------------------------------- */

/**
 * Memoised on `text`, so a stream that re-renders the active reply never
 * touches finished messages or re-highlights their code.
 */
export const RichText = memo(function RichText({ text, streaming = false }: RichTextProps) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);

  return (
    <div className="rich">
      {blocks.map((block, index) => (
        <BlockView
          block={block}
          caret={streaming && index === blocks.length - 1}
          key={index}
        />
      ))}
    </div>
  );
});
