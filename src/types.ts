export type Role = "user" | "assistant";

/** Local thumbs feedback attached to a reply. */
export type Feedback = "up" | "down";

export interface Attachment {
  id: string;
  name: string;
  kind: "image" | "text";
  mime: string;
  size: number;
  /** Base64 data URL for images. Kept in memory only — never persisted. */
  dataUrl?: string;
  /** Extracted text for documents. Kept in memory only — never persisted. */
  text?: string;
}

export interface SourceRef {
  title: string;
  url: string;
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  stopped?: boolean;
  pending?: boolean;
  error?: string;
  /** Web pages the reply was grounded in. */
  sources?: SourceRef[];
  /** Local thumbs feedback, persisted with the chat. */
  feedback?: Feedback;
  /** File names attached to a user message. */
  attachments?: Attachment[];
  /** First message that was actually sent as context for this reply. */
  contextFrom?: string;
  /** How many older messages were left out of this reply. */
  contextDropped?: number;
}

export interface ChatTurn {
  /** Present when the turn comes from a stored message. */
  id?: string;
  role: Role;
  content: string;
  attachments?: Attachment[];
}

export interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
  /** Pinned chats sit at the top of the sidebar in a stable order. */
  pinned?: boolean;
  pinnedAt?: number;
}
