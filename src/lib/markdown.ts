/**
 * A small, dependency-free Markdown parser for assistant replies.
 *
 * It covers what chat models actually emit: paragraphs, headings, fenced code,
 * lists (nested, ordered, task), blockquotes, pipe tables and rules. Inline
 * formatting and link safety live alongside it so the renderer never needs
 * `dangerouslySetInnerHTML` for model output.
 */

export type Align = "left" | "center" | "right" | null;

export interface ListItem {
  text: string;
  /** null for a plain item, true/false for a task item. */
  task: boolean | null;
  children: Block[];
}

export type Block =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: number; text: string }
  | { type: "code"; text: string; lang: string }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "quote"; blocks: Block[] }
  | { type: "table"; align: Align[]; head: string[]; rows: string[][] }
  | { type: "rule" };

const FENCE = /^\s*(?:```|~~~)\s*([A-Za-z0-9+#._-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*\S)\s*$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const BULLET = /^(\s*)([-*+])\s+(.*)$/;
const ORDERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const TASK = /^\[([ xX])\]\s+([\s\S]*)$/;

/**
 * Only http(s), mailto, in-page anchors and root-relative paths are allowed.
 * This is what keeps a model from emitting `javascript:` links.
 */
export function safeHref(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (url.startsWith("#")) return url;
  if (url.startsWith("/")) return url.startsWith("//") ? null : url;
  if (/^https?:\/\//i.test(url)) return url;
  if (/^mailto:/i.test(url)) return url;
  return null;
}

export function parseMarkdown(source: string): Block[] {
  return parseBlocks(source.replace(/\r\n?/g, "\n").split("\n"));
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", text: body.join("\n"), lang: fence[1] ?? "" });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
      i++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length) {
        const quoted = QUOTE.exec(lines[i]);
        if (quoted) {
          inner.push(quoted[1]);
          i++;
          continue;
        }
        if (!lines[i].trim()) {
          let next = i + 1;
          while (next < lines.length && !lines[next].trim()) next++;
          if (next < lines.length && QUOTE.test(lines[next])) {
            inner.push("");
            i++;
            continue;
          }
        }
        break;
      }
      blocks.push({ type: "quote", blocks: parseBlocks(inner) });
      continue;
    }

    if (i + 1 < lines.length && isTableStart(line, lines[i + 1])) {
      const table = parseTable(lines, i);
      blocks.push(table.block);
      i = table.next;
      continue;
    }

    if (BULLET.test(line) || ORDERED.test(line)) {
      const list = parseList(lines, i);
      blocks.push(list.block);
      i = list.next;
      continue;
    }

    const paragraph: string[] = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
      paragraph.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") });
  }

  return blocks;
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index];
  if (FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line)) return true;
  if (BULLET.test(line) || ORDERED.test(line)) return true;
  if (index + 1 < lines.length && isTableStart(line, lines[index + 1])) return true;
  return false;
}

function indentOf(line: string): number {
  let width = 0;
  for (const char of line) {
    if (char === " ") width += 1;
    else if (char === "\t") width += 2;
    else break;
  }
  return width;
}

function dedent(lines: string[], amount: number): string[] {
  return lines.map((line) => {
    let removed = 0;
    let index = 0;
    while (index < line.length && removed < amount) {
      if (line[index] === " ") {
        removed += 1;
        index += 1;
      } else if (line[index] === "\t") {
        removed += 2;
        index += 1;
      } else {
        break;
      }
    }
    return line.slice(index);
  });
}

interface Marker {
  indent: number;
  ordered: boolean;
  start: number;
  text: string;
}

function matchMarker(line: string): Marker | null {
  const bullet = BULLET.exec(line);
  if (bullet) return { indent: indentOf(bullet[1]), ordered: false, start: 1, text: bullet[3] };
  const ordered = ORDERED.exec(line);
  if (ordered) {
    return { indent: indentOf(ordered[1]), ordered: true, start: Number(ordered[2]), text: ordered[3] };
  }
  return null;
}

function parseList(lines: string[], start: number): { block: Block; next: number } {
  const first = matchMarker(lines[start]) as Marker;
  const baseIndent = first.indent;
  const ordered = first.ordered;
  const items: ListItem[] = [];
  let i = start;

  while (i < lines.length) {
    // A blank line between items keeps the list together.
    while (i < lines.length && !lines[i].trim()) {
      let next = i + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      const peek = next < lines.length ? matchMarker(lines[next]) : null;
      if (peek && peek.indent === baseIndent && peek.ordered === ordered) i = next;
      else break;
    }

    const marker = matchMarker(lines[i]);
    if (!marker || marker.indent !== baseIndent || marker.ordered !== ordered) break;

    const continuation: string[] = [];
    i++;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        let next = i + 1;
        while (next < lines.length && !lines[next].trim()) next++;
        if (next < lines.length && indentOf(lines[next]) > baseIndent) {
          continuation.push("");
          i++;
          continue;
        }
        break;
      }
      if (indentOf(line) > baseIndent) {
        continuation.push(line);
        i++;
        continue;
      }
      break;
    }

    const dedented = dedent(continuation, baseIndent + 2);
    const task = TASK.exec(marker.text);
    items.push({
      text: (task ? task[2] : marker.text).trim(),
      task: task ? task[1].toLowerCase() === "x" : null,
      children: dedented.length ? parseBlocks(dedented) : [],
    });
  }

  return { block: { type: "list", ordered, start: first.start, items }, next: i };
}

function splitRow(line: string): string[] {
  let text = line.trim();
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|") && !text.endsWith("\\|")) text = text.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\\" && text[i + 1] === "|") {
      current += "|";
      i++;
      continue;
    }
    if (char === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  if (!line.includes("|")) return false;
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{1,}:?$/.test(cell));
}

function isTableStart(line: string, next: string): boolean {
  return line.includes("|") && isTableSeparator(next);
}

function parseTable(lines: string[], start: number): { block: Block; next: number } {
  const head = splitRow(lines[start]);
  const separator = splitRow(lines[start + 1]);
  const align: Align[] = separator.map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return null;
  });

  const rows: string[][] = [];
  let i = start + 2;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || !line.includes("|")) break;
    const cells = splitRow(line);
    while (cells.length < head.length) cells.push("");
    rows.push(cells.slice(0, head.length));
    i++;
  }

  return { block: { type: "table", align, head, rows }, next: i };
}
