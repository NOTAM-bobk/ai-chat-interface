import { Fragment, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Feedback, Chat, Message } from "../types";
import { modelName } from "../types";
import { formatClock, formatFullDate } from "../lib/dates";
import { copyText } from "../lib/utils";
import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  MoreIcon,
  PencilIcon,
  RefreshIcon,
  ShareIcon,
  TrashIcon,
} from "./icons";
import { ArrowDownIcon, PinIcon, ThumbsDownIcon, ThumbsUpIcon } from "./transcriptIcons";
import { RichText } from "./RichText";
import { ActionMenu } from "./ActionMenu";
import { countdownLabel, retryHint, shouldAutoRetry } from "../lib/retry";
const ShareDialog = lazy(async () => {
  const module = await import("./ShareDialog");
  return { default: module.ShareDialog };
});

import "../transcript.css";
import "../panels.css";

interface ChatViewProps {
  chat: Chat;
  streamingId: string | null;
  searchingId: string | null;
  modelId: string;
  onRegenerate: (messageId: string) => void;
  onEdit: (messageId: string, content: string) => void;
  onFeedback: (messageId: string, value: Feedback) => void;
  onTogglePin: () => void;
  onExport: () => void;
  onDelete: () => void;
  onNotify: (message: string) => void;
  onRetry: (messageId: string) => void;
  onRename: (title: string) => void;
  /** Bumped by `/rename` to open the title field. */
  renamingSignal: number;
  /** The provider has sent nothing for a while. */
  stalled: boolean;
}

/** How close to the bottom counts as “following along”. */
const STICK_PX = 80;

/**
 * A failed reply retries itself with backoff while the provider is rate limited,
 * counting down in place, then hands control back to the reader.
 */
