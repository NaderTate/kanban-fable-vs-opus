import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MessageSquare, CalendarClock, AlignLeft } from "lucide-react";
import type { CardDTO } from "../types.ts";
import { useStore } from "../store.ts";
import { AvatarStack } from "./Avatar.tsx";
import { dueLabel, isOverdue } from "../lib/time.ts";

function LabelChips({ card }: { card: CardDTO }) {
  const labels = useStore((s) => s.data?.labels);
  if (!labels || card.labelIds.length === 0) return null;
  const chips = card.labelIds.map((id) => labels[id]).filter(Boolean);
  if (chips.length === 0) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1">
      {chips.map((l) => (
        <span
          key={l!.id}
          className="h-1.5 w-8 rounded-full"
          style={{ background: l!.color }}
          title={l!.name}
        />
      ))}
    </div>
  );
}

function CardFace({ card }: { card: CardDTO }) {
  const members = useStore((s) => s.data?.members);
  const assignees = card.assignees
    .map((id) => members?.[id])
    .filter(Boolean)
    .map((m) => ({ id: m!.userId, name: m!.name }));
  const overdue = isOverdue(card.dueDate);

  return (
    <>
      <LabelChips card={card} />
      <p className="text-[13.5px] font-medium leading-snug text-ink clamp-3">{card.title}</p>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-ink-3">
          {card.dueDate != null && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                overdue
                  ? "bg-red-500/12 text-red-600"
                  : "bg-surface-3 text-ink-2"
              }`}
              title={overdue ? "Overdue" : "Due date"}
            >
              <CalendarClock size={12} strokeWidth={2.4} />
              {dueLabel(card.dueDate)}
            </span>
          )}
          {card.description.trim().length > 0 && (
            <AlignLeft size={14} strokeWidth={2.2} className="text-ink-3" />
          )}
          {card.commentCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium">
              <MessageSquare size={13} strokeWidth={2.2} />
              {card.commentCount}
            </span>
          )}
        </div>
        {assignees.length > 0 && <AvatarStack users={assignees} size={22} max={3} />}
      </div>
    </>
  );
}

export function CardOverlay({ card }: { card: CardDTO }) {
  return (
    <div className="w-[272px] rotate-2 cursor-grabbing rounded-xl border border-brand-200 bg-surface p-3 shadow-card-drag">
      <CardFace card={card} />
    </div>
  );
}

interface CardTileProps {
  card: CardDTO;
  disabled?: boolean;
}

export function CardTile({ card, disabled }: CardTileProps) {
  const openCard = useStore((s) => s.openCard);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", columnId: card.columnId },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => openCard(card.id)}
      className={`group cursor-pointer rounded-xl border border-line bg-surface p-3 shadow-card transition-shadow hover:border-line-strong hover:shadow-pop focus-ring ${
        isDragging ? "opacity-40" : ""
      } ${disabled ? "cursor-pointer" : ""}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") openCard(card.id);
      }}
    >
      <CardFace card={card} />
    </div>
  );
}
