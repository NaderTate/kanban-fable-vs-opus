import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useStore, type BoardData } from "../store.ts";
import { cardsInColumn, matchesFilter, orderedColumns } from "../selectors.ts";
import { positionBetween } from "../lib/positions.ts";
import { roleAtLeast } from "../types.ts";
import type { CardDTO } from "../types.ts";
import { ColumnView } from "./ColumnView.tsx";
import { CardOverlay } from "./CardTile.tsx";
import { AddColumn } from "./AddColumn.tsx";
import { BoardEmptyState } from "./EmptyStates.tsx";

interface DropTarget {
  columnId: string;
  position: number;
}

function resolveCardTarget(
  data: BoardData,
  activeId: string,
  overId: string
): DropTarget | null {
  let targetCol: string;
  if (data.columns[overId]) {
    targetCol = overId;
  } else {
    const overCard = data.cards[overId];
    if (!overCard) return null;
    targetCol = overCard.columnId;
  }
  const siblings = cardsInColumn(data, targetCol).filter((c) => c.id !== activeId);
  if (data.columns[overId]) {
    const last = siblings[siblings.length - 1];
    return { columnId: targetCol, position: positionBetween(last?.position ?? null, null) };
  }
  const overCard = data.cards[overId]!;
  const idx = siblings.findIndex((c) => c.id === overId);
  const before = siblings[idx - 1];
  return {
    columnId: targetCol,
    position: positionBetween(before?.position ?? null, overCard.position),
  };
}

export function BoardView() {
  const data = useStore((s) => s.data)!;
  const filter = useStore((s) => s.filter);
  const previewMoveCard = useStore((s) => s.previewMoveCard);
  const commitCardMove = useStore((s) => s.commitCardMove);
  const moveColumn = useStore((s) => s.moveColumn);

  const canEdit = roleAtLeast(data.board.role, "member");
  const canAdmin = roleAtLeast(data.board.role, "admin");

  const [activeCard, setActiveCard] = useState<CardDTO | null>(null);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ columnId: string; position: number } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const columns = useMemo(() => orderedColumns(data), [data]);

  function onDragStart(e: DragStartEvent) {
    const type = e.active.data.current?.type;
    if (type === "card") {
      const card = data.cards[String(e.active.id)];
      if (card) {
        setActiveCard(card);
        setOrigin({ columnId: card.columnId, position: card.position });
      }
    } else if (type === "column") {
      setActiveColumn(String(e.active.id).replace("column:", ""));
    }
  }

  function onDragOver(e: DragOverEvent) {
    if (!activeCard || !e.over) return;
    const activeId = String(e.active.id);
    const overId = String(e.over.id);
    if (activeId === overId) return;
    const target = resolveCardTarget(useStore.getState().data!, activeId, overId);
    if (target) previewMoveCard(activeId, target.columnId, target.position);
  }

  function onDragEnd(e: DragEndEvent) {
    const type = e.active.data.current?.type;
    if (type === "card" && activeCard && origin) {
      const activeId = String(e.active.id);
      const over = e.over ? String(e.over.id) : null;
      if (over) {
        const target = resolveCardTarget(useStore.getState().data!, activeId, over);
        if (target) {
          commitCardMove(activeId, origin, target.columnId, target.position);
        } else {
          commitCardMove(activeId, origin, origin.columnId, origin.position);
        }
      } else {
        commitCardMove(activeId, origin, origin.columnId, origin.position);
      }
    } else if (type === "column" && activeColumn && e.over) {
      const overId = String(e.over.id).replace("column:", "");
      if (overId !== activeColumn) {
        const items = columns.map((c) => ({ id: c.id, position: c.position }));
        const ids = items.map((i) => i.id);
        const oldI = ids.indexOf(activeColumn);
        const newI = ids.indexOf(overId);
        if (oldI >= 0 && newI >= 0) {
          const reordered = arrayMove(items, oldI, newI);
          const pos = reordered.findIndex((i) => i.id === activeColumn);
          const before = reordered[pos - 1];
          const after = reordered[pos + 1];
          moveColumn(
            activeColumn,
            positionBetween(before?.position ?? null, after?.position ?? null)
          );
        }
      }
    }
    setActiveCard(null);
    setActiveColumn(null);
    setOrigin(null);
  }

  if (columns.length === 0) {
    return <BoardEmptyState canEdit={canEdit} />;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        if (activeCard && origin) previewMoveCard(activeCard.id, origin.columnId, origin.position);
        setActiveCard(null);
        setActiveColumn(null);
        setOrigin(null);
      }}
    >
      <div className="scroll-thin h-full overflow-x-auto overflow-y-hidden px-4 pb-4 pt-3 sm:px-6">
        <div className="flex h-full items-start gap-4">
          <SortableContext
            items={columns.map((c) => `column:${c.id}`)}
            strategy={horizontalListSortingStrategy}
          >
            {columns.map((col) => {
              const all = cardsInColumn(data, col.id);
              const visible = all.filter((c) => matchesFilter(c, filter));
              return (
                <ColumnView
                  key={col.id}
                  column={col}
                  cards={visible}
                  totalCount={all.length}
                  canEdit={canEdit}
                  canAdmin={canAdmin}
                />
              );
            })}
          </SortableContext>
          {canEdit && <AddColumn />}
        </div>
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.16,1,0.3,1)" }}>
        {activeCard ? <CardOverlay card={activeCard} /> : null}
      </DragOverlay>
    </DndContext>
  );
}
