import { useEffect, useRef, useState, type ReactNode } from "react";
import { NETWORK_HOME, NETWORK_LINKS } from "../lib/network";
import {
  ChatBubbleIcon,
  ChevronIcon,
  ExternalIcon,
  FilmIcon,
  GameIcon,
  GlobeIcon,
  GridIcon,
  MusicIcon,
  SparkIcon,
} from "./icons";

const ICONS: Record<string, ReactNode> = {
  movies: <FilmIcon />,
  games: <GameIcon />,
  chat: <ChatBubbleIcon />,
  ai: <SparkIcon />,
  proxy: <GlobeIcon />,
  music: <MusicIcon />,
};

export function NetworkMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="network" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`network-trigger${open ? " is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="math:class network"
        onClick={() => setOpen((value) => !value)}
      >
        <GridIcon className="network-trigger-icon" />
        <span className="network-trigger-label">math:class network</span>
        <ChevronIcon className="chev" />
      </button>

      {open ? (
        <div className="network-menu" role="menu" aria-label="math:class network">
          <div className="network-menu-head">
            <span className="network-menu-title">math:class network</span>
            <p>Unblocked everything, in one place.</p>
          </div>

          <div className="network-list">
            {NETWORK_LINKS.map((link) =>
              link.url ? (
                <a
                  key={link.id}
                  role="menuitem"
                  className="network-item"
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  onClick={() => setOpen(false)}
                >
                  <span className="network-icon" aria-hidden="true">
                    {ICONS[link.id]}
                  </span>
                  <span className="network-text">
                    <span className="network-name">{link.name}</span>
                    <span className="network-desc">{link.description}</span>
                  </span>
                  <ExternalIcon className="network-go" />
                </a>
              ) : (
                <span key={link.id} role="menuitem" aria-disabled="true" className="network-item is-soon">
                  <span className="network-icon" aria-hidden="true">
                    {ICONS[link.id]}
                  </span>
                  <span className="network-text">
                    <span className="network-name">
                      {link.name}
                      <span className="network-badge">{link.badge}</span>
                    </span>
                    <span className="network-desc">{link.description}</span>
                  </span>
                </span>
              ),
            )}
          </div>

          <a className="network-home" href={NETWORK_HOME} target="_blank" rel="noreferrer noopener">
            mathclass.uk
            <ExternalIcon />
          </a>
        </div>
      ) : null}
    </div>
  );
}
