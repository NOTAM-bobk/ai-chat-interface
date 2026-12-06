import type { SharedChat } from "../lib/share";
import { formatFullDate } from "../lib/dates";
import { RichText } from "./RichText";
import "../panels.css";

interface SharedViewProps {
  shared: SharedChat;
  onContinue: () => void;
  onDismiss: () => void;
}

export function SharedView({ shared, onContinue, onDismiss }: SharedViewProps) {
  return (
    <div className="shared-view">
      <header className="shared-bar">
        <span className="shared-bar-title" title={shared.title}>
          {shared.title}
        </span>
        <span className="shared-tag">Read-only</span>
        <button type="button" className="btn" onClick={onDismiss}>
          Start my own chat
        </button>
      </header>

      <main className="shared-body" aria-label="Shared conversation">
        <p className="shared-role">
          Shared conversation · {shared.messages.length} {shared.messages.length === 1 ? "message" : "messages"}
        </p>

        {shared.messages.map((message, index) => (
          <article className={`msg msg--${message.role}`} key={`${message.createdAt}-${index}`}>
            <div className="msg-body">
              <div className="bubble">
                {message.role === "assistant" ? (
                  <RichText text={message.content} />
                ) : (
                  <span className="user-text">{message.content}</span>
                )}
              </div>
              <div className="msg-actions">
                <time>{formatFullDate(message.createdAt)}</time>
              </div>
            </div>
          </article>
        ))}

        <div className="shared-cta">
          <button type="button" className="btn btn--primary" onClick={onContinue}>
            Continue this conversation
          </button>
        </div>
        <p className="shared-note">
          Continuing copies this transcript into your browser as a normal chat. You can edit it, and the person who
          shared it keeps their own copy.
        </p>
      </main>
    </div>
  );
}

export function SharedUnavailable({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="shared-view">
      <div className="shared-empty" role="alert">
        <h1>This link can’t be opened</h1>
        <p>
          The share code is incomplete or damaged — chat apps sometimes cut long links short. Ask the sender to share
          it again, or send a transcript instead.
        </p>
        <button type="button" className="btn btn--primary" onClick={onDismiss}>
          Start a new chat
        </button>
      </div>
    </div>
  );
}
