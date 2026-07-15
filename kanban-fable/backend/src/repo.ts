import { db, nextSeq } from "./db.ts";
import { newId } from "./auth.ts";
import type {
  ActivityDTO,
  BoardState,
  BoardSummary,
  CardDTO,
  ColumnDTO,
  CommentDTO,
  LabelDTO,
  Member,
  Role,
} from "./types.ts";

export function getMembership(
  boardId: string,
  userId: string,
): { role: Role } | null {
  return (
    db
      .query<{ role: Role }, [string, string]>(
        "SELECT role FROM memberships WHERE board_id = ? AND user_id = ?",
      )
      .get(boardId, userId) ?? null
  );
}

export function boardExists(boardId: string): boolean {
  return !!db
    .query<{ id: string }, [string]>("SELECT id FROM boards WHERE id = ?")
    .get(boardId);
}

export function listBoardsForUser(userId: string): BoardSummary[] {
  return db
    .query<BoardSummary, [string]>(
      `SELECT b.id AS id, b.name AS name, b.owner_id AS ownerId, m.role AS role,
              (SELECT COUNT(*) FROM memberships mm WHERE mm.board_id = b.id) AS memberCount
         FROM boards b
         JOIN memberships m ON m.board_id = b.id AND m.user_id = ?
        ORDER BY b.created_at ASC`,
    )
    .all(userId);
}

interface CardRow {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  position: string;
  dueDate: number | null;
  createdAt: number;
  updatedAt: number;
}

export function cardDTO(cardId: string): CardDTO | null {
  const row = db
    .query<CardRow, [string]>(
      `SELECT id, board_id AS boardId, column_id AS columnId, title, description,
              position, due_date AS dueDate, created_at AS createdAt, updated_at AS updatedAt
         FROM cards WHERE id = ?`,
    )
    .get(cardId);
  if (!row) return null;
  const assignees = db
    .query<{ user_id: string }, [string]>(
      "SELECT user_id FROM assignments WHERE card_id = ?",
    )
    .all(cardId)
    .map((r) => r.user_id);
  const labels = db
    .query<{ label_id: string }, [string]>(
      "SELECT label_id FROM card_labels WHERE card_id = ?",
    )
    .all(cardId)
    .map((r) => r.label_id);
  const commentCount =
    db
      .query<{ c: number }, [string]>(
        "SELECT COUNT(*) AS c FROM comments WHERE card_id = ?",
      )
      .get(cardId)?.c ?? 0;
  return { ...row, assignees, labels, commentCount };
}

export function columnDTO(columnId: string): ColumnDTO | null {
  return (
    db
      .query<ColumnDTO, [string]>(
        `SELECT id, board_id AS boardId, name, position, wip_limit AS wipLimit
           FROM columns WHERE id = ?`,
      )
      .get(columnId) ?? null
  );
}

export function columnCardCount(columnId: string): number {
  return (
    db
      .query<{ c: number }, [string]>(
        "SELECT COUNT(*) AS c FROM cards WHERE column_id = ?",
      )
      .get(columnId)?.c ?? 0
  );
}

export function labelDTO(labelId: string): LabelDTO | null {
  return (
    db
      .query<LabelDTO, [string]>(
        "SELECT id, board_id AS boardId, name, color FROM labels WHERE id = ?",
      )
      .get(labelId) ?? null
  );
}

export function commentDTO(commentId: string): CommentDTO | null {
  const row = db
    .query<
      Omit<CommentDTO, "mentions"> & { mentions: string },
      [string]
    >(
      `SELECT c.id, c.card_id AS cardId, c.board_id AS boardId, c.author_id AS authorId,
              u.name AS authorName, c.body, c.mentions,
              c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM comments c JOIN users u ON u.id = c.author_id
        WHERE c.id = ?`,
    )
    .get(commentId);
  if (!row) return null;
  return { ...row, mentions: JSON.parse(row.mentions) as string[] };
}

export function memberDTO(boardId: string, userId: string): Member | null {
  return (
    db
      .query<Member, [string, string]>(
        `SELECT m.user_id AS userId, u.name AS name, u.email AS email, m.role AS role
           FROM memberships m JOIN users u ON u.id = m.user_id
          WHERE m.board_id = ? AND m.user_id = ?`,
      )
      .get(boardId, userId) ?? null
  );
}

