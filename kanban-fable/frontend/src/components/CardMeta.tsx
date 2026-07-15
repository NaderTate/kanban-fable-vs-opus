import { CalendarClock } from "lucide-react";
import type { Label } from "../lib/types.ts";
import { dueLabel, isOverdue } from "../lib/time.ts";

export function LabelChip({ label, dot }: { label: Label; dot?: boolean }) {
  if (dot) {
    return (
      <span
        className="inline-block h-2 w-6 rounded-full"
        style={{ background: label.color }}
        title={label.name}
      />
    );
  }
  return (
    <span
      className="chip max-w-full truncate text-[11px]"
      style={{
        background: `color-mix(in srgb, ${label.color} 20%, transparent)`,
        color: label.color,
        border: `1px solid color-mix(in srgb, ${label.color} 35%, transparent)`,
      }}
    >
      {label.name}
    </span>
  );
}

export function DueBadge({ due, compact }: { due: number; compact?: boolean }) {
  const overdue = isOverdue(due);
  return (
    <span
      className="chip text-[11px] font-medium"
      style={
        overdue
          ? {
              background: "var(--color-danger-soft)",
              color: "var(--color-danger)",
              border: "1px solid color-mix(in srgb, var(--color-danger) 35%, transparent)",
            }
          : { background: "var(--color-surface-3)", color: "var(--color-muted)" }
      }
      title={overdue ? "Overdue" : "Due date"}
    >
      <CalendarClock size={12} />
      {compact ? dueLabel(due) : `Due ${dueLabel(due)}`}
    </span>
  );
}
