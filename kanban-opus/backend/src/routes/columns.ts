import { Router } from "express";
import { db, newId, now } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { serializeColumn } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { nextColumnPosition } from "../positions.ts";
import { hub } from "../ws.ts";
import { activityKind } from "../util.ts";

// mergeParams so :boardId from the mount path is visible to requireBoard.
export const columnsRouter = Router({ mergeParams: true });

columnsRouter.use(requireAuth);

// Create a column (member+).
columnsRouter.post("/", requireBoard("member"), (req, res) => {
  const { name } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 80) {
    res.status(400).json({ error: "Column name is required" });
    return;
  }
  const id = newId();
  db.query(
    "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, req.boardId!, name.trim(), nextColumnPosition(req.boardId!), null, now());
  const column = serializeColumn(id)!;
  hub.broadcast(req.boardId!, "column.upsert", column);
  logActivity(req.boardId!, req.userId!, "column.create", { name: column.name }, {
    kind: activityKind(req),
  });
  res.status(201).json({ column });
});

// Rename and/or reorder a column (member+).
columnsRouter.patch("/:columnId", requireBoard("member"), (req, res) => {
  const col = serializeColumn(req.params.columnId!);
  if (!col || col.boardId !== req.boardId) {
    res.status(404).json({ error: "Column not found" });
    return;
  }
  const { name, position } = req.body ?? {};
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length < 1 || name.length > 80) {
      res.status(400).json({ error: "Invalid column name" });
      return;
    }
    db.query("UPDATE columns SET name = ? WHERE id = ?").run(name.trim(), col.id);
  }
  if (position !== undefined) {
    if (typeof position !== "number" || !Number.isFinite(position)) {
      res.status(400).json({ error: "Invalid position" });
      return;
    }
    db.query("UPDATE columns SET position = ? WHERE id = ?").run(position, col.id);
  }
  const updated = serializeColumn(col.id)!;
  hub.broadcast(req.boardId!, "column.upsert", updated);
  if (name !== undefined) {
    logActivity(req.boardId!, req.userId!, "column.rename", { name: updated.name }, {
      kind: activityKind(req),
    });
  } else if (position !== undefined) {
    logActivity(req.boardId!, req.userId!, "column.reorder", { name: updated.name }, {
      kind: activityKind(req),
    });
  }
  res.json({ column: updated });
});

// Set or clear a column's WIP limit (admin+, R20).
columnsRouter.put("/:columnId/wip", requireBoard("admin"), (req, res) => {
  const col = serializeColumn(req.params.columnId!);
  if (!col || col.boardId !== req.boardId) {
    res.status(404).json({ error: "Column not found" });
    return;
  }
  const { wipLimit } = req.body ?? {};
  let value: number | null;
  if (wipLimit === null || wipLimit === undefined) {
    value = null;
  } else if (typeof wipLimit === "number" && Number.isInteger(wipLimit) && wipLimit >= 0) {
    value = wipLimit;
  } else {
    res.status(400).json({ error: "WIP limit must be a non-negative integer or null" });
    return;
  }
  db.query("UPDATE columns SET wip_limit = ? WHERE id = ?").run(value, col.id);
  const updated = serializeColumn(col.id)!;
  hub.broadcast(req.boardId!, "column.upsert", updated);
  logActivity(
    req.boardId!,
    req.userId!,
    "column.wip",
    { name: updated.name, wipLimit: value },
    { kind: activityKind(req) }
  );
  res.json({ column: updated });
});

// Delete a column and its cards (member+).
columnsRouter.delete("/:columnId", requireBoard("member"), (req, res) => {
  const col = serializeColumn(req.params.columnId!);
  if (!col || col.boardId !== req.boardId) {
    res.status(404).json({ error: "Column not found" });
    return;
  }
  db.query("DELETE FROM columns WHERE id = ?").run(col.id);
  hub.broadcast(req.boardId!, "column.delete", { id: col.id });
  logActivity(req.boardId!, req.userId!, "column.delete", { name: col.name }, {
    kind: activityKind(req),
  });
  res.json({ ok: true });
});
