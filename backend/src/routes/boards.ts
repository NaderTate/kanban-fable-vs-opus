import { Router } from "express";
import { db, newId, now } from "../db.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { buildSnapshot, serializeBoard } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { notifyMembers } from "../notify.ts";
import { hub } from "../ws.ts";
import type { BoardDTO } from "../types.ts";

export const boardsRouter = Router();

boardsRouter.use(requireAuth);

// List boards the user owns or was invited to, with their role on each.
boardsRouter.get("/", (req, res) => {
  const rows = db
    .query<
      { id: string; name: string; owner_id: string; created_at: number; role: string },
      [string]
    >(
      `SELECT b.id as id, b.name as name, b.owner_id as owner_id,
              b.created_at as created_at, m.role as role
       FROM boards b JOIN memberships m ON m.board_id = b.id
       WHERE m.user_id = ?
       ORDER BY b.created_at ASC`
    )
    .all(req.userId!);
  const boards: BoardDTO[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    ownerId: r.owner_id,
    createdAt: r.created_at,
    role: r.role as BoardDTO["role"],
  }));
  res.json({ boards });
});

// Create a board; the creator becomes its owner (R14).
boardsRouter.post("/", (req, res) => {
  const { name } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 120) {
    res.status(400).json({ error: "Board name is required" });
    return;
  }
  const id = newId();
  const ts = now();
  const tx = db.transaction(() => {
    db.query("INSERT INTO boards (id, name, owner_id, created_at) VALUES (?, ?, ?, ?)").run(
      id,
      name.trim(),
      req.userId!,
      ts
    );
    db.query(
      "INSERT INTO memberships (id, board_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(newId(), id, req.userId!, "owner", ts);
  });
  tx();
  const board = serializeBoard(id, req.userId!)!;
  logActivity(id, req.userId!, "board.create", { name: board.name });
  res.status(201).json({ board });
});

// Full board state for initial paint / direct API use. Requires membership.
boardsRouter.get("/:boardId/snapshot", requireBoard("viewer"), (req, res) => {
  const snap = buildSnapshot(req.boardId!, req.userId!, hub.presenceIds(req.boardId!));
  if (!snap) {
    res.status(404).json({ error: "Board not found" });
    return;
  }
  res.json({ snapshot: snap });
});

// Rename a board — owner only (R14/R16).
boardsRouter.patch("/:boardId", requireBoard("owner"), (req, res) => {
  const { name } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 120) {
    res.status(400).json({ error: "Board name is required" });
    return;
  }
  db.query("UPDATE boards SET name = ? WHERE id = ?").run(name.trim(), req.boardId!);
  const board = serializeBoard(req.boardId!, req.userId!)!;
  notifyMembers(req.boardId!, "board.upsert", board);
  logActivity(req.boardId!, req.userId!, "board.rename", { name: board.name });
  res.json({ board });
});

// Delete a board — owner only. Cascades columns/cards/invites via FK (R14).
boardsRouter.delete("/:boardId", requireBoard("owner"), (req, res) => {
  const boardId = req.boardId!;
  // Capture members before deletion so we can notify them.
  const memberIds = db
    .query<{ user_id: string }, [string]>(
      "SELECT user_id FROM memberships WHERE board_id = ?"
    )
    .all(boardId)
    .map((r) => r.user_id);
  db.query("DELETE FROM boards WHERE id = ?").run(boardId);
  for (const uid of memberIds) hub.sendToUser(uid, "board.delete", { id: boardId }, boardId);
  hub.dropBoard(boardId);
  res.json({ ok: true });
});
