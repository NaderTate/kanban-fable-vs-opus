import { db } from "./db.ts";

/**
 * Fractional ordering: a moved item's new position is the midpoint between its
 * neighbors. Float64 affords ample midpoint depth for interactive use. Server
 * and client share this exact logic so optimistic positions match authoritative
 * ones (no reconcile flicker).
 */
export function positionBetween(before: number | null, after: number | null): number {
  if (before == null && after == null) return 0;
  if (before == null) return after! - 1;
  if (after == null) return before + 1;
  return (before + after) / 2;
}

/** Append position for a new card at the bottom of a column. */
export function nextCardPosition(columnId: string): number {
  const row = db
    .query<{ m: number | null }, [string]>(
      "SELECT MAX(position) as m FROM cards WHERE column_id = ?"
    )
    .get(columnId);
  return (row?.m ?? -1) + 1;
}

/** Append position for a new column at the end of a board. */
export function nextColumnPosition(boardId: string): number {
  const row = db
    .query<{ m: number | null }, [string]>(
      "SELECT MAX(position) as m FROM columns WHERE board_id = ?"
    )
    .get(boardId);
  return (row?.m ?? -1) + 1;
}
