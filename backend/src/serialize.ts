import { db } from "./db.ts";
import { getMembership } from "./permissions.ts";
import type {
  ActivityDTO,
  BoardDTO,
  CardDTO,
  ColumnDTO,
  CommentDTO,
  LabelDTO,
  MemberDTO,
  Role,
  SnapshotDTO,
} from "./types.ts";

// --- boards ----------------------------------------------------------------

export function serializeBoard(boardId: string, userId: string): BoardDTO | null {
  const row = db
    .query<{ id: string; name: string; owner_id: string; created_at: number }, [string]>(
      "SELECT * FROM boards WHERE id = ?"
    )
    .get(boardId);
  if (!row) return null;
  const membership = getMembership(boardId, userId);
  return {
    id: row.id,
    name: row.name,
    ownerId: row.owner_id,
    createdAt: row.created_at,
    role: (membership?.role ?? "viewer") as Role,
  };
}

// --- columns ---------------------------------------------------------------

export function serializeColumn(columnId: string): ColumnDTO | null {
  const row = db
    .query<
      {
        id: string;
        board_id: string;
        name: string;
        position: number;
        wip_limit: number | null;
        created_at: number;
      },
      [string]
    >("SELECT * FROM columns WHERE id = ?")
    .get(columnId);
  if (!row) return null;
  return {
    id: row.id,
    boardId: row.board_id,
    name: row.name,
    position: row.position,
    wipLimit: row.wip_limit,
    createdAt: row.created_at,
  };
}

export function listColumns(boardId: string): ColumnDTO[] {
  return db
    .query<
      {
        id: string;
        board_id: string;
        name: string;
        position: number;
        wip_limit: number | null;
        created_at: number;
      },
      [string]
    >("SELECT * FROM columns WHERE board_id = ? ORDER BY position ASC")
    .all(boardId)
    .map((row) => ({
      id: row.id,
      boardId: row.board_id,
      name: row.name,
      position: row.position,
      wipLimit: row.wip_limit,
      createdAt: row.created_at,
    }));
}

// --- cards -----------------------------------------------------------------

interface CardRow {
  id: string;
  column_id: string;
  board_id: string;
  title: string;
  description: string;
  position: number;
  due_date: number | null;
  created_at: number;
  updated_at: number;
}

function cardFromRow(row: CardRow): CardDTO {
  const assignees = db
    .query<{ user_id: string }, [string]>(
      "SELECT user_id FROM assignments WHERE card_id = ? ORDER BY user_id"
    )
    .all(row.id)
    .map((r) => r.user_id);
  const labelIds = db
    .query<{ label_id: string }, [string]>(
      "SELECT label_id FROM card_labels WHERE card_id = ?"
    )
    .all(row.id)
    .map((r) => r.label_id);
  const commentCount =
    db
      .query<{ c: number }, [string]>(
        "SELECT COUNT(*) as c FROM comments WHERE card_id = ?"
      )
      .get(row.id)?.c ?? 0;
  return {
    id: row.id,
    columnId: row.column_id,
    boardId: row.board_id,
    title: row.title,
    description: row.description,
    position: row.position,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    assignees,
    labelIds,
    commentCount,
  };
}

export function serializeCard(cardId: string): CardDTO | null {
  const row = db.query<CardRow, [string]>("SELECT * FROM cards WHERE id = ?").get(cardId);
  return row ? cardFromRow(row) : null;
}

export function listCards(boardId: string): CardDTO[] {
  return db
    .query<CardRow, [string]>(
      "SELECT * FROM cards WHERE board_id = ? ORDER BY position ASC"
    )
    .all(boardId)
    .map(cardFromRow);
}

// --- labels ----------------------------------------------------------------

export function serializeLabel(labelId: string): LabelDTO | null {
  const row = db
    .query<{ id: string; board_id: string; name: string; color: string }, [string]>(
      "SELECT * FROM labels WHERE id = ?"
    )
    .get(labelId);
  if (!row) return null;
  return { id: row.id, boardId: row.board_id, name: row.name, color: row.color };
}