export function listMembers(boardId: string): Member[] {
  return db
    .query<Member, [string]>(
      `SELECT m.user_id AS userId, u.name AS name, u.email AS email, m.role AS role
         FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.board_id = ?
        ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'member' THEN 2 ELSE 3 END, u.name`,
    )
    .all(boardId);
}

export function getBoardState(boardId: string, userId: string): BoardState | null {
  const board = db
    .query<{ id: string; name: string; ownerId: string }, [string]>(
      "SELECT id, name, owner_id AS ownerId FROM boards WHERE id = ?",
    )
    .get(boardId);
  const membership = getMembership(boardId, userId);
  if (!board || !membership) return null;

  const columns = db
    .query<ColumnDTO, [string]>(
      `SELECT id, board_id AS boardId, name, position, wip_limit AS wipLimit
         FROM columns WHERE board_id = ? ORDER BY position`,
    )
    .all(boardId);

  const cardRows = db
    .query<CardRow, [string]>(
      `SELECT id, board_id AS boardId, column_id AS columnId, title, description,
              position, due_date AS dueDate, created_at AS createdAt, updated_at AS updatedAt
         FROM cards WHERE board_id = ? ORDER BY position`,
    )
    .all(boardId);
  const cards: CardDTO[] = cardRows.map((row) => {
    const assignees = db
      .query<{ user_id: string }, [string]>(
        "SELECT user_id FROM assignments WHERE card_id = ?",
      )
      .all(row.id)
      .map((r) => r.user_id);
    const labels = db
      .query<{ label_id: string }, [string]>(
        "SELECT label_id FROM card_labels WHERE card_id = ?",
      )
      .all(row.id)
      .map((r) => r.label_id);
    const commentCount =
      db
        .query<{ c: number }, [string]>(
          "SELECT COUNT(*) AS c FROM comments WHERE card_id = ?",
        )
        .get(row.id)?.c ?? 0;
    return { ...row, assignees, labels, commentCount };
  });

  const labels = db
    .query<LabelDTO, [string]>(
      "SELECT id, board_id AS boardId, name, color FROM labels WHERE board_id = ? ORDER BY name",
    )
    .all(boardId);

  const activities = listActivities(boardId, 50);

  return {
    board,
    role: membership.role,
    columns,
    cards,
    labels,
    members: listMembers(boardId),
    activities,
  };
}

export function listActivities(boardId: string, limit: number): ActivityDTO[] {
  return db
    .query<ActivityDTO, [string, number]>(
      `SELECT id, board_id AS boardId, card_id AS cardId, actor_id AS actorId,
              actor_name AS actorName, type, summary, kind, created_at AS createdAt, seq
         FROM activities WHERE board_id = ? ORDER BY seq DESC LIMIT ?`,
    )
    .all(boardId, limit)
    .reverse();
}

export function listCardActivities(cardId: string, limit: number): ActivityDTO[] {
  return db
    .query<ActivityDTO, [string, number]>(
      `SELECT id, board_id AS boardId, card_id AS cardId, actor_id AS actorId,
              actor_name AS actorName, type, summary, kind, created_at AS createdAt, seq
         FROM activities WHERE card_id = ? ORDER BY seq DESC LIMIT ?`,
    )
    .all(cardId, limit)
    .reverse();
}

export function logActivity(opts: {
  boardId: string;
  cardId: string | null;
  actorId: string;
  actorName: string;
  type: string;
  summary: string;
  kind?: "normal" | "undo" | "redo";
}): ActivityDTO {
  const id = newId();
  const createdAt = Date.now();
  const seq = nextSeq();
  const kind = opts.kind ?? "normal";
  db.query(
    `INSERT INTO activities (id, board_id, card_id, actor_id, actor_name, type, summary, kind, created_at, seq)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    opts.boardId,
    opts.cardId,
    opts.actorId,
    opts.actorName,
    opts.type,
    opts.summary,
    kind,
    createdAt,
    seq,
  );
  return {
    id,
    boardId: opts.boardId,
    cardId: opts.cardId,
    actorId: opts.actorId,
    actorName: opts.actorName,
    type: opts.type,
    summary: opts.summary,
    kind,
    createdAt,
    seq,
  };
}
