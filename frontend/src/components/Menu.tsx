import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  cloneElement,
  type ReactElement,
} from "react";

interface MenuProps {
  trigger: ReactElement<{ onClick?: (e: React.MouseEvent) => void }>;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  width?: number;
}

/** Lightweight popover menu: opens on trigger click, closes on outside click / Esc. */
export function Menu({ trigger, children, align = "right", width = 220 }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {cloneElement(trigger, {
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          trigger.props.onClick?.(e);
          setOpen((o) => !o);
        },
      })}
      {open && (
        <div
          className="panel animate-pop-in absolute z-40 mt-2 overflow-hidden p-1"
          style={{
            [align]: 0,
            width,
            background: "var(--color-surface-2)",
            boxShadow: "var(--shadow-pop)",
          }}
          role="menu"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  danger,
  icon,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors disabled:opacity-40 disabled:pointer-events-none"
      style={{ color: danger ? "var(--color-danger)" : "var(--color-text)" }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = danger
          ? "var(--color-danger-soft)"
          : "var(--color-surface-3)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
      }}
    >
      {icon && <span className="grid h-4 w-4 place-items-center text-current opacity-80">{icon}</span>}
      <span className="flex-1">{children}</span>
    </button>
  );
}
