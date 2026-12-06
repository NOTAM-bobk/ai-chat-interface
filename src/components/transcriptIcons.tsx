interface IconProps {
  className?: string;
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function ThumbsUpIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M7 10.5v9.5M7 10.5h2.2a2 2 0 0 0 1.8-1.1L13.4 4a2.4 2.4 0 0 1 2.3 3l-.7 3.5h4.4a2 2 0 0 1 1.9 2.5l-1.4 5.4a2.4 2.4 0 0 1-2.3 1.8H7"
        {...stroke}
      />
      <rect x="3.2" y="10.5" width="3.8" height="9.5" rx="1.2" {...stroke} />
    </svg>
  );
}

export function ThumbsDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M17 13.5V4M17 13.5h-2.2a2 2 0 0 0-1.8 1.1L10.6 20a2.4 2.4 0 0 1-2.3-3l.7-3.5H4.6a2 2 0 0 1-1.9-2.5l1.4-5.4A2.4 2.4 0 0 1 6.4 3.8H17"
        {...stroke}
      />
      <rect x="17" y="4" width="3.8" height="9.5" rx="1.2" {...stroke} />
    </svg>
  );
}

export function PinIcon({ className, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M9 4h6l-.8 5.2 3.3 3.3H6.5l3.3-3.3L9 4Z"
        {...stroke}
        fill={filled ? "currentColor" : "none"}
        fillOpacity={filled ? 0.18 : 0}
      />
      <path d="M12 12.5V21" {...stroke} />
    </svg>
  );
}

export function LinkIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l3-3a3.6 3.6 0 0 0-5.1-5.1l-1.4 1.4" {...stroke} />
      <path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-3 3a3.6 3.6 0 0 0 5.1 5.1l1.4-1.4" {...stroke} />
    </svg>
  );
}

export function ArrowDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" {...stroke} />
    </svg>
  );
}
