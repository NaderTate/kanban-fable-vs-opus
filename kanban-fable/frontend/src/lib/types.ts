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

export interface Column {
  id: string;
  boardId: string;
  name: string;
  position: string;
  wipLimit: number | null;
}

export interface Card {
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

export interface Label {
  id: string;
  boardId: string;
  name: string;
  color: string;
}

export interface Comment {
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

export interface Activity {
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
  columns: Column[];
  cards: Card[];
  labels: Label[];
  members: Member[];
  activities: Activity[];
}

export type BoardEvent =
  | { name: "column.upsert"; column: Column }
  | { name: "column.delete"; id: string }
  | { name: "card.upsert"; card: Card }
  | { name: "card.delete"; id: string }
  | { name: "label.upsert"; label: Label }
  | { name: "label.delete"; id: string }
  | { name: "comment.upsert"; comment: Comment }
  | { name: "comment.delete"; id: string; cardId: string }
  | { name: "member.upsert"; member: Member }
  | { name: "member.remove"; userId: string }
  | { name: "board.update"; board: { id: string; name: string; ownerId: string } };

export type ServerMessage =
  | { type: "hello"; presence: string[] }
  | { type: "presence"; users: string[] }
  | { type: "event"; event: BoardEvent; activity: Activity | null }
  | { type: "role_changed"; role: Role }
  | { type: "kicked" }
  | { type: "board_deleted"; boardId: string }
  | { type: "board_list_changed" }
  | { type: "pong" };
