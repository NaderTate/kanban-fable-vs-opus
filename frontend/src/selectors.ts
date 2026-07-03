import type { BoardData, FilterState } from "./store.ts";
import type { CardDTO, ColumnDTO } from "./types.ts";
import { isOverdue } from "./lib/time.ts";

export function orderedColumns(data: BoardData): ColumnDTO[] {
  return Object.values(data.columns).sort((a, b) => a.position - b.position || cmpId(a.id, b.id));
}

export function cardsInColumn(data: BoardData, columnId: string): CardDTO[] {
  return Object.values(data.cards)
    .filter((c) => c.columnId === columnId)
    .sort((a, b) => a.position - b.position || cmpId(a.id, b.id));
}

function cmpId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function filterActive(f: FilterState): boolean {
  return (
    f.labelIds.length > 0 || f.assignees.length > 0 || f.due !== "any" || f.text.trim().length > 0
  );
}

/**
 * AND across filter categories; OR within a multi-select category (R18).
 * A card matches when it satisfies every active category.
 */
export function matchesFilter(card: CardDTO, f: FilterState): boolean {
  if (f.labelIds.length > 0) {
    if (!f.labelIds.some((id) => card.labelIds.includes(id))) return false;
  }
  if (f.assignees.length > 0) {
    if (!f.assignees.some((id) => card.assignees.includes(id))) return false;
  }
  if (f.due === "overdue") {
    if (!isOverdue(card.dueDate)) return false;
  } else if (f.due === "has") {
    if (card.dueDate == null) return false;
  } else if (f.due === "none") {
    if (card.dueDate != null) return false;
  }
  const q = f.text.trim().toLowerCase();
  if (q.length > 0) {
    const hay = `${card.title}\n${card.description}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}