export function listLabels(boardId: string): LabelDTO[] {
  return db
    .query<{ id: string; board_id: string; name: string; color: string }, [string]>(
      "SELECT * FROM labels WHERE board_id = ? ORDER BY name ASC"
    )
    .all(boardId)
    .map((r) => ({ id: r.id, boardId: r.board_id, name: r.name, color: r.color }));
}

// --- comments --------------------------------------------------------------

export function serializeComment(commentId: string): CommentDTO | null {
  const row = db
    .query<
      {
        id: string;
        card_id: string;
        board_id: string;
        author_id: string;
        body: string;
        created_at: number;
        updated_at: number;
      },
      [string]
    >("SELECT * FROM comments WHERE id = ?")
    .get(commentId);
  if (!row) return null;
  const mentions = db
    .query<{ user_id: string }, [string]>(
      "SELECT user_id FROM comment_mentions WHERE comment_id = ?"
    )
    .all(row.id)
    .map((r) => r.user_id);
  return {
    id: row.id,
    cardId: row.card_id,
    boardId: row.board_id,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    mentions,
  };
}

export function listComments(cardId: string): CommentDTO[] {
  return db
    .query<{ id: string }, [string]>(
      "SELECT id FROM comments WHERE card_id = ? ORDER BY created_at ASC"
    )
    .all(cardId)
    .map((r) => serializeComment(r.id))
    .filter((c): c is CommentDTO => c !== null);
}

// --- members ---------------------------------------------------------------

export function serializeMember(boardId: string, userId: string): MemberDTO | null {
  const row = db
    .query<
      { role: string; created_at: number; name: string; email: string },
      [string, string]
    >(
      `SELECT m.role as role, m.created_at as created_at, u.name as name, u.email as email
       FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.board_id = ? AND m.user_id = ?`
    )
    .get(boardId, userId);
  if (!row) return null;
  return {
    userId,
    boardId,
    name: row.name,
    email: row.email,
    role: row.role as Role,
    createdAt: row.created_at,
  };
}

export function listMembers(boardId: string): MemberDTO[] {
  return db
    .query<
      { user_id: string; role: string; created_at: number; name: string; email: string },
      [string]
    >(
      `SELECT m.user_id as user_id, m.role as role, m.created_at as created_at,
              u.name as name, u.email as email
       FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.board_id = ?
       ORDER BY m.created_at ASC`
    )
    .all(boardId)
    .map((row) => ({
      userId: row.user_id,
      boardId,
      name: row.name,
      email: row.email,
      role: row.role as Role,
      createdAt: row.created_at,
    }));
}

// --- activity --------------------------------------------------------------

interface ActivityRow {
  id: number;
  board_id: string;
  card_id: string | null;
  actor_id: string;
  type: string;
  data: string;
  kind: string;
  created_at: number;
}

function activityFromRow(row: ActivityRow): ActivityDTO {
  const actorName =
    db
      .query<{ name: string }, [string]>("SELECT name FROM users WHERE id = ?")
      .get(row.actor_id)?.name ?? "Someone";
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(row.data) as Record<string, unknown>;
  } catch {
    data = {};
  }
  return {
    id: row.id,
    boardId: row.board_id,
    cardId: row.card_id,
    actorId: row.actor_id,
    actorName,
    type: row.type,
    data,
    kind: row.kind as ActivityDTO["kind"],
    createdAt: row.created_at,
  };
}

export function serializeActivity(id: number): ActivityDTO | null {
  const row = db
    .query<ActivityRow, [number]>("SELECT * FROM activity WHERE id = ?")
    .get(id);
  return row ? activityFromRow(row) : null;
}

export function listActivity(boardId: string, limit = 50): ActivityDTO[] {
  return db
    .query<ActivityRow, [string, number]>(
      "SELECT * FROM activity WHERE board_id = ? ORDER BY id DESC LIMIT ?"
    )
    .all(boardId, limit)
    .map(activityFromRow);
}

// --- snapshot --------------------------------------------------------------

export function buildSnapshot(
  boardId: string,
  userId: string,
  presence: string[]
): SnapshotDTO | null {
  const board = serializeBoard(boardId, userId);
  if (!board) return null;
  return {
    board,
    columns: listColumns(boardId),
    cards: listCards(boardId),
    labels: listLabels(boardId),
    members: listMembers(boardId),
    activity: listActivity(boardId, 50),
    presence,
  };
}
