import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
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
import { useBoard } from "../store/board.ts";
import { useFilters } from "../hooks/useFilters.ts";
import { canAdmin, canMutate } from "../lib/perms.ts";
import { sortByPos } from "../lib/order.ts";
import { Column } from "./Column.tsx";
import { CardTile } from "./CardTile.tsx";
import { AddColumn } from "./AddColumn.tsx";

type ItemsMap = Record<string, string[]>;

export function Board({ onOpenCard }: { onOpenCard: (id: string) => void }) {
  const columns = useBoard((s) => s.columns);
  const cards = useBoard((s) => s.cards);
  const labelsList = useBoard((s) => s.labels);
  const membersList = useBoard((s) => s.members);
  const role = useBoard((s) => s.role);
  const moveCard = useBoard((s) => s.moveCard);
  const moveColumn = useBoard((s) => s.moveColumn);
  const { matches, active: filterActive } = useFilters();

  const editable = canMutate(role);

  const labelsMap = useMemo(() => new Map(labelsList.map((l) => [l.id, l])), [labelsList]);
  const membersMap = useMemo(() => new Map(membersList.map((m) => [m.userId, m])), [membersList]);
  const cardsMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const sortedColumns = useMemo(() => sortByPos(columns), [columns]);
  const totalCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of cards) m[c.columnId] = (m[c.columnId] ?? 0) + 1;
    return m;
  }, [cards]);

  // Derived visible ordering (per column, filtered) — the source when not dragging.
  const derived = useMemo(() => {
    const order = sortedColumns.map((c) => c.id);
    const items: ItemsMap = {};
    for (const col of sortedColumns) {
      items[col.id] = sortByPos(cards.filter((k) => k.columnId === col.id && matches(k))).map(
        (k) => k.id,
      );
    }
    return { order, items };
  }, [sortedColumns, cards, matches]);

  const [order, setOrder] = useState<string[]>(derived.order);
  const [items, setItems] = useState<ItemsMap>(derived.items);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeType = useRef<"card" | "column" | null>(null);

  // Reconcile from store when idle (not mid-drag) — keeps realtime updates flowing (R3/R18).
  useEffect(() => {
    if (activeId) return;
    setOrder(derived.order);
    setItems(derived.items);
  }, [derived, activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = (id: string): string | undefined => {
    if (id in items) return id;
    return order.find((colId) => items[colId]?.includes(id));
  };

  function onDragStart(e: DragStartEvent) {
    activeType.current = (e.active.data.current?.type as "card" | "column") ?? "card";
    setActiveId(String(e.active.id));
  }

  function onDragOver(e: DragOverEvent) {
    if (activeType.current !== "card") return;
    const { active, over } = e;
    if (!over) return;
    const activeContainer = findContainer(String(active.id));
    const overContainer = findContainer(String(over.id));
    if (!activeContainer || !overContainer || activeContainer === overContainer) return;

    setItems((prev) => {
      const activeItems = prev[activeContainer] ?? [];
      const overItems = prev[overContainer] ?? [];
      const overIndex = overItems.indexOf(String(over.id));
      const newIndex = over.id in prev ? overItems.length : overIndex >= 0 ? overIndex : overItems.length;
      return {
        ...prev,
        [activeContainer]: activeItems.filter((id) => id !== String(active.id)),
        [overContainer]: [
          ...overItems.slice(0, newIndex),
          String(active.id),
          ...overItems.slice(newIndex),
        ],
      };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    const type = activeType.current;
    setActiveId(null);
    activeType.current = null;
    if (!over) return;

    if (type === "column") {
      const oldIndex = order.indexOf(String(active.id));
      const newIndex = order.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;
      const next = arrayMove(order, oldIndex, newIndex);
      setOrder(next);
      const pos = next.indexOf(String(active.id));
      moveColumn(String(active.id), next[pos - 1] ?? null, next[pos + 1] ?? null);
      return;
    }

    // card
    const activeContainer = findContainer(String(active.id));
    const overContainer = findContainer(String(over.id));
    if (!activeContainer || !overContainer) return;

    let finalItems = items;
    if (activeContainer === overContainer) {
      const arr = items[overContainer] ?? [];
      const oldIndex = arr.indexOf(String(active.id));
      const newIndex = arr.indexOf(String(over.id));
      if (oldIndex !== newIndex && newIndex >= 0) {
        const moved = arrayMove(arr, oldIndex, newIndex);
        finalItems = { ...items, [overContainer]: moved };
        setItems(finalItems);
      }
    }
    const arr = finalItems[overContainer] ?? [];
    const idx = arr.indexOf(String(active.id));
    const beforeId = arr[idx - 1] ?? null;
    const afterId = arr[idx + 1] ?? null;
    const card = cardsMap.get(String(active.id));
    if (!card) return;
    // Only fire if something actually changed.
    if (card.columnId === overContainer) {
      const original = sortByPos(cards.filter((k) => k.columnId === overContainer)).map((k) => k.id);
      const origIdx = original.indexOf(card.id);
      if (original[origIdx - 1] === beforeId && original[origIdx + 1] === afterId) return;
    }
    moveCard(String(active.id), overContainer, beforeId, afterId);
  }

  const activeCard = activeType.current === "card" && activeId ? cardsMap.get(activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        activeType.current = null;
        setItems(derived.items);
      }}
    >
      <div className="flex h-full items-start gap-3.5 overflow-x-auto overflow-y-hidden px-5 pb-5 pt-4">
        <SortableContext items={order} strategy={horizontalListSortingStrategy}>
          {order.map((colId) => {
            const col = columns.find((c) => c.id === colId);
            if (!col) return null;
            return (
              <Column
                key={colId}
                column={col}
                cardIds={items[colId] ?? []}
                cardsMap={cardsMap}
                labels={labelsMap}
                members={membersMap}
                totalCount={totalCounts[colId] ?? 0}
                canMutate={editable}
                canAdmin={canAdmin(role)}
                filterActive={filterActive}
                onOpenCard={onOpenCard}
              />
            );
          })}
        </SortableContext>
        {editable && <AddColumn />}
      </div>

      <DragOverlay dropAnimation={{ duration: 200, easing: "cubic-bezier(0.16,1,0.3,1)" }}>
        {activeCard ? (
          <CardTile
            card={activeCard}
            labels={labelsMap}
            members={membersMap}
            onOpen={() => {}}
            overlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
