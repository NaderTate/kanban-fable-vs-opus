import { Router } from "express";
import { db } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard, getMembership } from "../permissions.ts";
import { serializeMember } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { notifyMembers } from "../notify.ts";
import { hub } from "../ws.ts";
import type { Role } from "../types.ts";

// Mounted at /api/boards/:boardId/members
export const membersRouter = Router({ mergeParams: true });

membersRouter.use(requireAuth);

const ASSIGNABLE: Role[] = ["viewer", "member", "admin"];

// Change a member's role (admin+). Owner is fixed and cannot be modified;
// ownership cannot be granted via this endpoint (R16).
membersRouter.patch("/:userId", requireBoard("admin"), (req, res) => {
  const targetId = req.params.userId!;
  const { role } = req.body ?? {};
  if (typeof role !== "string" || !ASSIGNABLE.includes(role as Role)) {
    res.status(400).json({ error: "Role must be viewer, member, or admin" });
    return;
  }
  const target = getMembership(req.boardId!, targetId);
  if (!target) {
    res.status(404).json({ error: "Member not found" });
    return;
  }
  if (target.role === "owner") {
    res.status(403).json({ error: "The board owner's role cannot be changed" });
    return;
  }
  db.query("UPDATE memberships SET role = ? WHERE board_id = ? AND user_id = ?").run(
    role,
    req.boardId!,
    targetId
  );
  const member = serializeMember(req.boardId!, targetId)!;
  hub.broadcast(req.boardId!, "member.upsert", member);
  notifyMembers(req.boardId!, "member.upsert", member);
  // Live power flip for the affected member's open windows (R16).
  hub.notifyRole(targetId, req.boardId!, role);
  logActivity(req.boardId!, req.userId!, "member.role", { name: member.name, role });
  res.json({ member });
});

// Remove (kick) a non-owner member (admin+). Live lockout for their windows.
membersRouter.delete("/:userId", requireBoard("admin"), (req, res) => {
  const targetId = req.params.userId!;
  if (targetId === req.userId) {
    res.status(400).json({ error: "You can't remove yourself" });
    return;
  }
  const target = getMembership(req.boardId!, targetId);
  if (!target) {
    res.status(404).json({ error: "Member not found" });
    return;
  }
  if (target.role === "owner") {
    res.status(403).json({ error: "The board owner cannot be removed" });
    return;
  }
  const member = serializeMember(req.boardId!, targetId);
  const tx = db.transaction(() => {
    // Drop their assignments on this board's cards, then their membership.
    db.query(
      `DELETE FROM assignments WHERE user_id = ? AND card_id IN
         (SELECT id FROM cards WHERE board_id = ?)`
    ).run(targetId, req.boardId!);
    db.query("DELETE FROM memberships WHERE board_id = ? AND user_id = ?").run(
      req.boardId!,
      targetId
    );
  });
  tx();

  hub.broadcast(req.boardId!, "member.delete", { userId: targetId });
  notifyMembers(req.boardId!, "member.delete", { userId: targetId });
  // Immediate lockout + board-list removal for the kicked user (R16).
  hub.kickFromBoard(targetId, req.boardId!);
  hub.sendToUser(targetId, "board.removed", { id: req.boardId! }, req.boardId!);
  logActivity(req.boardId!, req.userId!, "member.kick", { name: member?.name ?? "" });
  res.json({ ok: true });
});
