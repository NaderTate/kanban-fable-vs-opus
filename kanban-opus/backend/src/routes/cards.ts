import { Router } from "express";
import { db, newId, now } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { serializeCard, serializeColumn } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { nextCardPosition } from "../positions.ts";
import { hub } from "../ws.ts";
import { activityKind } from "../util.ts";
import type { CardDTO } from "../types.ts";

export const cardsRouter = Router({ mergeParams: true });

cardsRouter.use(requireAuth);

interface ColRow {
  id: string;
  board_id: string;
  name: string;
  wip_limit: number | null;
}

function getColumn(columnId: string, boardId: string): ColRow | null {
  const row = db
    .query<ColRow, [string]>(
      "SELECT id, board_id, name, wip_limit FROM columns WHERE id = ?"
    )
    .get(columnId);
  return row && row.board_id === boardId ? row : null;
}

function countCards(columnId: string): number {
  return (
    db
      .query<{ c: number }, [string]>(
        "SELECT COUNT(*) as c FROM cards WHERE column_id = ?"
      )
      .get(columnId)?.c ?? 0
  );
}

// Returns limit info if adding a card to this column would exceed its WIP limit.
function wipBlocked(col: ColRow): { limit: number } | null {
  if (col.wip_limit == null) return null;
  return countCards(col.id) >= col.wip_limit ? { limit: col.wip_limit } : null;
}

// Create a card (member+). Enforces WIP limit server-side (R20).
cardsRouter.post("/", requireBoard("member"), (req, res) => {
  const { columnId, title, description, dueDate, position } = req.body ?? {};
  if (typeof columnId !== "string") {
    res.status(400).json({ error: "columnId is required" });
    return;
  }
  const col = getColumn(columnId, req.boardId!);
  if (!col) {
    res.status(404).json({ error: "Column not found" });
    return;
  }
  if (typeof title !== "string" || title.trim().length < 1 || title.length > 300) {
    res.status(400).json({ error: "Card title is required" });
    return;
  }
  const wip = wipBlocked(col);
  if (wip) {
    res
      .status(409)
      .json({ error: `"${col.name}" is at its limit of ${wip.limit}`, code: "wip_limit" });
    return;
  }
  const id = newId();
  const ts = now();
  const pos = typeof position === "number" && Number.isFinite(position) ? position : nextCardPosition(columnId);
  const desc = typeof description === "string" ? description.slice(0, 5000) : "";
  const due = typeof dueDate === "number" && Number.isFinite(dueDate) ? dueDate : null;
  db.query(
    `INSERT INTO cards (id, column_id, board_id, title, description, position, due_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, columnId, req.boardId!, title.trim(), desc, pos, due, ts, ts);
  const card = serializeCard(id)!;
  hub.broadcast(req.boardId!, "card.upsert", card);
  logActivity(
    req.boardId!,
    req.userId!,
    "card.create",
    { title: card.title, column: col.name },
    { cardId: id, kind: activityKind(req) }
  );
  res.status(201).json({ card });
});

// Restore a previously deleted card with its original id (undo of a delete).
// Fails gracefully if the target column no longer exists (R13 skip).
cardsRouter.post("/restore", requireBoard("member"), (req, res) => {
  const snap = (req.body ?? {}).card as Partial<CardDTO> | undefined;
  if (!snap || typeof snap.id !== "string" || typeof snap.columnId !== "string") {
    res.status(400).json({ error: "Invalid card snapshot" });
    return;
  }
  const col = getColumn(snap.columnId, req.boardId!);
  if (!col) {
    res.status(410).json({ error: "The card's column no longer exists", code: "target_gone" });
    return;
  }
  if (db.query("SELECT 1 FROM cards WHERE id = ?").get(snap.id)) {
    // Already exists (double undo / race) — just return current state.
    res.json({ card: serializeCard(snap.id)! });
    return;
  }
  const ts = now();
  const tx = db.transaction(() => {
    db.query(
      `INSERT INTO cards (id, column_id, board_id, title, description, position, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      snap.id!,
      snap.columnId!,
      req.boardId!,
      (snap.title ?? "Untitled").slice(0, 300),
      (snap.description ?? "").slice(0, 5000),
      typeof snap.position === "number" ? snap.position : nextCardPosition(snap.columnId!),
      typeof snap.dueDate === "number" ? snap.dueDate : null,
      ts,
      ts
    );
    for (const uid of snap.assignees ?? []) {
      if (db.query("SELECT 1 FROM users WHERE id = ?").get(uid)) {
        db.query("INSERT OR IGNORE INTO assignments (card_id, user_id) VALUES (?, ?)").run(
          snap.id!,
          uid
        );
      }
    }
    for (const lid of snap.labelIds ?? []) {
      if (db.query("SELECT 1 FROM labels WHERE id = ?").get(lid)) {
        db.query("INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?, ?)").run(
          snap.id!,
          lid
        );
      }
    }
  });
  tx();
  const card = serializeCard(snap.id)!;
  hub.broadcast(req.boardId!, "card.upsert", card);
  logActivity(
    req.boardId!,
    req.userId!,
    "card.create",
    { title: card.title, column: col.name, restored: true },
    { cardId: card.id, kind: activityKind(req) }
  );
  res.status(201).json({ card });
});

