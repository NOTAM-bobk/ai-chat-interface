import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MODELS } from "../types";
import { ChevronIcon, SparkIcon } from "./icons";

interface ModelMenuProps {
  value: string;
  onChange: (id: string) => void;
  variant?: "text" | "chip";
}

export function ModelMenu({ value, onChange, variant = "text" }: ModelMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(
    0,
    MODELS.findIndex((model) => model.id === value),
  );
  const selected = MODELS[selectedIndex] ?? MODELS[0];

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onDocumentKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) itemRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  function openMenu() {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % MODELS.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + MODELS.length) % MODELS.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(MODELS.length - 1);
    } else if (event.key === "Tab") {
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  return (
    <div className={`model-menu model-menu--${variant}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={variant === "chip" ? "chip" : "model-label"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${selected.name}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu();
          }
        }}
      >
        <SparkIcon className="model-icon chip-icon" />
        <span>{selected.name}</span>
        <ChevronIcon className="chev" />
      </button>

      {open ? (
        <div className="menu" role="menu" aria-label="Choose a model" onKeyDown={handleMenuKeyDown}>
          {MODELS.map((model, index) => (
            <button
              key={model.id}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={model.id === selected.id}
              tabIndex={-1}
              className={`menu-item${model.id === selected.id ? " is-selected" : ""}`}
              onClick={() => {
                onChange(model.id);
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <span className="menu-item-name">{model.name}</span>
              <span className="menu-item-note">{model.note}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
