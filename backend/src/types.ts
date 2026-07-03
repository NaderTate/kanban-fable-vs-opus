export type Role = "owner" | "admin" | "member" | "viewer";
export type InviteRole = "admin" | "member" | "viewer";

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: Role;
}

export interface ColumnDTO {
  id: string;
  boardId: string;
  name: string;
  position: string;
  wipLimit: number | null;
}

export interface CardDTO {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  position: string;
  dueDate: number | null;
  assignees: string[];
  labels: string[];
  commentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface LabelDTO {
  id: string;
  boardId: string;
  name: string;
  color: string;
}

export interface CommentDTO {
  id: string;
  cardId: string;
  boardId: string;
  authorId: string;
  authorName: string;
  body: string;
  mentions: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ActivityDTO {
  id: string;
  boardId: string;
  cardId: string | null;
  actorId: string;
  actorName: string;
  type: string;
  summary: string;
  kind: "normal" | "undo" | "redo";
  createdAt: number;
  seq: number;
}

export interface BoardSummary {
  id: string;
  name: string;
  ownerId: string;
  role: Role;
  memberCount: number;
}

export interface BoardState {
  board: { id: string; name: string; ownerId: string };
  role: Role;
  columns: ColumnDTO[];
  cards: CardDTO[];
  labels: LabelDTO[];
  members: Member[];
  activities: ActivityDTO[];
}

/** Realtime events broadcast to a board room. Client applies these to converge. */
export type BoardEvent =
  | { name: "column.upsert"; column: ColumnDTO }
  | { name: "column.delete"; id: string }
  | { name: "card.upsert"; card: CardDTO }
  | { name: "card.delete"; id: string }
  | { name: "label.upsert"; label: LabelDTO }
  | { name: "label.delete"; id: string }
  | { name: "comment.upsert"; comment: CommentDTO }
  | { name: "comment.delete"; id: string; cardId: string }
  | { name: "member.upsert"; member: Member }
  | { name: "member.remove"; userId: string }
  | { name: "board.update"; board: { id: string; name: string; ownerId: string } };

export type ServerMessage =
  | { type: "hello"; presence: string[] }
  | { type: "presence"; users: string[] }
  | { type: "event"; event: BoardEvent; activity: ActivityDTO | null }
  | { type: "role_changed"; role: Role }
  | { type: "kicked" }
  | { type: "board_deleted"; boardId: string }
  | { type: "board_list_changed" }
  | { type: "pong" };
