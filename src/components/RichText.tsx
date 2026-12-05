import type { ReactNode } from "react";

interface Block {
  type: "p" | "h" | "ul" | "ol" | "code";
  text?: string;
  items?: string[];
}

function parseMarkdown(source: string): Block[] {
  const lines = source.split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim().startsWith("```")) {
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^#{1,3}\s/.test(line)) {
      blocks.push({ type: "h", text: line.replace(/^#{1,3}\s/, "") });
      index += 1;
      continue;
    }

    if (/^\s*[-*]\s/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*]\s/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*]\s/, ""));
        index += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\s*\d+[.)]\s/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+[.)]\s/, ""));
        index += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^#{1,3}\s/.test(lines[index]) &&
      !/^\s*[-*]\s/.test(lines[index]) &&
      !/^\s*\d+[.)]\s/.test(lines[index]) &&
      !lines[index].trim().startsWith("```")
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "p", text: paragraph.join(" ") });
  }

  return blocks;
}

function inlineNodes(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(<strong key={`strong-${key++}`}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <code className="md-inline" key={`code-${key++}`}>
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function RichText({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const blocks = parseMarkdown(text);

  return (
    <div className="rich">
      {blocks.map((block, index) => {
        if (block.type === "code") {
          return (
            <pre className="md-code" key={`block-${index}`}>
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === "ul" || block.type === "ol") {
          const items = block.items ?? [];
          const content = items.map((item, itemIndex) => (
            <li key={`item-${itemIndex}`}>{inlineNodes(item)}</li>
          ));
          return block.type === "ul" ? (
            <ul className="md-list" key={`block-${index}`}>
              {content}
            </ul>
          ) : (
            <ol className="md-list" key={`block-${index}`}>
              {content}
            </ol>
          );
        }
        if (block.type === "h") {
          return (
            <h3 className="md-heading" key={`block-${index}`}>
              {inlineNodes(block.text ?? "")}
            </h3>
          );
        }
        return (
          <p className="md-paragraph" key={`block-${index}`}>
            {inlineNodes(block.text ?? "")}
          </p>
        );
      })}
      {streaming ? <span className="caret" aria-hidden="true" /> : null}
    </div>
  );
}