// Edit a card's title / description / due date (member+).
cardsRouter.patch("/:cardId", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const { title, description, dueDate } = req.body ?? {};
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (title !== undefined) {
    if (typeof title !== "string" || title.trim().length < 1 || title.length > 300) {
      res.status(400).json({ error: "Invalid title" });
      return;
    }
    sets.push("title = ?");
    vals.push(title.trim());
  }
  if (description !== undefined) {
    if (typeof description !== "string" || description.length > 5000) {
      res.status(400).json({ error: "Invalid description" });
      return;
    }
    sets.push("description = ?");
    vals.push(description);
  }
  if (dueDate !== undefined) {
    if (dueDate !== null && (typeof dueDate !== "number" || !Number.isFinite(dueDate))) {
      res.status(400).json({ error: "Invalid due date" });
      return;
    }
    sets.push("due_date = ?");
    vals.push(dueDate);
  }
  if (sets.length === 0) {
    res.json({ card });
    return;
  }
  sets.push("updated_at = ?");
  vals.push(now());
  vals.push(card.id);
  db.query(`UPDATE cards SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]));
  const updated = serializeCard(card.id)!;
  hub.broadcast(req.boardId!, "card.upsert", updated);
  const changed: Record<string, unknown> = { title: updated.title };
  if (dueDate !== undefined) changed.dueChanged = true;
  logActivity(req.boardId!, req.userId!, "card.edit", changed, {
    cardId: card.id,
    kind: activityKind(req),
  });
  res.json({ card: updated });
});

// Move / reorder a card (member+). Enforces WIP on cross-column moves (R20).
cardsRouter.patch("/:cardId/move", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const { columnId, position } = req.body ?? {};
  if (typeof columnId !== "string" || typeof position !== "number" || !Number.isFinite(position)) {
    res.status(400).json({ error: "columnId and position are required" });
    return;
  }
  const col = getColumn(columnId, req.boardId!);
  if (!col) {
    res.status(404).json({ error: "Target column not found" });
    return;
  }
  const crossing = columnId !== card.columnId;
  if (crossing) {
    const wip = wipBlocked(col);
    if (wip) {
      res
        .status(409)
        .json({ error: `"${col.name}" is at its limit of ${wip.limit}`, code: "wip_limit" });
      return;
    }
  }
  const fromColName =
    db.query<{ name: string }, [string]>("SELECT name FROM columns WHERE id = ?").get(card.columnId)
      ?.name ?? "";
  db.query("UPDATE cards SET column_id = ?, position = ?, updated_at = ? WHERE id = ?").run(
    columnId,
    position,
    now(),
    card.id
  );
  const updated = serializeCard(card.id)!;
  hub.broadcast(req.boardId!, "card.upsert", updated);
  if (crossing) {
    logActivity(
      req.boardId!,
      req.userId!,
      "card.move",
      { title: updated.title, from: fromColName, to: col.name },
      { cardId: card.id, kind: activityKind(req) }
    );
  }
  res.json({ card: updated });
});

// Delete a card (member+). Returns the snapshot so undo can restore it.
cardsRouter.delete("/:cardId", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const colName =
    db.query<{ name: string }, [string]>("SELECT name FROM columns WHERE id = ?").get(card.columnId)
      ?.name ?? "";
  db.query("DELETE FROM cards WHERE id = ?").run(card.id);
  hub.broadcast(req.boardId!, "card.delete", { id: card.id });
  logActivity(
    req.boardId!,
    req.userId!,
    "card.delete",
    { title: card.title, column: colName },
    { cardId: card.id, kind: activityKind(req) }
  );
  res.json({ ok: true, card });
});
