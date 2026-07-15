import { Router } from "express";
import { db } from "../db.ts";
import { idFrom } from "../auth.ts";
import { canAdmin } from "../access.ts";
import { AppError, asyncH, requireMember } from "../http.ts";
import { labelDTO, logActivity } from "../repo.ts";
import { broadcastEvent } from "../ws.ts";

export const labelRouter = Router({ mergeParams: true });
labelRouter.use(requireMember);

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function validName(v: unknown): string {
  const name = typeof v === "string" ? v.trim() : "";
  if (!name) throw new AppError(400, "Label name is required");
  if (name.length > 40) throw new AppError(400, "Label name is too long");
  return name;
}
function validColor(v: unknown): string {
  const color = typeof v === "string" ? v.trim() : "";
  if (!HEX_RE.test(color)) throw new AppError(400, "Color must be a hex value like #6366f1");
  return color;
}

labelRouter.post(
  "/",
  asyncH(async (req, res) => {
    if (!canAdmin(req.role!))
      throw new AppError(403, "Only admins and owners can manage labels");
    const name = validName(req.body?.name);
    const color = validColor(req.body?.color);
    const id = idFrom(req.body?.id);
    db.query("INSERT INTO labels (id, board_id, name, color) VALUES (?, ?, ?, ?)").run(
      id,
      req.params.boardId,
      name,
      color,
    );
    const label = labelDTO(id)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "label.created",
      summary: `${req.user!.name} created label "${name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "label.upsert", label }, activity);
    res.json({ label });
  }),
);

labelRouter.patch(
  "/:labelId",
  asyncH(async (req, res) => {
    if (!canAdmin(req.role!))
      throw new AppError(403, "Only admins and owners can manage labels");
    const existing = labelDTO(req.params.labelId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Label not found");
    const name = "name" in (req.body ?? {}) ? validName(req.body.name) : existing.name;
    const color = "color" in (req.body ?? {}) ? validColor(req.body.color) : existing.color;
    db.query("UPDATE labels SET name = ?, color = ? WHERE id = ?").run(
      name,
      color,
      req.params.labelId,
    );
    const label = labelDTO(req.params.labelId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "label.updated",
      summary: `${req.user!.name} updated label "${label.name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "label.upsert", label }, activity);
    res.json({ label });
  }),
);

labelRouter.delete(
  "/:labelId",
  asyncH(async (req, res) => {
    if (!canAdmin(req.role!))
      throw new AppError(403, "Only admins and owners can manage labels");
    const existing = labelDTO(req.params.labelId);
    if (!existing || existing.boardId !== req.params.boardId)
      throw new AppError(404, "Label not found");
    db.query("DELETE FROM labels WHERE id = ?").run(req.params.labelId); // cascades card_labels
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "label.deleted",
      summary: `${req.user!.name} deleted label "${existing.name}"`,
    });
    broadcastEvent(
      req.params.boardId,
      { name: "label.delete", id: req.params.labelId },
      activity,
    );
    res.json({ ok: true });
  }),
);
