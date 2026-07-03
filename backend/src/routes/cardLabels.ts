import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { serializeCard } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { hub } from "../ws.ts";
import { activityKind } from "../util.ts";

// Mounted at /api/boards/:boardId/cards
export const cardLabelsRouter = Router({ mergeParams: true });

cardLabelsRouter.use(requireAuth);

// Set the full label list on a card (member+, R18).
cardLabelsRouter.put("/:cardId/labels", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const { labelIds } = req.body ?? {};
  if (!Array.isArray(labelIds) || labelIds.some((l) => typeof l !== "string")) {
    res.status(400).json({ error: "labelIds must be an array of ids" });
    return;
  }
  // Only labels that belong to this board.
  const valid = (labelIds as string[]).filter(
    (lid) => db.query("SELECT 1 FROM labels WHERE id = ? AND board_id = ?").get(lid, req.boardId!)
  );
  const unique = Array.from(new Set(valid));

  const tx = db.transaction(() => {
    db.query("DELETE FROM card_labels WHERE card_id = ?").run(card.id);
    for (const lid of unique) {
      db.query("INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?, ?)").run(
        card.id,
        lid
      );
    }
  });
  tx();

  const updated = serializeCard(card.id)!;
  hub.broadcast(req.boardId!, "card.upsert", updated);
  logActivity(req.boardId!, req.userId!, "card.labels", { title: updated.title }, {
    cardId: card.id,
    kind: activityKind(req),
  });
  res.json({ card: updated });
});
