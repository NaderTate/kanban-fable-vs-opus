export type Role = "owner" | "admin" | "member" | "viewer";

export const ROLE_RANK: Record<Role, number> = {
  viewer: 0,
  member: 1,
  admin: 2,
  owner: 3,
};

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: number;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
}

export interface BoardDTO {
  id: string;
  name: string;
  ownerId: string;
  createdAt: number;
  role: Role; // requesting user's role on this board
}

export interface MemberDTO {
  userId: string;
  boardId: string;
  name: string;
  email: string;
  role: Role;
  createdAt: number;
}

export interface ColumnDTO {
  id: string;
  boardId: string;
  name: string;
  position: number;
  wipLimit: number | null;
  createdAt: number;
}

export interface CardDTO {
  id: string;
  columnId: string;
  boardId: string;
  title: string;
  description: string;
  position: number;
  dueDate: number | null;
  createdAt: number;
  updatedAt: number;
  assignees: string[]; // user ids
  labelIds: string[];
  commentCount: number;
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
  body: string;
  createdAt: number;
  updatedAt: number;
  mentions: string[]; // user ids
}

export type ActivityKind = "normal" | "undo" | "redo";

export interface ActivityDTO {
  id: number;
  boardId: string;
  cardId: string | null;
  actorId: string;
  actorName: string;
  type: string;
  data: Record<string, unknown>;
  kind: ActivityKind;
  createdAt: number;
}

export interface InvitationDTO {
  id: string;
  boardId: string;
  email: string;
  role: Role;
  status: "pending" | "accepted" | "revoked";
  createdAt: number;
  expiresAt: number;
}

export interface SnapshotDTO {
  board: BoardDTO;
  columns: ColumnDTO[];
  cards: CardDTO[];
  labels: LabelDTO[];
  members: MemberDTO[];
  activity: ActivityDTO[];
  presence: string[]; // connected user ids
}
