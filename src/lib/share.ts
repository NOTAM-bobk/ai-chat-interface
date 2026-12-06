import type { Chat, Role } from "../types";
import { CONTEXT_TURN_LIMIT } from "./context";

export interface SharedMessage {
  role: Role;
  content: string;
  createdAt: number;
}

export interface SharedChat {
  v: 1;
  title: string;
  createdAt: number;
  messages: SharedMessage[];
}

export type ShareLink = { ok: true; url: string; payload: string; compressed: boolean } | { ok: false; reason: "empty" | "too-large" };

/** Chat apps and mail clients start truncating links somewhere around here. */
export const SHARE_URL_LIMIT = 4000;
export const SHARE_HASH = "#share=";
const SHARE_MESSAGE_LIMIT = 80;
const SHARE_CHAR_LIMIT = 40_000;

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

/** The portable, read-only shape of a conversation. */
export function toSharedChat(chat: Chat): SharedChat {
  const withText = chat.messages.filter((message) => message.content.trim().length > 0);
  let chars = 0;
  const kept: SharedMessage[] = [];

  for (let index = withText.length - 1; index >= 0; index -= 1) {
    if (kept.length >= SHARE_MESSAGE_LIMIT) break;
    const message = withText[index];
    if (kept.length >= CONTEXT_TURN_LIMIT) break;
    if (chars + message.content.length > SHARE_CHAR_LIMIT && kept.length > 0) break;
    kept.unshift({ role: message.role, content: message.content, createdAt: message.createdAt });
    chars += message.content.length;
  }

  return { v: 1, title: chat.title.slice(0, 200), createdAt: chat.createdAt, messages: kept };
}

export async function encodePayload(shared: SharedChat): Promise<{ payload: string; compressed: boolean }> {
  const bytes = utf8(JSON.stringify(shared));
  const packed = await deflate(bytes);
  if (packed) return { payload: `z${toBase64Url(packed)}`, compressed: true };
  return { payload: `u${toBase64Url(bytes)}`, compressed: false };
}

export async function decodeShare(payload: string): Promise<SharedChat | null> {
  if (!payload) return null;
  const kind = payload.startsWith("z") ? "z" : payload.startsWith("u") ? "u" : null;
  if (!kind) return null;

  const bytes = fromBase64Url(payload.slice(1));
  if (!bytes) return null;

  const body = kind === "z" ? await inflate(bytes) : bytes;
  if (!body) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  if (record.v !== 1 || typeof record.title !== "string" || !Array.isArray(record.messages)) return null;

  const messages: SharedMessage[] = [];
  for (const item of record.messages.slice(0, SHARE_MESSAGE_LIMIT * 2)) {
    if (typeof item !== "object" || item === null) continue;
    const message = item as Record<string, unknown>;
    if (typeof message.content !== "string") continue;
    const role: Role | null = message.role === "user" ? "user" : message.role === "assistant" ? "assistant" : null;
    if (!role) continue;
    messages.push({
      role,
      content: message.content.slice(0, 60_000),
      createdAt: typeof message.createdAt === "number" && Number.isFinite(message.createdAt) ? message.createdAt : Date.now(),
    });
  }
  if (messages.length === 0) return null;

  return {
    v: 1,
    title: record.title.trim().slice(0, 200) || "Shared conversation",
    createdAt: typeof record.createdAt === "number" && Number.isFinite(record.createdAt) ? record.createdAt : Date.now(),
    messages,
  };
}

export function shareUrl(payload: string, location: Pick<Location, "origin" | "pathname"> = window.location): string {
  return `${location.origin}${location.pathname}${SHARE_HASH}${payload}`;
}

/** Encodes a chat and refuses to return a URL that a chat client would truncate. */
export async function createShareLink(chat: Chat, location?: Pick<Location, "origin" | "pathname">): Promise<ShareLink> {
  const shared = toSharedChat(chat);
  if (shared.messages.length === 0) return { ok: false, reason: "empty" };

  const { payload, compressed } = await encodePayload(shared);
  const url = shareUrl(payload, location);
  if (url.length > SHARE_URL_LIMIT) return { ok: false, reason: "too-large" };
  return { ok: true, url, payload, compressed };
}
