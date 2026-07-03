import { Router } from "express";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "../db.ts";
import { idFrom } from "../auth.ts";
import { canMutate } from "../access.ts";
import { actKind, AppError, asyncH, requireMember } from "../http.ts";
import {
  cardDTO,
  columnDTO,
  columnCardCount,
  listCardActivities,
  logActivity,
} from "../repo.ts";
import { broadcastEvent } from "../ws.ts";

export const cardRouter = Router({ mergeParams: true });
cardRouter.use(requireMember);

function cardKey(cardId: string | null | undefined): string | null {
  if (!cardId) return null;
  const r = db
    .query<{ position: string }, [string]>("SELECT position FROM cards WHERE id = ?")
    .get(cardId);
  return r?.position ?? null;
}
function lastCardKey(columnId: string): string | null {
  const r = db
    .query<{ position: string }, [string]>(
      "SELECT position FROM cards WHERE column_id = ? ORDER BY position DESC LIMIT 1",
    )
    .get(columnId);
  return r?.position ?? null;
}

function assertMemberUser(boardId: string, userId: string): { name: string } {
  const m = db
    .query<{ name: string }, [string, string]>(
      `SELECT u.name FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.board_id = ? AND m.user_id = ?`,
    )
    .get(boardId, userId);
  if (!m) throw new AppError(400, "That user is not a member of this board");
  return m;
}

function parseDue(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const t = Date.parse(raw);
    if (!Number.isNaN(t)) return t;
  }
  throw new AppError(400, "Invalid due date");
}

function checkWip(columnId: string): void {
  const col = columnDTO(columnId);
  if (col?.wipLimit != null && columnCardCount(columnId) >= col.wipLimit)
    throw new AppError(
      409,
      `"${col.name}" is at its WIP limit of ${col.wipLimit}.`,
    );
}

