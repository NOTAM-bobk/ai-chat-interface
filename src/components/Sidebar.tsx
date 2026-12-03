import { useEffect, useMemo, useRef, useState } from "react";
import type { Chat } from "../types";
import { formatRelativeTime, groupChats } from "../lib/dates";
import { CloseIcon, FlameIcon, GearIcon, Mascot, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "./icons";

interface SidebarProps {
  chats: Chat[];
  activeId: string | null;
  open: boolean;
  isMobile: boolean;
  bestStreak: number;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function Sidebar({
  chats,
  activeId,
  open,
  isMobile,
  bestStreak,
  onSelect,
  onNew,
  onDelete,
  onRename,
  onOpenSettings,
  onClose,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const cancelledRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const hidden = isMobile && !open;

  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? chats.filter(
          (chat) =>
            chat.title.toLowerCase().includes(term) ||
            chat.messages.some((message) => message.content.toLowerCase().includes(term)),
        )
      : chats;
    return groupChats(filtered);
  }, [chats, query]);

  useEffect(() => {
    if (isMobile && open) closeRef.current?.focus();
  }, [isMobile, open]);

  useEffect(() => {
    if (!isMobile || !open) return;
    const root = asideRef.current;
    if (!root) return;

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        root!.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  }, [isMobile, open]);

  function startRename(chat: Chat) {
    cancelledRef.current = false;
    setRenaming({ id: chat.id, value: chat.title });
  }

  function commitRename() {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setRenaming(null);
      return;
    }
    if (renaming) {
      const value = renaming.value.trim();
      if (value) onRename(renaming.id, value);
    }
    setRenaming(null);
  }

  return (
    <aside
      ref={asideRef}
      id="chat-sidebar"
      className={`sidebar${open ? " is-open" : ""}`}
      aria-label="Saved chats"
      aria-hidden={hidden ? true : undefined}
      inert={hidden}
    >
      <div className="sidebar-inner">
        <div className="sidebar-head">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Mascot />
            </span>
            <span className="brand-name">Aurora</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn sidebar-close"
            onClick={onClose}
            aria-label="Close chat history"
          >
            <CloseIcon />
          </button>
        </div>

        <button type="button" className="new-chat-button" onClick={onNew}>
          <PlusIcon />
          <span>New chat</span>
          <kbd>⌘⇧O</kbd>
        </button>

        <div className="search">
          <SearchIcon />
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Search chats"
            aria-label="Search chats"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              if (query) {
                event.preventDefault();
                setQuery("");
              }
            }}
          />
        </div>

        <nav className="chat-list" aria-label="Saved chats">
          {groups.length === 0 ? (
            <p className="side-empty">
              {chats.length === 0
                ? "No conversations yet. Your chats will appear here, saved on this device."
                : "No chats match that search."}
            </p>
          ) : (
            groups.map((group) => (
              <div className="group" key={group.label}>
                <p className="group-label">{group.label}</p>
                {group.chats.map((chat) => (
                  <div className={`chat-item${chat.id === activeId ? " is-active" : ""}`} key={chat.id}>
                    {renaming?.id === chat.id ? (
                      <form className="rename" onSubmit={(event) => event.preventDefault()}>
                        <input
                          autoFocus
                          value={renaming.value}
                          aria-label="Chat title"
                          onChange={(event) => setRenaming({ id: chat.id, value: event.target.value })}
                          onBlur={commitRename}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              event.currentTarget.blur();
                            }
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              cancelledRef.current = true;
                              event.currentTarget.blur();
                            }
                          }}
                        />
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="chat-select"
                          aria-current={chat.id === activeId ? "page" : undefined}
                          onClick={() => onSelect(chat.id)}
                        >
                          <span className="chat-title">{chat.title}</span>
                          <span className="chat-time">{formatRelativeTime(chat.updatedAt)}</span>
                        </button>
                        <div className="chat-actions">
                          <button
                            type="button"
                            className="icon-btn tiny"
                            aria-label={`Rename ${chat.title}`}
                            onClick={() => startRename(chat)}
                          >
                            <PencilIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-btn tiny danger"
                            aria-label={`Delete ${chat.title}`}
                            onClick={() => {
                              onDelete(chat.id);
                              window.setTimeout(() => searchRef.current?.focus(), 0);
                            }}
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
        </nav>

        <div className="sidebar-actions">
          <button type="button" className="side-action" onClick={onOpenSettings}>
            <GearIcon />
            <span>Settings</span>
          </button>
        </div>

        <div className="sidebar-foot">
          <p>
            <span className="dot" aria-hidden="true" />
            Saved in this browser
          </p>
          <p>
            <FlameIcon className="foot-flame" />
            Best streak · {bestStreak} {bestStreak === 1 ? "day" : "days"}
          </p>
          <p className="shortcut-hint">
            <kbd>⌘K</kbd> focus composer · <kbd>⌘⇧O</kbd> new chat
          </p>
        </div>
      </div>
    </aside>
  );
}
