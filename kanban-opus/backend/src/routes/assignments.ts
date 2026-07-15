import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard, getMembership } from "../permissions.ts";
import { serializeCard } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { hub } from "../ws.ts";
import { activityKind } from "../util.ts";

// Mounted at /api/boards/:boardId/cards
export const assignmentsRouter = Router({ mergeParams: true });

assignmentsRouter.use(requireAuth);

// Set the full assignee list for a card (member+, R10).
assignmentsRouter.put("/:cardId/assignees", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const { userIds } = req.body ?? {};
  if (!Array.isArray(userIds) || userIds.some((u) => typeof u !== "string")) {
    res.status(400).json({ error: "userIds must be an array of ids" });
    return;
  }
  // Only board members can be assigned.
  const valid = (userIds as string[]).filter((uid) => getMembership(req.boardId!, uid));
  const unique = Array.from(new Set(valid));

  const tx = db.transaction(() => {
    db.query("DELETE FROM assignments WHERE card_id = ?").run(card.id);
    for (const uid of unique) {
      db.query("INSERT OR IGNORE INTO assignments (card_id, user_id) VALUES (?, ?)").run(
        card.id,
        uid
      );
    }
  });
  tx();

  const updated = serializeCard(card.id)!;
  hub.broadcast(req.boardId!, "card.upsert", updated);
  const names = unique
    .map((uid) => db.query<{ name: string }, [string]>("SELECT name FROM users WHERE id = ?").get(uid)?.name)
    .filter(Boolean);
  logActivity(
    req.boardId!,
    req.userId!,
    "assign.set",
    { title: updated.title, names },
    { cardId: card.id, kind: activityKind(req) }
  );
  res.json({ card: updated });
});
