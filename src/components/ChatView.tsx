import { useEffect, useRef, useState } from "react";
import type { Chat, Message, Mode } from "../types";
import { modelName } from "../types";
import { formatClock, formatFullDate } from "../lib/dates";
import { copyText } from "../lib/utils";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  GlobeIcon,
  Mascot,
  RefreshIcon,
  ShareIcon,
  TrashIcon,
} from "./icons";
import { RichText } from "./RichText";
import { ShareDialog } from "./ShareDialog";

interface ChatViewProps {
  chat: Chat;
  streamingId: string | null;
  searchingId: string | null;
  mode: Mode;
  modelId: string;
  onRegenerate: (messageId: string) => void;
  onExport: () => void;
  onDelete: () => void;
  onNotify: (message: string) => void;
}

export function ChatView({
  chat,
  streamingId,
  searchingId,
  mode,
  modelId,
  onRegenerate,
  onExport,
  onDelete,
  onNotify,
}: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const userCountRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const onScroll = () => {
      stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const userCount = chat.messages.filter((message) => message.role === "user").length;
    if (userCount > userCountRef.current) stickRef.current = true;
    userCountRef.current = userCount;
    if (stickRef.current) element.scrollTop = element.scrollHeight;
  }, [chat.messages, streamingId, searchingId]);

  useEffect(() => {
    stickRef.current = true;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [chat.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  return (
    <section className="chat-view" aria-label="Conversation">
      <header className="chat-head">
        <div className="chat-head-text">
          <h1 title={chat.title}>{chat.title}</h1>
          <p>
            {chat.messages.length} {chat.messages.length === 1 ? "message" : "messages"} · {mode} ·{" "}
            {modelName(modelId)}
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
            onClick={onExport}
            aria-label="Export chat as Markdown"
            title="Export as Markdown"
          >
            <DownloadIcon />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            onClick={onDelete}
            aria-label="Delete this chat"
            title="Delete chat"
          >
            <TrashIcon />
          </button>
        </div>
      </header>

      <p className="sr-only" aria-live="polite">
        {streamingId ? "Aurora is replying…" : "Reply ready."}
      </p>

      <div
        className="thread"
        ref={scrollRef}
        role="log"
        aria-live="off"
        aria-busy={streamingId !== null}
        aria-label="Messages"
      >
        {chat.messages.map((message, index) => {
          const isStreaming = streamingId === message.id;
          const isSearching = searchingId === message.id;
          const isLast = index === chat.messages.length - 1;
          return (
            <article className={`msg msg--${message.role}`} key={message.id}>
              {message.role === "assistant" ? (
                <div className="avatar" aria-hidden="true">
                  <Mascot />
                </div>
              ) : null}
              <div className="msg-body">
                <div className="bubble" title={formatFullDate(message.createdAt)}>
                  {message.role === "assistant" ? (
                    <>
                      {message.content ? (
                        <RichText text={message.content} streaming={isStreaming} />
                      ) : isSearching ? (
                        <span className="searching" aria-label="Searching the web">
                          <GlobeIcon />
                          Searching the web…
                        </span>
                      ) : isStreaming ? (
                        <span className="typing" aria-label="Aurora is writing">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : null}
                      {message.sources && message.sources.length > 0 ? (
                        <div className="sources">
                          <span className="sources-label">
                            <GlobeIcon />
                            {message.sources.length} {message.sources.length === 1 ? "source" : "sources"}
                          </span>
                          <ol className="sources-list">
                            {message.sources.map((source, sourceIndex) => (
                              <li key={`${source.url}-${sourceIndex}`}>
                                <a href={source.url} target="_blank" rel="noreferrer noopener">
                                  {source.title}
                                </a>
                              </li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                      {message.error ? <p className="reply-error">{message.error}</p> : null}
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
                  <time dateTime={new Date(message.createdAt).toISOString()}>{formatClock(message.createdAt)}</time>
                  {message.stopped ? <span className="msg-status">stopped</span> : null}
                  {message.content ? (
                    <button
                      type="button"
                      className="icon-btn tiny"
                      onClick={() => handleCopy(message)}
                      aria-label={message.role === "user" ? "Copy your message" : "Copy reply"}
                    >
                      {copiedId === message.id ? <CheckIcon /> : <CopyIcon />}
                    </button>
                  ) : null}
                  {message.role === "assistant" && isLast && !isStreaming ? (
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
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {shareOpen ? (
        <ShareDialog chat={chat} onClose={() => setShareOpen(false)} onNotify={onNotify} />
      ) : null}
    </section>
  );
}