cardRouter.post(
  "/",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const columnId = String(req.body?.columnId ?? "");
    const col = columnDTO(columnId);
    if (!col || col.boardId !== req.params.boardId)
      throw new AppError(404, "Column not found");
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title) throw new AppError(400, "Card title is required");
    if (title.length > 280) throw new AppError(400, "Card title is too long");
    checkWip(columnId);
    const description =
      typeof req.body?.description === "string" ? req.body.description : "";
    const dueDate = parseDue(req.body?.dueDate);
    const id = idFrom(req.body?.id);
    const now = Date.now();
    const position = generateKeyBetween(lastCardKey(columnId), null);
    db.query(
      `INSERT INTO cards (id, board_id, column_id, title, description, position, due_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, req.params.boardId, columnId, title, description, position, dueDate, now, now);
    const card = cardDTO(id)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "card.created",
      kind: actKind(req),
      summary: `${req.user!.name} added card "${title}" to "${col.name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

cardRouter.patch(
  "/:cardId",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");

    const sets: string[] = [];
    const args: (string | number | null)[] = [];
    const changes: string[] = [];
    if (typeof req.body?.title === "string") {
      const title = req.body.title.trim();
      if (!title) throw new AppError(400, "Card title is required");
      if (title.length > 280) throw new AppError(400, "Card title is too long");
      sets.push("title = ?");
      args.push(title);
      if (title !== existing.title) changes.push("title");
    }
    if (typeof req.body?.description === "string") {
      sets.push("description = ?");
      args.push(req.body.description);
      if (req.body.description !== existing.description) changes.push("description");
    }
    if ("dueDate" in (req.body ?? {})) {
      const due = parseDue(req.body.dueDate);
      sets.push("due_date = ?");
      args.push(due);
      if (due !== existing.dueDate) changes.push("due date");
    }
    if (!sets.length) {
      res.json({ card: existing });
      return;
    }
    sets.push("updated_at = ?");
    args.push(Date.now());
    args.push(req.params.cardId);
    db.query(`UPDATE cards SET ${sets.join(", ")} WHERE id = ?`).run(...args);
    const card = cardDTO(req.params.cardId)!;
    const activity = changes.length
      ? logActivity({
          boardId: req.params.boardId,
          cardId: card.id,
          actorId: req.user!.id,
          actorName: req.user!.name,
          type: "card.updated",
          kind: actKind(req),
          summary: `${req.user!.name} edited ${changes.join(" & ")} on "${card.title}"`,
        })
      : null;
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

cardRouter.post(
  "/:cardId/move",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    const columnId = String(req.body?.columnId ?? existing.columnId);
    const col = columnDTO(columnId);
    if (!col || col.boardId !== req.params.boardId)
      throw new AppError(404, "Column not found");
    // WIP enforced only when the card enters a different column (R20).
    if (columnId !== existing.columnId) checkWip(columnId);
    let position: string;
    try {
      position = generateKeyBetween(
        cardKey(req.body?.beforeId),
        cardKey(req.body?.afterId),
      );
    } catch {
      throw new AppError(409, "Reorder conflict, please retry");
    }
    db.query("UPDATE cards SET column_id = ?, position = ?, updated_at = ? WHERE id = ?").run(
      columnId,
      position,
      Date.now(),
      req.params.cardId,
    );
    const card = cardDTO(req.params.cardId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: card.id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "card.moved",
      kind: actKind(req),
      summary:
        columnId !== existing.columnId
          ? `${req.user!.name} moved "${card.title}" to "${col.name}"`
          : `${req.user!.name} reordered "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

cardRouter.delete(
  "/:cardId",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    db.query("DELETE FROM cards WHERE id = ?").run(req.params.cardId);
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "card.deleted",
      kind: actKind(req),
      summary: `${req.user!.name} deleted card "${existing.title}"`,
    });
    broadcastEvent(
      req.params.boardId,
      { name: "card.delete", id: req.params.cardId },
      activity,
    );
    res.json({ ok: true });
  }),
);

cardRouter.get(
  "/:cardId/activity",
  asyncH(async (req, res) => {
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    res.json({ activities: listCardActivities(req.params.cardId, 100) });
  }),
);

// ---- Assignees ----------------------------------------------------------

cardRouter.post(
  "/:cardId/assignees",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    const userId = String(req.body?.userId ?? "");
    const u = assertMemberUser(req.params.boardId, userId);
    db.query("INSERT OR IGNORE INTO assignments (card_id, user_id) VALUES (?, ?)").run(
      req.params.cardId,
      userId,
    );
    const card = cardDTO(req.params.cardId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: card.id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "assignment.added",
      kind: actKind(req),
      summary: `${req.user!.name} assigned ${u.name} to "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

cardRouter.delete(
  "/:cardId/assignees/:userId",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    const u = db
      .query<{ name: string }, [string]>("SELECT name FROM users WHERE id = ?")
      .get(req.params.userId);
    db.query("DELETE FROM assignments WHERE card_id = ? AND user_id = ?").run(
      req.params.cardId,
      req.params.userId,
    );
    const card = cardDTO(req.params.cardId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: card.id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "assignment.removed",
      kind: actKind(req),
      summary: `${req.user!.name} unassigned ${u?.name ?? "someone"} from "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

// ---- Labels on cards ----------------------------------------------------

function assertBoardLabel(boardId: string, labelId: string): { name: string } {
  const l = db
    .query<{ name: string }, [string, string]>(
      "SELECT name FROM labels WHERE id = ? AND board_id = ?",
    )
    .get(labelId, boardId);
  if (!l) throw new AppError(404, "Label not found");
  return l;
}

cardRouter.post(
  "/:cardId/labels",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    const labelId = String(req.body?.labelId ?? "");
    const label = assertBoardLabel(req.params.boardId, labelId);
    db.query("INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?, ?)").run(
      req.params.cardId,
      labelId,
    );
    const card = cardDTO(req.params.cardId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: card.id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "label.applied",
      kind: actKind(req),
      summary: `${req.user!.name} added label "${label.name}" to "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);

cardRouter.delete(
  "/:cardId/labels/:labelId",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = cardDTO(req.params.cardId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    db.query("DELETE FROM card_labels WHERE card_id = ? AND label_id = ?").run(
      req.params.cardId,
      req.params.labelId,
    );
    const card = cardDTO(req.params.cardId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: card.id,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "label.removed",
      kind: actKind(req),
      summary: `${req.user!.name} removed a label from "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "card.upsert", card }, activity);
    res.json({ card });
  }),
);
