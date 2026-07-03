import type {
  BoardDTO,
  CardDTO,
  ColumnDTO,
  CommentDTO,
  LabelDTO,
  PublicUser,
  Role,
  SnapshotDTO,
} from "../types.ts";

const TOKEN_KEY = "kanban.token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions {
  auth?: boolean; // attach bearer token (default true)
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth !== false) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let resp: Response;
  try {
    resp = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Network error — the server is unreachable");
  }
  const text = await resp.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  if (!resp.ok) {
    const j = (json ?? {}) as { error?: string; code?: string };
    throw new ApiError(resp.status, j.error ?? `Request failed (${resp.status})`, j.code);
  }
  return json as T;
}

// --- auth ------------------------------------------------------------------

export const api = {
  signup: (email: string, name: string, password: string) =>
    request<{ token: string; user: PublicUser }>(
      "POST",
      "/api/auth/signup",
      { email, name, password },
      { auth: false }
    ),
  login: (email: string, password: string) =>
    request<{ token: string; user: PublicUser }>(
      "POST",
      "/api/auth/login",
      { email, password },
      { auth: false }
    ),
  me: () => request<{ user: PublicUser }>("GET", "/api/auth/me"),
  logout: () => request<{ ok: true }>("POST", "/api/auth/logout"),

  // --- boards --------------------------------------------------------------
  listBoards: () => request<{ boards: BoardDTO[] }>("GET", "/api/boards"),
  createBoard: (name: string) =>
    request<{ board: BoardDTO }>("POST", "/api/boards", { name }),
  snapshot: (boardId: string) =>
    request<{ snapshot: SnapshotDTO }>("GET", `/api/boards/${boardId}/snapshot`),
  renameBoard: (boardId: string, name: string) =>
    request<{ board: BoardDTO }>("PATCH", `/api/boards/${boardId}`, { name }),
  deleteBoard: (boardId: string) =>
    request<{ ok: true }>("DELETE", `/api/boards/${boardId}`),

  // --- columns -------------------------------------------------------------
  createColumn: (boardId: string, name: string) =>
    request<{ column: ColumnDTO }>("POST", `/api/boards/${boardId}/columns`, { name }),
  updateColumn: (
    boardId: string,
    columnId: string,
    patch: { name?: string; position?: number; _kind?: string }
  ) =>
    request<{ column: ColumnDTO }>(
      "PATCH",
      `/api/boards/${boardId}/columns/${columnId}`,
      patch
    ),
  setColumnWip: (boardId: string, columnId: string, wipLimit: number | null) =>
    request<{ column: ColumnDTO }>(
      "PUT",
      `/api/boards/${boardId}/columns/${columnId}/wip`,
      { wipLimit }
    ),
  deleteColumn: (boardId: string, columnId: string, _kind?: string) =>
    request<{ ok: true }>("DELETE", `/api/boards/${boardId}/columns/${columnId}`, {
      _kind,
    }),

  // --- cards ---------------------------------------------------------------
  createCard: (
    boardId: string,
    input: {
      columnId: string;
      title: string;
      description?: string;
      dueDate?: number | null;
      position?: number;
      _kind?: string;
    }
  ) => request<{ card: CardDTO }>("POST", `/api/boards/${boardId}/cards`, input),
  restoreCard: (boardId: string, card: CardDTO, _kind?: string) =>
    request<{ card: CardDTO }>("POST", `/api/boards/${boardId}/cards/restore`, {
      card,
      _kind,
    }),
  updateCard: (
    boardId: string,
    cardId: string,
    patch: { title?: string; description?: string; dueDate?: number | null; _kind?: string }
  ) => request<{ card: CardDTO }>("PATCH", `/api/boards/${boardId}/cards/${cardId}`, patch),
  moveCard: (
    boardId: string,
    cardId: string,
    columnId: string,
    position: number,
    _kind?: string
  ) =>
    request<{ card: CardDTO }>("PATCH", `/api/boards/${boardId}/cards/${cardId}/move`, {
      columnId,
      position,
      _kind,
    }),
  deleteCard: (boardId: string, cardId: string, _kind?: string) =>
    request<{ ok: true; card: CardDTO }>(
      "DELETE",
      `/api/boards/${boardId}/cards/${cardId}`,
      { _kind }
    ),

  // --- assignments ---------------------------------------------------------
  setAssignees: (boardId: string, cardId: string, userIds: string[], _kind?: string) =>
    request<{ card: CardDTO }>(
      "PUT",
      `/api/boards/${boardId}/cards/${cardId}/assignees`,
      { userIds, _kind }
    ),

  // --- labels --------------------------------------------------------------
  listLabels: (boardId: string) =>
    request<{ labels: LabelDTO[] }>("GET", `/api/boards/${boardId}/labels`),
  createLabel: (boardId: string, name: string, color: string) =>
    request<{ label: LabelDTO }>("POST", `/api/boards/${boardId}/labels`, { name, color }),
  updateLabel: (boardId: string, labelId: string, patch: { name?: string; color?: string }) =>
    request<{ label: LabelDTO }>("PATCH", `/api/boards/${boardId}/labels/${labelId}`, patch),
  deleteLabel: (boardId: string, labelId: string) =>
    request<{ ok: true }>("DELETE", `/api/boards/${boardId}/labels/${labelId}`),
  setCardLabels: (boardId: string, cardId: string, labelIds: string[], _kind?: string) =>
    request<{ card: CardDTO }>("PUT", `/api/boards/${boardId}/cards/${cardId}/labels`, {
      labelIds,
      _kind,
    }),

  // --- comments ------------------------------------------------------------
  listComments: (boardId: string, cardId: string) =>
    request<{ comments: CommentDTO[] }>(
      "GET",
      `/api/boards/${boardId}/cards/${cardId}/comments`
    ),
  createComment: (boardId: string, cardId: string, body: string, mentions: string[]) =>
    request<{ comment: CommentDTO }>(
      "POST",
      `/api/boards/${boardId}/cards/${cardId}/comments`,
      { body, mentions }
    ),
  updateComment: (
    boardId: string,
    cardId: string,
    commentId: string,
    body: string,
    mentions: string[]
  ) =>
    request<{ comment: CommentDTO }>(
      "PATCH",
      `/api/boards/${boardId}/cards/${cardId}/comments/${commentId}`,
      { body, mentions }
    ),
  deleteComment: (boardId: string, cardId: string, commentId: string) =>
    request<{ ok: true }>(
      "DELETE",
      `/api/boards/${boardId}/cards/${cardId}/comments/${commentId}`
    ),

  // --- members / invitations ----------------------------------------------
  invite: (boardId: string, email: string, role: Role) =>
    request<{ invitation: { id: string; email: string; role: Role } }>(
      "POST",
      `/api/boards/${boardId}/invitations`,
      { email, role }
    ),
  changeRole: (boardId: string, userId: string, role: Role) =>
    request<{ member: MemberLike }>("PATCH", `/api/boards/${boardId}/members/${userId}`, {
      role,
    }),
  kickMember: (boardId: string, userId: string) =>
    request<{ ok: true }>("DELETE", `/api/boards/${boardId}/members/${userId}`),

  // --- activity ------------------------------------------------------------
  cardActivity: (boardId: string, cardId: string) =>
    request<{ activity: import("../types.ts").ActivityDTO[] }>(
      "GET",
      `/api/boards/${boardId}/cards/${cardId}/activity`
    ),

  // --- invitations (public accept flow) -----------------------------------
  inviteInfo: (token: string) =>
    request<{ boardName: string; email: string; role: Role; inviterName: string }>(
      "GET",
      `/api/invitations/${encodeURIComponent(token)}`,
      undefined,
      { auth: false }
    ),
  acceptInviteAuthed: (token: string) =>
    request<{ boardId: string }>("POST", `/api/invitations/${encodeURIComponent(token)}/accept`),
  acceptInviteSignup: (token: string, name: string, password: string) =>
    request<{ token: string; user: PublicUser; boardId: string }>(
      "POST",
      `/api/invitations/${encodeURIComponent(token)}/accept-signup`,
      { name, password },
      { auth: false }
    ),
};

interface MemberLike {
  userId: string;
  role: Role;
}
