import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
} from "react";

interface MenuCtx {
  close: () => void;
}
const Ctx = createContext<MenuCtx>({ close: () => {} });

interface MenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode;
  align?: "left" | "right";
  width?: number;
}

export function Menu({ trigger, children, align = "right", width = 200 }: MenuProps) {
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
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <div
          className={`absolute z-40 mt-1.5 animate-scale-in overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-pop ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{ width }}
          role="menu"
        >
          <Ctx.Provider value={{ close: () => setOpen(false) }}>{children}</Ctx.Provider>
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  closeOnClick?: boolean;
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  closeOnClick = true,
}: MenuItemProps) {
  const { close } = useContext(Ctx);
  return (
    <button
      role="menuitem"
      onClick={() => {
        onClick?.();
        if (closeOnClick) close();
      }}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors ${
        danger
          ? "text-red-600 hover:bg-red-500/10"
          : "text-ink-2 hover:bg-surface-3 hover:text-ink"
      }`}
    >
      {icon && <span className="shrink-0 text-current">{icon}</span>}
      <span className="flex-1">{children}</span>
    </button>
  );
}

export function MenuSep() {
  return <div className="my-1 h-px bg-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3">
      {children}
    </div>
  );
}
