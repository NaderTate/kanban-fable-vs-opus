import { Router } from "express";
import { db } from "../db.ts";
import { newId, newToken } from "../auth.ts";
import { canActOnMember, canAdmin, canAssignRole, canManageBoard } from "../access.ts";
import { AppError, asyncH, requireAuth, requireMember } from "../http.ts";
import { sendInvitationEmail } from "../email.ts";
import { INVITE_LIMIT, inviteLimiter } from "../ratelimit.ts";
import {
  cardDTO,
  getBoardState,
  listActivities,
  listBoardsForUser,
  listMembers,
  logActivity,
  memberDTO,
} from "../repo.ts";
import {
  broadcastEvent,
  detachUserFromBoard,
  notifyBoard,
  notifyUser,
  notifyUserOnBoard,
} from "../ws.ts";
import type { InviteRole, Role } from "../types.ts";

export const boardRouter = Router();

boardRouter.get(
  "/",
  requireAuth,
  asyncH(async (req, res) => {
    res.json({ boards: listBoardsForUser(req.user!.id) });
  }),
);

boardRouter.post(
  "/",
  requireAuth,
  asyncH(async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) throw new AppError(400, "Board name is required");
    if (name.length > 80) throw new AppError(400, "Board name is too long");
    const id = newId();
    const now = Date.now();
    db.query(
      "INSERT INTO boards (id, name, owner_id, created_at) VALUES (?, ?, ?, ?)",
    ).run(id, name, req.user!.id, now);
    db.query(
      "INSERT INTO memberships (id, board_id, user_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)",
    ).run(newId(), id, req.user!.id, now);
    logActivity({
      boardId: id,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "board.created",
      summary: `${req.user!.name} created the board`,
    });
    const boards = listBoardsForUser(req.user!.id);
    res.json({ board: boards.find((b) => b.id === id), boards });
  }),
);

boardRouter.get(
  "/:boardId",
  requireMember,
  asyncH(async (req, res) => {
    const state = getBoardState(req.params.boardId, req.user!.id);
    if (!state) throw new AppError(404, "Board not found");
    res.json(state);
  }),
);

boardRouter.get(
  "/:boardId/activity",
  requireMember,
  asyncH(async (req, res) => {
    res.json({ activities: listActivities(req.params.boardId, 50) });
  }),
);

boardRouter.patch(
  "/:boardId",
  requireMember,
  asyncH(async (req, res) => {
    if (!canManageBoard(req.role!))
      throw new AppError(403, "Only the board owner can rename the board");
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) throw new AppError(400, "Board name is required");
    if (name.length > 80) throw new AppError(400, "Board name is too long");
    db.query("UPDATE boards SET name = ? WHERE id = ?").run(name, req.params.boardId);
    const board = { id: req.params.boardId, name, ownerId: req.user!.id };
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "board.renamed",
      summary: `${req.user!.name} renamed the board to "${name}"`,
    });
    broadcastEvent(req.params.boardId, { name: "board.update", board }, activity);
    // Everyone's board list label should refresh.
    for (const m of listMembers(req.params.boardId))
      notifyUser(m.userId, { type: "board_list_changed" });
    res.json({ board });
  }),
);

boardRouter.delete(
  "/:boardId",
  requireMember,
  asyncH(async (req, res) => {
    if (!canManageBoard(req.role!))
      throw new AppError(403, "Only the board owner can delete the board");
    const members = listMembers(req.params.boardId);
    db.query("DELETE FROM boards WHERE id = ?").run(req.params.boardId); // cascades
    notifyBoard(req.params.boardId, {
      type: "board_deleted",
      boardId: req.params.boardId,
    });
    for (const m of members) notifyUser(m.userId, { type: "board_list_changed" });
    res.json({ ok: true });
  }),
);

// ---- Members ------------------------------------------------------------

boardRouter.get(
  "/:boardId/members",
  requireMember,
  asyncH(async (req, res) => {
    res.json({ members: listMembers(req.params.boardId) });
  }),
);

boardRouter.patch(
  "/:boardId/members/:userId",
  requireMember,
  asyncH(async (req, res) => {
    if (!canAdmin(req.role!))
      throw new AppError(403, "You don't have permission to change roles");
    const targetUserId = req.params.userId;
    const role = req.body?.role as Role;
    if (!["admin", "member", "viewer"].includes(role))
      throw new AppError(400, "Invalid role");
    const subject = memberDTO(req.params.boardId, targetUserId);
    if (!subject) throw new AppError(404, "Member not found");
    if (!canActOnMember(req.role!, subject.role))
      throw new AppError(403, "You can't change this member's role");
    if (!canAssignRole(req.role!, role))
      throw new AppError(403, "You can't assign that role");
    db.query(
      "UPDATE memberships SET role = ? WHERE board_id = ? AND user_id = ?",
    ).run(role, req.params.boardId, targetUserId);
    const member = memberDTO(req.params.boardId, targetUserId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "member.role_changed",
      summary: `${req.user!.name} changed ${member.name}'s role to ${role}`,
    });
    broadcastEvent(req.params.boardId, { name: "member.upsert", member }, activity);
    // Live power flip for the affected member's open windows (R16).
    notifyUserOnBoard(targetUserId, req.params.boardId, { type: "role_changed", role });
    res.json({ member });
  }),
);

