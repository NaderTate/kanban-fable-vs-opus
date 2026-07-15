import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  labelledBy?: string;
}

const WIDTHS = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-3xl" };

export function Modal({ open, onClose, children, size = "md", labelledBy }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      <div
        className="animate-fade-in fixed inset-0 bg-ink-2/80 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={`panel animate-pop-in relative z-10 my-auto w-full ${WIDTHS[size]}`}
        style={{ boxShadow: "var(--shadow-pop)" }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ModalHeader({
  title,
  onClose,
  id,
  children,
}: {
  title?: string;
  onClose: () => void;
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
      <div className="min-w-0 flex-1">
        {title ? (
          <h2 id={id} className="truncate text-lg font-semibold">
            {title}
          </h2>
        ) : (
          children
        )}
      </div>
      <button className="btn-icon" onClick={onClose} aria-label="Close">
        <X size={18} />
      </button>
    </div>
  );
}
