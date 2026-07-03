import { db, now } from "./db.ts";
import { serializeActivity } from "./serialize.ts";
import { hub } from "./ws.ts";
import type { ActivityDTO, ActivityKind } from "./types.ts";

interface LogOptions {
  cardId?: string | null;
  kind?: ActivityKind;
}

/**
 * Append a board activity entry and broadcast it live. The autoincrement id
 * gives every client one consistent order with no duplicates (R19).
 */
export function logActivity(
  boardId: string,
  actorId: string,
  type: string,
  data: Record<string, unknown>,
  opts: LogOptions = {}
): ActivityDTO | null {
  const res = db
    .query(
      `INSERT INTO activity (board_id, card_id, actor_id, type, data, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      boardId,
      opts.cardId ?? null,
      actorId,
      type,
      JSON.stringify(data),
      opts.kind ?? "normal",
      now()
    );
  const id = Number(res.lastInsertRowid);
  const dto = serializeActivity(id);
  if (dto) hub.broadcast(boardId, "activity.add", dto);
  return dto;
}
