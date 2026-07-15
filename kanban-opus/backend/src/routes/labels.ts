import { Router } from "express";
import { db, newId } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { listLabels, serializeCard, serializeLabel } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { hub } from "../ws.ts";

// Mounted at /api/boards/:boardId/labels
export const labelsRouter = Router({ mergeParams: true });

labelsRouter.use(requireAuth);

const HEX = /^#[0-9a-fA-F]{6}$/;

labelsRouter.get("/", requireBoard("viewer"), (req, res) => {
  res.json({ labels: listLabels(req.boardId!) });
});

labelsRouter.post("/", requireBoard("admin"), (req, res) => {
  const { name, color } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 40) {
    res.status(400).json({ error: "Label name is required" });
    return;
  }
  if (typeof color !== "string" || !HEX.test(color)) {
    res.status(400).json({ error: "Color must be a #rrggbb hex value" });
    return;
  }
  const id = newId();
  db.query("INSERT INTO labels (id, board_id, name, color) VALUES (?, ?, ?, ?)").run(
    id,
    req.boardId!,
    name.trim(),
    color
  );
  const label = serializeLabel(id)!;
  hub.broadcast(req.boardId!, "label.upsert", label);
  logActivity(req.boardId!, req.userId!, "label.create", { name: label.name });
  res.status(201).json({ label });
});

labelsRouter.patch("/:labelId", requireBoard("admin"), (req, res) => {
  const label = serializeLabel(req.params.labelId!);
  if (!label || label.boardId !== req.boardId) {
    res.status(404).json({ error: "Label not found" });
    return;
  }
  const { name, color } = req.body ?? {};
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length < 1 || name.length > 40) {
      res.status(400).json({ error: "Invalid label name" });
      return;
    }
    db.query("UPDATE labels SET name = ? WHERE id = ?").run(name.trim(), label.id);
  }
  if (color !== undefined) {
    if (typeof color !== "string" || !HEX.test(color)) {
      res.status(400).json({ error: "Invalid color" });
      return;
    }
    db.query("UPDATE labels SET color = ? WHERE id = ?").run(color, label.id);
  }
  const updated = serializeLabel(label.id)!;
  hub.broadcast(req.boardId!, "label.upsert", updated);
  logActivity(req.boardId!, req.userId!, "label.update", { name: updated.name });
  res.json({ label: updated });
});

labelsRouter.delete("/:labelId", requireBoard("admin"), (req, res) => {
  const label = serializeLabel(req.params.labelId!);
  if (!label || label.boardId !== req.boardId) {
    res.status(404).json({ error: "Label not found" });
    return;
  }
  // Cards carrying this label need a face refresh once it's removed.
  const affected = db
    .query<{ card_id: string }, [string]>("SELECT card_id FROM card_labels WHERE label_id = ?")
    .all(label.id)
    .map((r) => r.card_id);
  db.query("DELETE FROM labels WHERE id = ?").run(label.id);
  hub.broadcast(req.boardId!, "label.delete", { id: label.id });
  for (const cardId of affected) {
    const card = serializeCard(cardId);
    if (card) hub.broadcast(req.boardId!, "card.upsert", card);
  }
  logActivity(req.boardId!, req.userId!, "label.delete", { name: label.name });
  res.json({ ok: true });
});
