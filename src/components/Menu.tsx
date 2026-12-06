import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CheckIcon, ChevronIcon } from "./icons";
import { isRovingKey, nextIndex } from "../lib/tabs";

interface PopoverProps {
  label: string;
  title: string;
  icon?: ReactNode;
  className?: string;
  /** Increment to open the menu from a slash command. */
  openSignal?: number;
  /** Screenshot-free hooks for tests and the browser checks. */
  menuLabel?: string;
  children: (close: () => void) => ReactNode;
}

export function Popover({
  label,
  title,
  icon,
  className = "",
  openSignal = 0,
  menuLabel,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeAndReturnFocus() {
      setOpen(false);
      window.requestAnimationFrame(() => buttonRef.current?.focus());
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeAndReturnFocus();
        return;
      }
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled]), [data-menu-item]'),
      ).filter((item) => item.offsetParent !== null);
      if (items.length === 0) return;

      if (event.key === "Tab") {
        setOpen(false);
        return;
      }
      if (!isRovingKey(event.key, "vertical")) return;

      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = nextIndex(current, event.key, items.length, "vertical");
      items[next]?.focus();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      const first = panel?.querySelector<HTMLElement>(
        '[role^="menuitem"]:not([disabled]), [data-menu-item]',
      );
      first?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className={`picker${className ? ` ${className}` : ""}`} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`picker-btn${open ? " is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={title}
        onClick={() => setOpen((value) => !value)}
      >
        {icon ? (
          <span className="picker-icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <span className="picker-value">{label}</span>
        <ChevronIcon className="chev" />
      </button>

      {open ? (
        <div className="picker-panel" id={id} role="menu" aria-label={menuLabel ?? title} ref={panelRef}>
          <p className="picker-title">{title}</p>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({
  selected,
  title,
  description,
  badge,
  onClick,
}: {
  selected: boolean;
  title: string;
  description?: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      tabIndex={-1}
      className={`picker-item${selected ? " is-active" : ""}`}
      onClick={onClick}
    >
      <span className="picker-item-text">
        <span className="picker-item-name">
          {title}
          {badge ? <span className="picker-badge">{badge}</span> : null}
        </span>
        {description ? <span className="picker-item-desc">{description}</span> : null}
      </span>
      <span className="picker-check" aria-hidden="true">
        {selected ? <CheckIcon /> : null}
      </span>
    </button>
  );
}
