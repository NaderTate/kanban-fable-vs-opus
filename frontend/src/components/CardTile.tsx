import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MessageSquare, AlignLeft } from "lucide-react";
import type { Card, Label, Member } from "../lib/types.ts";
import { Avatar } from "./Avatar.tsx";
import { LabelChip, DueBadge } from "./CardMeta.tsx";

interface CardTileProps {
  card: Card;
  labels: Map<string, Label>;
  members: Map<string, Member>;
  onOpen: () => void;
  overlay?: boolean;
  dragging?: boolean;
}

export function CardTile({ card, labels, members, onOpen, overlay, dragging }: CardTileProps) {
  const cardLabels = card.labels.map((id) => labels.get(id)).filter(Boolean) as Label[];
  const assignees = card.assignees.map((id) => members.get(id)).filter(Boolean) as Member[];

  return (
    <button
      onClick={onOpen}
      data-testid="card"
      data-card-id={card.id}
      className="group w-full cursor-pointer rounded-xl border p-3 text-left transition-colors"
      style={{
        background: "var(--color-surface-2)",
        borderColor: overlay ? "var(--color-primary)" : "var(--color-border)",
        boxShadow: overlay ? "var(--shadow-lift)" : "var(--shadow-card)",
        opacity: dragging ? 0.4 : 1,
        transform: overlay ? "rotate(2.5deg)" : undefined,
      }}
      onMouseEnter={(e) => {
        if (!overlay) e.currentTarget.style.borderColor = "var(--color-border-strong)";
      }}
      onMouseLeave={(e) => {
        if (!overlay) e.currentTarget.style.borderColor = "var(--color-border)";
      }}
    >
      {cardLabels.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {cardLabels.map((l) => (
            <LabelChip key={l.id} label={l} />
          ))}
        </div>
      )}

      <p className="text-sm font-medium leading-snug text-text">{card.title}</p>

      {(card.dueDate != null ||
        card.commentCount > 0 ||
        card.description ||
        assignees.length > 0) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {card.dueDate != null && <DueBadge due={card.dueDate} compact />}
            {card.description && (
              <span className="text-faint" title="Has a description">
                <AlignLeft size={14} />
              </span>
            )}
            {card.commentCount > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-faint" title="Comments">
                <MessageSquare size={13} />
                {card.commentCount}
              </span>
            )}
          </div>
          {assignees.length > 0 && (
            <div className="flex -space-x-1.5">
              {assignees.slice(0, 3).map((m) => (
                <Avatar key={m.userId} id={m.userId} name={m.name} size={22} ring />
              ))}
              {assignees.length > 3 && (
                <span
                  className="grid h-[22px] w-[22px] place-items-center rounded-full text-[10px] font-semibold"
                  style={{
                    background: "var(--color-surface-3)",
                    color: "var(--color-muted)",
                    boxShadow: "0 0 0 2px var(--color-surface)",
                  }}
                >
                  +{assignees.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </button>
  );
}

export function SortableCard(props: Omit<CardTileProps, "overlay" | "dragging"> & { disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.card.id,
    data: { type: "card", columnId: props.card.columnId },
    disabled: props.disabled,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      <CardTile {...props} dragging={isDragging} />
    </div>
  );
}
