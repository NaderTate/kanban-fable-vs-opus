import type { NextFunction, Request, Response } from "express";
import { db } from "./db.ts";
import { ROLE_RANK, type Role } from "./types.ts";

export interface Membership {
  id: string;
  boardId: string;
  userId: string;
  role: Role;
  createdAt: number;
}

export function getMembership(boardId: string, userId: string): Membership | null {
  const row = db
    .query<
      { id: string; board_id: string; user_id: string; role: string; created_at: number },
      [string, string]
    >("SELECT * FROM memberships WHERE board_id = ? AND user_id = ?")
    .get(boardId, userId);
  if (!row) return null;
  return {
    id: row.id,
    boardId: row.board_id,
    userId: row.user_id,
    role: row.role as Role,
    createdAt: row.created_at,
  };
}

export function boardExists(boardId: string): boolean {
  return !!db.query("SELECT 1 FROM boards WHERE id = ?").get(boardId);
}

export function roleAtLeast(role: Role, min: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

/**
 * Membership + role gate for every board-scoped route. Reads :boardId from the
 * path. Rejects non-members with 403 (404 if the board doesn't exist). This is
 * the server-side authorization that R8/R16 require — it holds against direct
 * API calls regardless of what the UI shows.
 */
export function requireBoard(minRole: Role = "viewer") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const boardId = req.params.boardId;
    if (!boardId) {
      res.status(400).json({ error: "Missing board id" });
      return;
    }
    if (!boardExists(boardId)) {
      res.status(404).json({ error: "Board not found" });
      return;
    }
    const membership = getMembership(boardId, req.userId!);
    if (!membership) {
      res.status(403).json({ error: "Not a member of this board" });
      return;
    }
    if (!roleAtLeast(membership.role, minRole)) {
      res.status(403).json({ error: "Insufficient permissions" });
      return;
    }
    req.boardId = boardId;
    req.boardRole = membership.role;
    next();
  };
}
