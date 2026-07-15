interface BrandProps {
  size?: number;
  showText?: boolean;
}

/** The Fable 5 · Kanban wordmark: a gradient "board" mark + name. */
export function Brand({ size = 26, showText = true }: BrandProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="grid shrink-0 place-items-center rounded-[9px]"
        style={{
          width: size,
          height: size,
          background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-bright))",
          boxShadow: "0 4px 12px -4px var(--color-primary)",
        }}
        aria-hidden
      >
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 16 16" fill="none">
          <rect x="1" y="1" width="3.5" height="14" rx="1.4" fill="#fff" opacity="0.95" />
          <rect x="6.25" y="1" width="3.5" height="9" rx="1.4" fill="#fff" opacity="0.8" />
          <rect x="11.5" y="1" width="3.5" height="11.5" rx="1.4" fill="#fff" opacity="0.62" />
        </svg>
      </span>
      {showText && (
        <span className="font-display text-[15px] font-bold tracking-tight text-text">
          Fable 5 <span className="font-semibold text-faint">· Kanban</span>
        </span>
      )}
    </span>
  );
}
