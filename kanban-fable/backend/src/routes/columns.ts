import { Router } from "express";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "../db.ts";
import { idFrom } from "../auth.ts";
import { canAdmin, canMutate } from "../access.ts";
import { actKind, AppError, asyncH, requireMember } from "../http.ts";
import { columnDTO, logActivity } from "../repo.ts";
import { broadcastEvent } from "../ws.ts";

export const columnRouter = Router({ mergeParams: true });
columnRouter.use(requireMember);

function colKey(columnId: string | null | undefined): string | null {
  if (!columnId) return null;
  const r = db
    .query<{ position: string }, [string]>(
      "SELECT position FROM columns WHERE id = ?",
    )
    .get(columnId);
  return r?.position ?? null;
}

function lastColumnKey(boardId: string): string | null {
  const r = db
    .query<{ position: string }, [string]>(
      "SELECT position FROM columns WHERE board_id = ? ORDER BY position DESC LIMIT 1",
    )
    .get(boardId);
  return r?.position ?? null;
}

columnRouter.post(
  "/",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) throw new AppError(400, "Column name is required");
    if (name.length > 60) throw new AppError(400, "Column name is too long");
    const id = idFrom(req.body?.id);
    const position = generateKeyBetween(lastColumnKey(req.params.boardId), null);
    db.query(
      "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
    ).run(id, req.params.boardId, name, position, Date.now());
    const column = columnDTO(id)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "column.created",
      kind: actKind(req),
      summary: `${req.user!.name} added column "${name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "column.upsert", column }, activity);
    res.json({ column });
  }),
);

columnRouter.patch(
  "/:columnId",
  asyncH(async (req, res) => {
    const existing = columnDTO(req.params.columnId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Column not found");

    const hasName = typeof req.body?.name === "string";
    const hasWip = "wipLimit" in (req.body ?? {});

    if (hasName && !canMutate(req.role!))
      throw new AppError(403, "You have read-only access");
    if (hasWip && !canAdmin(req.role!))
      throw new AppError(403, "Only admins and owners can set WIP limits");

    let name = existing.name;
    if (hasName) {
      name = req.body.name.trim();
      if (!name) throw new AppError(400, "Column name is required");
      if (name.length > 60) throw new AppError(400, "Column name is too long");
    }
    let wip = existing.wipLimit;
    if (hasWip) {
      const raw = req.body.wipLimit;
      if (raw === null) wip = null;
      else {
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 1 || n > 999)
          throw new AppError(400, "WIP limit must be between 1 and 999");
        wip = n;
      }
    }
    db.query("UPDATE columns SET name = ?, wip_limit = ? WHERE id = ?").run(
      name,
      wip,
      req.params.columnId,
    );
    const column = columnDTO(req.params.columnId)!;
    let summary = "";
    if (hasName && name !== existing.name)
      summary = `${req.user!.name} renamed column to "${name}"`;
    else if (hasWip)
      summary =
        wip === null
          ? `${req.user!.name} cleared the WIP limit on "${name}"`
          : `${req.user!.name} set a WIP limit of ${wip} on "${name}"`;
    const activity = summary
      ? logActivity({
          boardId: req.params.boardId,
          cardId: null,
          actorId: req.user!.id,
          actorName: req.user!.name,
          type: "column.updated",
          kind: actKind(req),
          summary,
        })
      : null;
    broadcastEvent(req.params.boardId, { name: "column.upsert", column }, activity);
    res.json({ column });
  }),
);

columnRouter.post(
  "/:columnId/move",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = columnDTO(req.params.columnId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Column not found");
    const beforeId = req.body?.beforeId as string | null | undefined;
    const afterId = req.body?.afterId as string | null | undefined;
    let position: string;
    try {
      position = generateKeyBetween(colKey(beforeId), colKey(afterId));
    } catch {
      throw new AppError(409, "Reorder conflict, please retry");
    }
    db.query("UPDATE columns SET position = ? WHERE id = ?").run(
      position,
      req.params.columnId,
    );
    const column = columnDTO(req.params.columnId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "column.moved",
      kind: actKind(req),
      summary: `${req.user!.name} reordered column "${column.name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "column.upsert", column }, activity);
    res.json({ column });
  }),
);

columnRouter.delete(
  "/:columnId",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!)) throw new AppError(403, "You have read-only access");
    const existing = columnDTO(req.params.columnId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Column not found");
    db.query("DELETE FROM columns WHERE id = ?").run(req.params.columnId); // cascades cards
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "column.deleted",
      kind: actKind(req),
      summary: `${req.user!.name} deleted column "${existing.name}"`,
    });
    broadcastEvent(
      req.params.boardId,
      { name: "column.delete", id: req.params.columnId },
      activity,
    );
    res.json({ ok: true });
  }),
);
