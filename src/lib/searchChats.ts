import type { Chat } from "../types";

export interface Segment {
  text: string;
  match: boolean;
}

export interface ChatMatch {
  chat: Chat;
  title: Segment[];
  snippet: Segment[] | null;
}

/** Splits text into plain and matching runs, case-insensitively. */
export function splitMatches(text: string, query: string): Segment[] {
  const term = query.trim();
  if (!term) return [{ text, match: false }];

  const haystack = text.toLowerCase();
  const needle = term.toLowerCase();
  const segments: Segment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const at = haystack.indexOf(needle, cursor);
    if (at < 0) break;
    if (at > cursor) segments.push({ text: text.slice(cursor, at), match: false });
    segments.push({ text: text.slice(at, at + needle.length), match: true });
    cursor = at + needle.length;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** A one-line window around the first body match, with every hit highlighted. */
export function buildSnippet(content: string, query: string, radius = 58): Segment[] | null {
  const term = query.trim();
  if (!term) return null;

  const text = collapse(content);
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return null;

  const start = Math.max(0, at - radius);
  const end = Math.min(text.length, at + term.length + radius);
  const window = text.slice(start, end);
  const segments = splitMatches(window, term);

  if (start > 0) segments.unshift({ text: "…", match: false });
  if (end < text.length) segments.push({ text: "…", match: false });
  return segments;
}

/** Chats matching the query in the title or any message, best matches first. */
export function matchChats(chats: Chat[], query: string): ChatMatch[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];

  const matches: (ChatMatch & { titleHit: boolean })[] = [];

  for (const chat of chats) {
    const titleHit = chat.title.toLowerCase().includes(term);
    let snippet: Segment[] | null = null;

    if (!titleHit) {
      for (const message of chat.messages) {
        snippet = buildSnippet(message.content, term);
        if (snippet) break;
      }
      if (!snippet) continue;
    }

    matches.push({ chat, title: splitMatches(chat.title, term), snippet, titleHit });
  }

  return matches
    .sort((a, b) => Number(b.titleHit) - Number(a.titleHit) || b.chat.updatedAt - a.chat.updatedAt)
    .map(({ chat, title, snippet }) => ({ chat, title, snippet }));
}