function RetryNotice({
  message,
  streaming,
  onRetry,
}: {
  message: Message;
  streaming: boolean;
  onRetry: (messageId: string) => void;
}) {
  const retryAt = message.retryAt ?? 0;
  const attempt = message.retryAttempt ?? 0;
  const auto = retryAt > 0 && shouldAutoRetry(attempt);
  const [left, setLeft] = useState(() =>
    retryAt ? Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)) : 0,
  );
  const firedRef = useRef(0);

  useEffect(() => {
    if (!retryAt) {
      setLeft(0);
      return;
    }
    const tick = () => setLeft(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  useEffect(() => {
    if (!auto || left > 0 || streaming) return;
    if (firedRef.current === retryAt) return;
    firedRef.current = retryAt;
    onRetry(message.id);
  }, [auto, left, retryAt, streaming, onRetry, message.id]);

  return (
    <div className="reply-retry">
      <p className="reply-error">{message.error}</p>
      <p className="reply-retry-hint">{retryHint(retryAt > 0)}</p>
      <div className="reply-retry-actions">
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => onRetry(message.id)}
          disabled={left > 0 || streaming}
        >
          {left > 0 ? countdownLabel(left) : "Retry"}
        </button>
        {auto && left === 0 ? <span className="retry-auto">Sending again…</span> : null}
      </div>
    </div>
  );
}

export function ChatView({
  chat,
  streamingId,
  searchingId,
  modelId,
  onRegenerate,
  onEdit,
  onFeedback,
  onTogglePin,
  onExport,
  onDelete,
  onNotify,
  onRetry,
  onRename,
  renamingSignal,
  stalled,
}: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const userCountRef = useRef(chat.messages.filter((message) => message.role === "user").length);
  const copyTimerRef = useRef<number | null>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const skipRenameBlurRef = useRef(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(chat.title);

  useEffect(() => {
    if (renamingSignal > 0) {
      skipRenameBlurRef.current = false;
      setTitleDraft(chat.title);
      setRenaming(true);
    }
  }, [renamingSignal, chat.title]);

  useEffect(() => {
    if (!renaming) return;
    const node = renameRef.current;
    node?.focus();
    node?.select();
  }, [renaming]);

  function commitRename() {
    if (skipRenameBlurRef.current) {
      skipRenameBlurRef.current = false;
      return;
    }
    const next = titleDraft.trim();
    setRenaming(false);
    if (next && next !== chat.title) onRename(next.slice(0, 120));
    window.requestAnimationFrame(() => renameButtonRef.current?.focus());
  }

  function cancelRename() {
    skipRenameBlurRef.current = true;
    setRenaming(false);
    setTitleDraft(chat.title);
    window.requestAnimationFrame(() => renameButtonRef.current?.focus());
  }

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    const near = distance <= STICK_PX;
    if (near !== stickRef.current) {
      stickRef.current = near;
      setShowJump(!near);
    }
  }

  // Follow the stream only while the reader is still at the bottom, and scroll a
  // freshly sent message to its own start instead of the very end.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const userCount = chat.messages.filter((message) => message.role === "user").length;
    const grew = userCount > userCountRef.current;
    userCountRef.current = userCount;

    if (grew) {
      stickRef.current = true;
      setShowJump(false);
      const mine = element.querySelectorAll<HTMLElement>('[data-role="user"]');
      const latest = mine[mine.length - 1];
      if (latest) {
        const top = latest.getBoundingClientRect().top - element.getBoundingClientRect().top;
        element.scrollTop += top - 8;
      }
      return;
    }

    if (stickRef.current) element.scrollTop = element.scrollHeight;
  }, [chat.messages, streamingId, searchingId]);

  // Switching conversations lands at the bottom before the first paint, so there
  // is no visible jump from the previous chat's scroll offset.
  useLayoutEffect(() => {
    stickRef.current = true;
    setShowJump(false);
    setEditing(null);
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [chat.id]);

  useEffect(() => {
    const node = editRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 320)}px`;
  }, [editing?.text, editing?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  function jumpToLatest() {
    const element = scrollRef.current;
    if (!element) return;
    stickRef.current = true;
    setShowJump(false);
    element.scrollTo({ top: element.scrollHeight, behavior: streamingId ? "auto" : "smooth" });
  }

  async function handleCopy(message: Message) {
    const copied = await copyText(message.content);
    if (!copied) {
      onNotify("Couldn’t copy to the clipboard.");
      return;
    }
    setCopiedId(message.id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1400);
  }

  function startEditing(message: Message) {
    setEditing({ id: message.id, text: message.content });
  }

  function cancelEditing() {
    if (!editing) {
      setEditing(null);
      return;
    }
    const messageId = editing.id;
    setEditing(null);
    // The edit button is unmounted while the editor is open, so focus the new
    // one once it is back in the DOM.
    window.requestAnimationFrame(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        `[data-msg-id="${messageId}"] button[aria-label="Edit your message"]`,
      );
      trigger?.focus();
    });
  }

  // A reply can point back at the first message that was actually sent; the
  // notice belongs above that message, not above the reply.
  const cutPoints = new Map<string, number>();
  for (const message of chat.messages) {
    if (message.contextFrom && (message.contextDropped ?? 0) > 0) {
      cutPoints.set(message.contextFrom, Math.max(cutPoints.get(message.contextFrom) ?? 0, message.contextDropped ?? 0));
    }
  }

  function saveEditing() {
    if (!editing) return;
    const text = editing.text.trim();
    if (!text) return;
    setEditing(null);
    onEdit(editing.id, text);
  }

  return (
    <section className="chat-view" aria-label="Conversation">
      <header className="chat-head">
        <div className="chat-head-text">
          {renaming ? (
            <form
              className="chat-rename"
              onSubmit={(event) => {
                event.preventDefault();
                commitRename();
              }}
            >
              <label className="sr-only" htmlFor="chat-title">
                Chat title
              </label>
              <input
                id="chat-title"
                ref={renameRef}
                value={titleDraft}
                maxLength={120}
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    cancelRename();
                  }
                }}
              />
              <span className="chat-rename-hint">Enter to save · Esc to cancel</span>
            </form>
          ) : (
            <h1 title={chat.title}>
              <button
                ref={renameButtonRef}
                type="button"
                className="chat-title-btn"
                onClick={() => {
                  skipRenameBlurRef.current = false;
                  setTitleDraft(chat.title);
                  setRenaming(true);
                }}
                aria-label={`Rename chat: ${chat.title}`}
              >
                {chat.title}
              </button>
            </h1>
          )}
          <p>
            {chat.messages.length} {chat.messages.length === 1 ? "message" : "messages"} ·{" "}
            {modelName(modelId)}
            {stalled ? <span className="chat-stalled"> · waiting for the provider</span> : null}
          </p>
        </div>
        <div className="chat-head-actions">
          <button
            type="button"
            className="share-button"
            onClick={() => setShareOpen(true)}
            aria-label="Share this chat"
          >
            <ShareIcon />
            <span>Share</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="More chat actions"
            title="More actions"
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            onClick={(event) => {
              if (menu) {
                setMenu(null);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              setMenu({ x: rect.right - 188, y: rect.bottom + 6 });
            }}
          >
            <MoreIcon />
          </button>
        </div>
      </header>

      <ActionMenu
        open={menu !== null}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        label="Chat actions"
        actions={[
          {
            label: chat.pinned ? "Unpin from top" : "Pin to top",
            icon: <PinIcon filled={chat.pinned} />,
            onSelect: onTogglePin,
          },
          { label: "Export as Markdown", icon: <ShareIcon />, onSelect: onExport },
          { label: "Delete chat", icon: <TrashIcon />, danger: true, onSelect: onDelete },
        ]}
        onClose={() => setMenu(null)}
      />

      <p className="sr-only" aria-live="polite">
        {streamingId ? "Replying…" : "Reply ready."}
      </p>

      <div
        className="thread"
        ref={scrollRef}
        role="log"
        aria-live="off"
        aria-busy={streamingId !== null}
        aria-label="Messages"
        onScroll={handleScroll}
      >
        {chat.messages.map((message, index) => {
          const isStreaming = streamingId === message.id;
          const isFinal = index === chat.messages.length - 1;
          const isSearching = searchingId === message.id;
          const isEditing = editing?.id === message.id;
          const isAssistant = message.role === "assistant";

          const cutHere = cutPoints.get(message.id) ?? 0;

          return (
            <Fragment key={message.id}>
            {cutHere ? (
              <div className="context-cut" role="note">
                Earlier messages aren’t included in this reply
                {cutHere === 1 ? " (1 older message)" : ` (${cutHere} older messages)`}.
              </div>
            ) : null}
            <article
              className={`msg msg--${message.role}`}
              data-role={message.role}
              data-msg-id={message.id}
            >
              <div className="msg-body">
                {isEditing ? (
                  <form
                    className="msg-edit"
                    onSubmit={(event) => {
                      event.preventDefault();
                      saveEditing();
                    }}
                  >
                    <label className="sr-only" htmlFor={`edit-${message.id}`}>
                      Edit your message
                    </label>
                    <textarea
                      id={`edit-${message.id}`}
                      ref={editRef}
                      value={editing.text}
                      autoFocus
                      rows={1}
                      onChange={(event) => setEditing({ id: message.id, text: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          cancelEditing();
                        } else if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          saveEditing();
                        }
                      }}
                    />
                    <div className="msg-edit-actions">
                      <button type="button" className="btn" onClick={cancelEditing}>
                        Cancel
                      </button>
                      <button type="submit" className="btn btn--primary" disabled={!editing.text.trim()}>
                        Save &amp; regenerate
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="bubble" title={formatFullDate(message.createdAt)}>
                      {isAssistant ? (
                        <>
                          {message.content ? (
                            <RichText text={message.content} streaming={isStreaming} />
                          ) : isSearching ? (
                            <span className="searching" aria-label="Searching the web">
                              <GlobeIcon />
                              Searching the web…
                            </span>
                          ) : isStreaming ? (
                            <span className="typing" aria-label="Assistant is writing">
                              <i />
                              <i />
                              <i />
                            </span>
                          ) : null}
                          {message.sources && message.sources.length > 0 ? (
                            <div className="sources">
                              <span className="sources-label">
                                <GlobeIcon />
                                {message.sources.length}{" "}
                                {message.sources.length === 1 ? "source" : "sources"}
                              </span>
                              <ol className="sources-list">
                                {message.sources.map((source, sourceIndex) => (
                                  <li key={`${source.url}-${sourceIndex}`}>
                                    <a href={source.url} target="_blank" rel="noopener noreferrer">
                                      {source.title}
                                    </a>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          ) : null}
                          {message.error ? (
                            <RetryNotice
                              message={message}
                              streaming={streamingId !== null}
                              onRetry={onRetry}
                            />
                          ) : null}
                          {!message.content && !message.error && !isStreaming && !isSearching ? (
                            <p className="reply-stopped">Reply stopped.</p>
                          ) : null}
                        </>
                      ) : (
                        <>
                          {message.attachments && message.attachments.length > 0 ? (
                            <ul className="msg-files" aria-label="Attached files">
                              {message.attachments.map((attachment) => (
                                <li key={attachment.id} className="msg-file">
                                  {attachment.kind === "image" ? "Image" : "File"} · {attachment.name}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          <p className="user-text">{message.content}</p>
                        </>
                      )}
                    </div>

                    <div className="msg-actions">
                      <time dateTime={new Date(message.createdAt).toISOString()}>
                        {formatClock(message.createdAt)}
                      </time>
                      {message.stopped ? <span className="msg-status">stopped</span> : null}

                      <div
                        className="msg-tools"
                        role="group"
                        aria-label={isAssistant ? "Reply actions" : "Message actions"}
                      >
                        {message.content ? (
                          <button
                            type="button"
                            className="icon-btn tiny"
                            onClick={() => handleCopy(message)}
                            aria-label={copiedId === message.id ? "Copied" : isAssistant ? "Copy reply" : "Copy your message"}
                            title="Copy"
                          >
                            {copiedId === message.id ? <CheckIcon /> : <CopyIcon />}
                          </button>
                        ) : null}

                        {isAssistant ? (
                          <>
                            <button
                              type="button"
                              className={`icon-btn tiny${message.feedback === "up" ? " is-on" : ""}`}
                              onClick={() => onFeedback(message.id, "up")}
                              aria-label="Good reply"
                              aria-pressed={message.feedback === "up"}
                              title="Good reply"
                            >
                              <ThumbsUpIcon />
                            </button>
                            <button
                              type="button"
                              className={`icon-btn tiny${message.feedback === "down" ? " is-on" : ""}`}
                              onClick={() => onFeedback(message.id, "down")}
                              aria-label="Bad reply"
                              aria-pressed={message.feedback === "down"}
                              title="Bad reply"
                            >
                              <ThumbsDownIcon />
                            </button>
                            {isFinal && isAssistant && streamingId === null ? (
                              <button
                                type="button"
                                className="icon-btn tiny"
                                onClick={() => onRegenerate(message.id)}
                                aria-label="Regenerate reply"
                                title="Regenerate"
                              >
                                <RefreshIcon />
                              </button>
                            ) : null}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn tiny"
                            onClick={() => startEditing(message)}
                            aria-label="Edit your message"
                            title="Edit"
                          >
                            <PencilIcon />
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </article>
            </Fragment>
          );
        })}
      </div>

      {showJump ? (
        <button
          type="button"
          className="jump-latest"
          onClick={jumpToLatest}
          aria-label="Jump to the latest message"
        >
          <ArrowDownIcon />
          <span>Jump to latest</span>
        </button>
      ) : null}

      <Suspense fallback={null}>
        {shareOpen ? (
          <ShareDialog chat={chat} onClose={() => setShareOpen(false)} onNotify={onNotify} />
        ) : null}
      </Suspense>
    </section>
  );
}
