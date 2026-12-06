import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Chat } from "../types";
import { groupChats } from "../lib/dates";
import { matchChats } from "../lib/searchChats";
import {
  CloseIcon,
  DownloadIcon,
  GearIcon,
  MoreIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
  TrashIcon,
} from "./icons";
import { PinIcon } from "./transcriptIcons";
import { ActionMenu, type MenuAction } from "./ActionMenu";
import { NetworkMenu } from "./NetworkMenu";
import "../panels.css";

interface SidebarProps {
  chats: Chat[];
  activeId: string | null;
  open: boolean;
  isMobile: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onShare: (id: string) => void;
  onExport: (id: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

interface MenuState {
  chatId: string;
  x: number;
  y: number;
}

export function Sidebar({
  chats,
  activeId,
  open,
  isMobile,
  searchRef,
  onSelect,
  onNew,
  onDelete,
  onRename,
  onTogglePin,
  onShare,
  onExport,
  onOpenSettings,
  onClose,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const cancelledRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const hidden = isMobile && !open;
  const searching = query.trim().length > 0;
  const matches = useMemo(() => matchChats(chats, query), [chats, query]);
  const groups = useMemo(() => groupChats(chats), [chats]);
  const menuChat = menu ? chats.find((chat) => chat.id === menu.chatId) ?? null : null;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, matches.length - 1)));
  }, [matches.length]);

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

  // The drawer owns the page while it is open, so the thread behind it cannot scroll.
  useEffect(() => {
    if (!isMobile || !open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isMobile, open]);

  useEffect(() => {
    if (isMobile && !open) setMenu(null);
  }, [isMobile, open]);

  function focusRow(id: string) {
    window.requestAnimationFrame(() => {
      document.getElementById(`chat-row-${id}`)?.focus();
    });
  }

  function selectChat(id: string) {
    onSelect(id);
    if (searching) setQuery("");
  }

  function startRename(chat: Chat) {
    cancelledRef.current = false;
    setRenaming({ id: chat.id, value: chat.title });
  }

  function finishRename() {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setRenaming(null);
      return;
    }
    const target = renaming;
    if (!target) return;
    const value = target.value.trim();
    if (value && value !== chats.find((chat) => chat.id === target.id)?.title) onRename(target.id, value);
    setRenaming(null);
    focusRow(target.id);
  }

  function cancelRename() {
    cancelledRef.current = true;
    const id = renaming?.id;
    setRenaming(null);
    if (id) focusRow(id);
  }

  function openMenu(chat: Chat, element: HTMLButtonElement) {
    if (menu?.chatId === chat.id) {
      setMenu(null);
      return;
    }
    const rect = element.getBoundingClientRect();
    setMenu({ chatId: chat.id, x: rect.right - 188, y: rect.bottom + 6 });
  }

  const menuActions: MenuAction[] = menuChat
    ? [
        {
          label: menuChat.pinned ? "Unpin from top" : "Pin to top",
          icon: <PinIcon filled={menuChat.pinned} />,
          onSelect: () => onTogglePin(menuChat.id),
        },
        { label: "Rename", icon: <PencilIcon />, onSelect: () => startRename(menuChat) },
        { label: "Share", icon: <ShareIcon />, onSelect: () => onShare(menuChat.id) },
        { label: "Export", icon: <DownloadIcon />, onSelect: () => onExport(menuChat.id) },
        { label: "Delete", icon: <TrashIcon />, danger: true, onSelect: () => onDelete(menuChat.id) },
      ]
    : [];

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
          <NetworkMenu />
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
          <kbd>⌘N</kbd>
        </button>

        <div className="search">
          <SearchIcon />
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Search chats"
            aria-label="Search chats"
            aria-controls={searching ? "chat-search-results" : undefined}
            aria-activedescendant={searching && matches.length > 0 ? `chat-result-${matches[activeIndex]?.chat.id}` : undefined}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                if (matches.length === 0) return;
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActiveIndex((current) => (current + step + matches.length) % matches.length);
                return;
              }
              if (event.key === "Enter") {
                if (!searching || matches.length === 0) return;
                event.preventDefault();
                selectChat(matches[activeIndex]?.chat.id ?? matches[0].chat.id);
                return;
              }
              if (event.key !== "Escape") return;
              if (query) {
                event.preventDefault();
                event.stopPropagation();
                setQuery("");
              }
            }}
          />
        </div>

        {searching ? (
          <div className="search-results" id="chat-search-results" role="list" aria-label="Search results">
            {matches.length === 0 ? (
              <div className="search-empty" role="status">
                <p className="side-empty">
                  No chats match <strong>“{query.trim()}”</strong>. Try a shorter word, or clear the search to see
                  everything.
                </p>
                <button type="button" onClick={() => setQuery("")}>
                  Clear search
                </button>
              </div>
            ) : (
              matches.map((match, index) => (
                <div role="listitem" key={match.chat.id}>
                  <button
                    type="button"
                    id={`chat-result-${match.chat.id}`}
                    className={`search-hit${index === activeIndex ? " is-active" : ""}`}
                    aria-current={match.chat.id === activeId ? "page" : undefined}
                    onMouseEnter={() => setActiveIndex(index)}
                    onFocus={() => setActiveIndex(index)}
                    onClick={() => selectChat(match.chat.id)}
                  >
                    <span className="hit-title">
                      {match.title.map((segment, segmentIndex) =>
                        segment.match ? (
                          <mark key={segmentIndex}>{segment.text}</mark>
                        ) : (
                          <span key={segmentIndex}>{segment.text}</span>
                        ),
                      )}
                    </span>
                    {match.snippet ? (
                      <span className="hit-text">
                        {match.snippet.map((segment, segmentIndex) =>
                          segment.match ? (
                            <mark key={segmentIndex}>{segment.text}</mark>
                          ) : (
                            <span key={segmentIndex}>{segment.text}</span>
                          ),
                        )}
                      </span>
                    ) : null}
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <nav className="chat-list" aria-label="Saved chats">
            {groups.length === 0 ? (
              <p className="side-empty">No chats yet. Your first conversation will appear here.</p>
            ) : (
              groups.map((group) => (
                <div className="group" key={group.id} role="group" aria-labelledby={`group-${group.id}`}>
                  <h3 className="group-label" id={`group-${group.id}`}>
                    {group.label}
                  </h3>
                  {group.chats.map((chat) => (
                    <div className={`chat-item${chat.id === activeId ? " is-active" : ""}`} key={chat.id}>
                      {renaming?.id === chat.id ? (
                        <form
                          className="rename"
                          onSubmit={(event) => {
                            event.preventDefault();
                            finishRename();
                          }}
                        >
                          <input
                            autoFocus
                            value={renaming.value}
                            aria-label={`Rename ${chat.title}`}
                            onChange={(event) => setRenaming({ id: chat.id, value: event.target.value })}
                            onBlur={finishRename}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                finishRename();
                              }
                              if (event.key === "Escape") {
                                event.preventDefault();
                                event.stopPropagation();
                                cancelRename();
                              }
                            }}
                          />
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            id={`chat-row-${chat.id}`}
                            className="chat-select"
                            aria-current={chat.id === activeId ? "page" : undefined}
                            onClick={() => selectChat(chat.id)}
                          >
                            {chat.pinned ? <PinIcon className="chat-pin" filled /> : null}
                            <span className="chat-title">{chat.title}</span>
                          </button>
                          <div className="chat-actions">
                            <button
                              type="button"
                              className="icon-btn tiny chat-more"
                              aria-label={`Options for ${chat.title}`}
                              aria-haspopup="menu"
                              aria-expanded={menu?.chatId === chat.id}
                              onClick={(event) => openMenu(chat, event.currentTarget)}
                            >
                              <MoreIcon />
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
        )}

        <div className="sidebar-actions">
          <button type="button" className="side-action" onClick={onOpenSettings}>
            <GearIcon />
            <span>Settings</span>
          </button>
        </div>
      </div>

      <ActionMenu
        open={menu !== null && menuChat !== null}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        label={menuChat ? `Options for ${menuChat.title}` : "Chat options"}
        actions={menuActions}
        onClose={() => setMenu(null)}
      />
    </aside>
  );
}
