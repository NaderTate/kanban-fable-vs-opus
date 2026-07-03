interface BrandMarkProps {
  size?: number;
  withWordmark?: boolean;
}

/** The Kanban glyph: three descending columns, echoing the board itself. */
export function BrandMark({ size = 32, withWordmark = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className="inline-flex items-center justify-center rounded-[22%] shadow-sm"
        style={{
          width: size,
          height: size,
          background: "linear-gradient(150deg, #7d6bff 0%, #5a41e0 100%)",
        }}
      >
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 32 32" fill="none">
          <rect x="6" y="7" width="4.5" height="18" rx="1.6" fill="#fff" />
          <rect x="13.75" y="7" width="4.5" height="12" rx="1.6" fill="#fff" fillOpacity="0.86" />
          <rect x="21.5" y="7" width="4.5" height="8" rx="1.6" fill="#fff" fillOpacity="0.72" />
        </svg>
      </span>
      {withWordmark && (
        <span className="font-display text-[15px] font-bold tracking-tight text-ink">
          Opus 4.8 · Kanban
        </span>
      )}
    </span>
  );
}
