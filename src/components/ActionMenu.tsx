import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface MenuAction {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  open: boolean;
  x: number;
  y: number;
  label: string;
  actions: MenuAction[];
  onClose: (restoreFocus: boolean) => void;
}

const ITEM_HEIGHT = 31;
const MENU_WIDTH = 188;
const PADDING = 5;

/**
 * A small floating menu shared by the sidebar rows and the chat header.
 * Rendered in a portal so the mobile drawer's transform cannot trap it.
 */
export function ActionMenu({ open, x, y, label, actions, onClose }: ActionMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const id = useId();

  const close = useCallback((restoreFocus: boolean) => {
    closeRef.current(restoreFocus);
    if (restoreFocus) previousFocus.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement as HTMLElement | null;

    const menu = menuRef.current;
    const items = () => Array.from(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();

    function onPointerDown(event: PointerEvent) {
      if (!menu?.contains(event.target as Node)) close(true);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (!menu) return;
      const all = items();
      const current = all.indexOf(document.activeElement as HTMLButtonElement);

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") {
        event.preventDefault();
        close(true);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = all[(current + step + all.length) % all.length];
        next?.focus();
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        all[event.key === "Home" ? 0 : all.length - 1]?.focus();
      }
    }

    function onResize() {
      close(true);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  if (!open) return null;

  const height = actions.length * ITEM_HEIGHT + PADDING * 2;
  const left = Math.min(Math.max(8, x), window.innerWidth - MENU_WIDTH - 8);
  const top = Math.min(Math.max(8, y), window.innerHeight - height - 8);

  return createPortal(
    <div
      ref={menuRef}
      id={id}
      className="chat-menu"
      role="menu"
      aria-label={label}
      style={{ left, top, width: MENU_WIDTH }}
    >
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          role="menuitem"
          className={`chat-menu-item${action.danger ? " is-danger" : ""}`}
          onClick={() => {
            close(false);
            action.onSelect();
          }}
        >
          {action.icon ? <span className="chat-menu-icon" aria-hidden="true">{action.icon}</span> : null}
          {action.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