boardRouter.delete(
  "/:boardId/members/:userId",
  requireMember,
  asyncH(async (req, res) => {
    const targetUserId = req.params.userId;
    const subject = memberDTO(req.params.boardId, targetUserId);
    if (!subject) throw new AppError(404, "Member not found");
    const isSelf = targetUserId === req.user!.id;
    if (!isSelf && !canAdmin(req.role!))
      throw new AppError(403, "You don't have permission to remove members");
    if (subject.role === "owner")
      throw new AppError(403, "The board owner cannot be removed");
    if (!isSelf && !canActOnMember(req.role!, subject.role))
      throw new AppError(403, "You can't remove this member");

    // Unassign the removed member from all cards in this board.
    const affected = db
      .query<{ card_id: string }, [string, string]>(
        `SELECT a.card_id FROM assignments a JOIN cards c ON c.id = a.card_id
          WHERE c.board_id = ? AND a.user_id = ?`,
      )
      .all(req.params.boardId, targetUserId);
    db.query(
      `DELETE FROM assignments WHERE user_id = ? AND card_id IN
         (SELECT id FROM cards WHERE board_id = ?)`,
    ).run(targetUserId, req.params.boardId);
    db.query(
      "DELETE FROM memberships WHERE board_id = ? AND user_id = ?",
    ).run(req.params.boardId, targetUserId);

    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "member.removed",
      summary: isSelf
        ? `${subject.name} left the board`
        : `${req.user!.name} removed ${subject.name} from the board`,
    });
    broadcastEvent(
      req.params.boardId,
      { name: "member.remove", userId: targetUserId },
      activity,
    );
    for (const a of affected) {
      const card = cardDTO(a.card_id);
      if (card) broadcastEvent(req.params.boardId, { name: "card.upsert", card }, null);
    }
    // Live lockout for the kicked member (R16).
    notifyUserOnBoard(targetUserId, req.params.boardId, { type: "kicked" });
    detachUserFromBoard(targetUserId, req.params.boardId);
    notifyUser(targetUserId, { type: "board_list_changed" });
    res.json({ ok: true });
  }),
);

// ---- Invitations --------------------------------------------------------

boardRouter.post(
  "/:boardId/invitations",
  requireMember,
  asyncH(async (req, res) => {
    if (!canAdmin(req.role!))
      throw new AppError(403, "Only admins and owners can invite members");
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new AppError(400, "Enter a valid email address");
    const role = (req.body?.role as InviteRole) ?? "member";
    if (!["admin", "member", "viewer"].includes(role))
      throw new AppError(400, "Invalid role");
    if (!canAssignRole(req.role!, role))
      throw new AppError(403, "You can't invite with that role");

    // Per-member invite rate limit (R15).
    if (!inviteLimiter.hit(`invite:${req.user!.id}`, Date.now()))
      throw new AppError(
        429,
        `Invitation limit reached (${INVITE_LIMIT}/hour). Please try again later.`,
      );

    // Already a member? Handle gracefully.
    const existing = db
      .query<{ user_id: string }, [string, string]>(
        `SELECT m.user_id FROM memberships m JOIN users u ON u.id = m.user_id
          WHERE m.board_id = ? AND u.email = ?`,
      )
      .get(req.params.boardId, email);
    if (existing) {
      res.json({ ok: true, alreadyMember: true });
      return;
    }

    const board = db
      .query<{ name: string }, [string]>("SELECT name FROM boards WHERE id = ?")
      .get(req.params.boardId);
    const token = newToken();
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    db.query(
      `INSERT INTO invitations (id, board_id, email, role, token, invited_by, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(
      newId(),
      req.params.boardId,
      email,
      role,
      token,
      req.user!.id,
      expiresAt,
      Date.now(),
    );

    let emailSent = true;
    try {
      await sendInvitationEmail({
        to: email,
        inviterName: req.user!.name,
        boardName: board?.name ?? "a board",
        token,
      });
    } catch (err) {
      emailSent = false;
      console.error("[invite] email send failed:", err);
    }

    logActivity({
      boardId: req.params.boardId,
      cardId: null,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "invite.sent",
      summary: `${req.user!.name} invited ${email} as ${role}`,
    });
    res.json({ ok: true, emailSent });
  }),
);
