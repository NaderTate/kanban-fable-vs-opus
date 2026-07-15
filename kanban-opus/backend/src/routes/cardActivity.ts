import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { serializeActivity } from "../serialize.ts";
import type { ActivityDTO } from "../types.ts";

// Mounted at /api/boards/:boardId/cards
export const cardActivityRouter = Router({ mergeParams: true });

cardActivityRouter.use(requireAuth);

cardActivityRouter.get("/:cardId/activity", requireBoard("viewer"), (req, res) => {
  const rows = db
    .query<{ id: number }, [string, string]>(
      "SELECT id FROM activity WHERE board_id = ? AND card_id = ? ORDER BY id DESC LIMIT 100"
    )
    .all(req.boardId!, req.params.cardId!);
  const activity = rows
    .map((r) => serializeActivity(r.id))
    .filter((a): a is ActivityDTO => a !== null);
  res.json({ activity });
});
