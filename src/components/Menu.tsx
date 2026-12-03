import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CheckIcon, ChevronIcon } from "./icons";

interface PopoverProps {
  label: string;
  title: string;
  icon?: ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
}

export function Popover({ label, title, icon, className = "", children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className={`picker${className ? ` ${className}` : ""}`} ref={rootRef}>
      <button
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
        <div className="picker-panel" id={id} role="menu" aria-label={title}>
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
