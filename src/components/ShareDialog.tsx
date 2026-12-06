import { useEffect, useRef, useState } from "react";
import type { Chat } from "../types";
import { chatToMarkdown, chatToPlainText, copyText, downloadFile, slugify } from "../lib/utils";
import { createShareLink, toSharedChat } from "../lib/share";
import { CheckIcon, CopyIcon, DownloadIcon, ShareIcon, XIcon } from "./icons";
import { LinkIcon } from "./transcriptIcons";

interface ShareDialogProps {
  chat: Chat;
  onClose: () => void;
  onNotify: (message: string) => void;
}

type Copied = "link" | "text" | "markdown" | null;

export function ShareDialog({ chat, onClose, onNotify }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timerRef = useRef<number | null>(null);
  const [copied, setCopied] = useState<Copied>(null);
  const [busy, setBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function flash(kind: Exclude<Copied, null>) {
    setCopied(kind);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(null), 1600);
  }

  async function copyLink() {
    setLinkError(null);
    setBusy(true);
    const link = await createShareLink(chat);
    setBusy(false);

    if (!link.ok) {
      if (link.reason === "empty") {
        onNotify("There’s nothing to share yet — send a message first.");
        return;
      }
      const chars = chat.messages.reduce((total, message) => total + message.content.length, 0);
      setLinkError(
        `This conversation is too long for a link (${chars.toLocaleString()} characters). Chat apps cut long URLs off, so the link would arrive broken. Download the transcript instead — the buttons below still work.`,
      );
      return;
    }

    const ok = await copyText(link.url);
    if (!ok) {
      onNotify("Couldn’t copy the link to the clipboard.");
      return;
    }
    flash("link");
  }

  async function copyTranscript() {
    const ok = await copyText(chatToPlainText(chat));
    if (!ok) {
      onNotify("Couldn’t copy to the clipboard.");
      return;
    }
    flash("text");
  }

  async function copyMarkdown() {
    const ok = await copyText(chatToMarkdown(chat));
    if (!ok) {
      onNotify("Couldn’t copy to the clipboard.");
      return;
    }
    flash("markdown");
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: chat.title, text: chatToPlainText(chat) });
    } catch {
      /* The share sheet was dismissed — nothing to report. */
    }
  }

  function downloadMarkdown() {
    downloadFile(`${slugify(chat.title)}.md`, chatToMarkdown(chat), "text/markdown;charset=utf-8");
    onNotify("Transcript downloaded.");
  }

  function downloadJson() {
    downloadFile(`${slugify(chat.title)}.json`, JSON.stringify(toSharedChat(chat), null, 2), "application/json");
    onNotify("Conversation exported as JSON.");
  }

  return (
    <dialog
      ref={dialogRef}
      className="share-dialog"
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="share-sheet">
        <header className="share-head">
          <span className="share-mark" aria-hidden="true">
            <ShareIcon />
          </span>
          <div>
            <h2 id="share-title">Share this chat</h2>
            <p>{chat.title}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close share dialog">
            <XIcon />
          </button>
        </header>

        <div className="share-list">
          <button type="button" className="share-option" onClick={() => void copyLink()} disabled={busy}>
            <span className="share-option-icon" aria-hidden="true">
              {copied === "link" ? <CheckIcon /> : <LinkIcon />}
            </span>
            <span className="share-option-text">
              <span className="share-option-title">{copied === "link" ? "Link copied" : "Copy share link"}</span>
              <span className="share-option-desc">A read-only copy that opens in this app</span>
            </span>
          </button>

          {linkError ? (
            <p className="share-error" role="alert">
              {linkError}
            </p>
          ) : null}

          <button type="button" className="share-option" onClick={() => void copyTranscript()}>
            <span className="share-option-icon" aria-hidden="true">
              {copied === "text" ? <CheckIcon /> : <CopyIcon />}
            </span>
            <span className="share-option-text">
              <span className="share-option-title">Copy conversation</span>
              <span className="share-option-desc">Plain text, ready to paste anywhere</span>
            </span>
          </button>

          <button type="button" className="share-option" onClick={() => void copyMarkdown()}>
            <span className="share-option-icon" aria-hidden="true">
              {copied === "markdown" ? <CheckIcon /> : <CopyIcon />}
            </span>
            <span className="share-option-text">
              <span className="share-option-title">Copy as Markdown</span>
              <span className="share-option-desc">Keeps the headings and formatting</span>
            </span>
          </button>

          {canNativeShare ? (
            <button type="button" className="share-option" onClick={() => void nativeShare()}>
              <span className="share-option-icon" aria-hidden="true">
                <ShareIcon />
              </span>
              <span className="share-option-text">
                <span className="share-option-title">Share with…</span>
                <span className="share-option-desc">Send through your device’s share sheet</span>
              </span>
            </button>
          ) : null}

          <button type="button" className="share-option" onClick={downloadMarkdown}>
            <span className="share-option-icon" aria-hidden="true">
              <DownloadIcon />
            </span>
            <span className="share-option-text">
              <span className="share-option-title">Download .md</span>
              <span className="share-option-desc">Save the transcript as Markdown</span>
            </span>
          </button>

          <button type="button" className="share-option" onClick={downloadJson}>
            <span className="share-option-icon" aria-hidden="true">
              <DownloadIcon />
            </span>
            <span className="share-option-text">
              <span className="share-option-title">Download .json</span>
              <span className="share-option-desc">The same payload the link would carry</span>
            </span>
          </button>
        </div>

        <p className="share-note">
          Chats live in this browser. A share link carries an encoded copy of this conversation — anyone who opens it
          sees a read-only transcript and can continue it in their own browser.
        </p>
      </div>
    </dialog>
  );
}
