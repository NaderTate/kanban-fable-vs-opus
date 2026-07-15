import { create } from "zustand";
import { generateKeyBetween } from "fractional-indexing";
import { toast } from "sonner";
import { api, ApiError, getToken } from "../lib/api.ts";
import { BoardSocket, type ConnStatus } from "../lib/ws.ts";
import { useAuth } from "./auth.ts";
import type {
  Activity,
  BoardEvent,
  BoardState,
  Card,
  Column,
  Comment,
  Label,
  Member,
  Role,
  ServerMessage,
} from "../lib/types.ts";

type Access = "ok" | "kicked" | "deleted" | "denied" | "notfound";
interface MutOpts {
  record?: boolean;
  kind?: "undo" | "redo";
}
interface HistoryEntry {
  label: string;
  undo: () => Promise<unknown>;
  redo: () => Promise<unknown>;
}

interface BoardStore {
  boardId: string | null;
  board: BoardState["board"] | null;
  role: Role;
  columns: Column[];
  cards: Card[];
  labels: Label[];
  members: Member[];
  activities: Activity[];
  commentsByCard: Record<string, Comment[]>;
  presence: string[];
  status: ConnStatus;
  loading: boolean;
  access: Access;
  socket: BoardSocket | null;
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];

  openBoard: (boardId: string) => Promise<void>;
  closeBoard: () => void;
  resync: () => Promise<void>;

  // Column mutations
  createColumn: (name: string) => Promise<void>;
  renameColumn: (id: string, name: string) => Promise<void>;
  setWipLimit: (id: string, limit: number | null) => Promise<void>;
  moveColumn: (id: string, beforeId: string | null, afterId: string | null) => Promise<void>;
  deleteColumn: (id: string) => Promise<void>;

  // Card mutations
  createCard: (columnId: string, title: string) => Promise<string | null>;
  editCard: (
    id: string,
    changes: { title?: string; description?: string; dueDate?: number | null },
  ) => Promise<void>;
  moveCard: (
    id: string,
    toColumnId: string,
    beforeId: string | null,
    afterId: string | null,
  ) => Promise<void>;
  deleteCard: (id: string) => Promise<void>;
  addAssignee: (cardId: string, userId: string) => Promise<void>;
  removeAssignee: (cardId: string, userId: string) => Promise<void>;
  toggleCardLabel: (cardId: string, labelId: string, on: boolean) => Promise<void>;

  // Labels (admin)
  createLabel: (name: string, color: string) => Promise<void>;
  updateLabel: (id: string, name: string, color: string) => Promise<void>;
  deleteLabel: (id: string) => Promise<void>;

  // Comments
  loadComments: (cardId: string) => Promise<void>;
  addComment: (cardId: string, body: string) => Promise<void>;
  editComment: (cardId: string, id: string, body: string) => Promise<void>;
  deleteComment: (cardId: string, id: string) => Promise<void>;

  // Members / board
  invite: (email: string, role: string) => Promise<{ alreadyMember?: boolean; emailSent?: boolean }>;
  changeRole: (userId: string, role: string) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  renameBoard: (name: string) => Promise<void>;
  deleteBoard: () => Promise<void>;

  // History
  undo: () => Promise<void>;
  redo: () => Promise<void>;

  // selectors
  columnCards: (columnId: string) => Card[];
}

const MAX_HISTORY = 30;

function sortByPos<T extends { position: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
}

function mergeActivity(list: Activity[], act: Activity | null): Activity[] {
  if (!act || list.some((a) => a.id === act.id)) return list;
  return [...list, act].sort((a, b) => a.seq - b.seq).slice(-50);
}

export const useBoard = create<BoardStore>((set, get) => {
  /** Apply an authoritative event. Ordered WS delivery guarantees convergence. */
  function applyEvent(event: BoardEvent): void {
    const s = get();
    switch (event.name) {
      case "column.upsert": {
        const others = s.columns.filter((c) => c.id !== event.column.id);
        set({ columns: [...others, event.column] });
        break;
      }
      case "column.delete": {
        set({
          columns: s.columns.filter((c) => c.id !== event.id),
          cards: s.cards.filter((c) => c.columnId !== event.id),
        });
        break;
      }
      case "card.upsert": {
        const others = s.cards.filter((c) => c.id !== event.card.id);
        set({ cards: [...others, event.card] });
        break;
      }
      case "card.delete": {
        set({ cards: s.cards.filter((c) => c.id !== event.id) });
        break;
      }
      case "label.upsert": {
        const others = s.labels.filter((l) => l.id !== event.label.id);
        set({ labels: [...others, event.label] });
        break;
      }
      case "label.delete": {
        set({
          labels: s.labels.filter((l) => l.id !== event.id),
          cards: s.cards.map((c) =>
            c.labels.includes(event.id)
              ? { ...c, labels: c.labels.filter((id) => id !== event.id) }
              : c,
          ),
        });
        break;
      }
      case "comment.upsert": {
        const list = s.commentsByCard[event.comment.cardId];
        if (list) {
          const others = list.filter((c) => c.id !== event.comment.id);
          set({
            commentsByCard: {
              ...s.commentsByCard,
              [event.comment.cardId]: [...others, event.comment].sort(
                (a, b) => a.createdAt - b.createdAt,
              ),
            },
          });
        }
        break;
      }
      case "comment.delete": {
        const list = s.commentsByCard[event.cardId];
        if (list)
          set({
            commentsByCard: {
              ...s.commentsByCard,
              [event.cardId]: list.filter((c) => c.id !== event.id),
            },
          });
        break;
      }
      case "member.upsert": {
        const others = s.members.filter((m) => m.userId !== event.member.userId);
        set({ members: [...others, event.member] });
        break;
      }
      case "member.remove": {
        set({ members: s.members.filter((m) => m.userId !== event.userId) });
        break;
      }
      case "board.update": {
        set({ board: event.board });
        break;
      }
    }
  }

  function onMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case "hello":
      case "presence":
        set({ presence: msg.type === "hello" ? msg.presence : msg.users });
        break;
      case "event":
        applyEvent(msg.event);
        set((st) => ({ activities: mergeActivity(st.activities, msg.activity) }));
        break;
      case "role_changed":
        set({ role: msg.role });
        toast.info(`Your role is now ${msg.role}.`);
        break;
      case "kicked":
        set({ access: "kicked" });
        break;
      case "board_deleted":
        set({ access: "deleted" });
        void useAuth.getState().refreshBoards();
        break;
      case "board_list_changed":
        void useAuth.getState().refreshBoards();
        break;
      case "pong":
        break;
    }
  }

  function pushHistory(entry: HistoryEntry): void {
    set((s) => ({
      undoStack: [...s.undoStack, entry].slice(-MAX_HISTORY),
      redoStack: [],
    }));
  }

  /** Wrap a mutation with optimistic apply + server call + rollback-on-error. */
  async function run(
    optimistic: () => void,
    call: () => Promise<unknown>,
  ): Promise<boolean> {
    optimistic();
    try {
      await call();
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404)
        toast.message("That item no longer exists — skipped.");
      else toast.error(err instanceof ApiError ? err.message : "Something went wrong");
      await get().resync(); // reconcile to server truth (rollback)
      return false;
    }
  }

  function body(base: Record<string, unknown>, opts?: MutOpts): Record<string, unknown> {
    return opts?.kind ? { ...base, kind: opts.kind } : base;
  }

  const store: BoardStore = {
    boardId: null,
    board: null,
    role: "viewer",
    columns: [],
    cards: [],
    labels: [],
    members: [],
    activities: [],
    commentsByCard: {},
    presence: [],
    status: "connecting",
    loading: true,
    access: "ok",
    socket: null,
    undoStack: [],
    redoStack: [],

    columnCards: (columnId) => sortByPos(get().cards.filter((c) => c.columnId === columnId)),

    openBoard: async (boardId) => {
      get().closeBoard();
      set({
        boardId,
        loading: true,
        access: "ok",
        undoStack: [],
        redoStack: [],
        commentsByCard: {},
        activities: [],
        presence: [],
      });
      try {
        const state = await api.get<BoardState>(`/boards/${boardId}`);
        set({
          board: state.board,
          role: state.role,
          columns: state.columns,
          cards: state.cards,
          labels: state.labels,
          members: state.members,
          activities: state.activities,
          loading: false,
        });
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        set({ loading: false, access: status === 404 ? "notfound" : "denied" });
        return;
      }
      const token = getToken();
      if (!token) return;
      const socket = new BoardSocket(boardId, token, {
        onMessage,
        onStatus: (status) => set({ status }),
        onOpen: (isReconnect) => {
          if (isReconnect) void get().resync();
        },
      });
      socket.connect();
      set({ socket });
    },

    closeBoard: () => {
      get().socket?.close();
      set({ socket: null, status: "connecting" });
    },

    resync: async () => {
      const boardId = get().boardId;
      if (!boardId) return;
      try {
        const state = await api.get<BoardState>(`/boards/${boardId}`);
        set({
          board: state.board,
          role: state.role,
          columns: state.columns,
          cards: state.cards,
          labels: state.labels,
          members: state.members,
          activities: state.activities,
          access: "ok",
        });
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 403) set({ access: "kicked" });
        else if (status === 404) set({ access: "deleted" });
      }
    },

    // ── Columns ──────────────────────────────────────────────
    createColumn: async (name) => {
      const boardId = get().boardId!;
      const id = crypto.randomUUID();
      const last = sortByPos(get().columns).at(-1)?.position ?? null;
      const position = generateKeyBetween(last, null);
      const col: Column = { id, boardId, name, position, wipLimit: null };
      const ok = await run(
        () => applyEvent({ name: "column.upsert", column: col }),
        () => api.post(`/boards/${boardId}/columns`, { id, name }),
      );
      if (ok)
        pushHistory({
          label: `Add column "${name}"`,
          undo: () => _deleteColumnRaw(id, { record: false, kind: "undo" }),
          redo: () => _createColumnRaw(col, { record: false, kind: "redo" }),
        });
    },

    renameColumn: async (id, name) => {
      const boardId = get().boardId!;
      const prev = get().columns.find((c) => c.id === id);
      if (!prev) return;
      const prevName = prev.name;
      const ok = await run(
        () => applyEvent({ name: "column.upsert", column: { ...prev, name } }),
        () => api.patch(`/boards/${boardId}/columns/${id}`, { name }),
      );
      if (ok && name !== prevName)
        pushHistory({
          label: `Rename column`,
          undo: () => _renameColumnRaw(id, prevName, { record: false, kind: "undo" }),
          redo: () => _renameColumnRaw(id, name, { record: false, kind: "redo" }),
        });
    },

    setWipLimit: async (id, limit) => {
      const boardId = get().boardId!;
      const prev = get().columns.find((c) => c.id === id);
      if (!prev) return;
      await run(
        () => applyEvent({ name: "column.upsert", column: { ...prev, wipLimit: limit } }),
        () => api.patch(`/boards/${boardId}/columns/${id}`, { wipLimit: limit }),
      );
    },

    moveColumn: async (id, beforeId, afterId) => {
      const cols = sortByPos(get().columns);
      const cur = cols.find((c) => c.id === id);
      if (!cur) return;
      const idx = cols.findIndex((c) => c.id === id);
      const origBefore = cols[idx - 1]?.id ?? null;
      const origAfter = cols[idx + 1]?.id ?? null;
      await _moveColumnRaw(id, beforeId, afterId);
      pushHistory({
        label: "Reorder column",
        undo: () => _moveColumnRaw(id, origBefore, origAfter, { record: false, kind: "undo" }),
        redo: () => _moveColumnRaw(id, beforeId, afterId, { record: false, kind: "redo" }),
      });
    },

    deleteColumn: async (id) => {
      const col = get().columns.find((c) => c.id === id);
      if (!col) return;
      const snapshotCards = get().cards.filter((c) => c.columnId === id);
      const ok = await _deleteColumnRaw(id);
      if (ok)
        pushHistory({
          label: `Delete column "${col.name}"`,
          undo: async () => {
            await _createColumnRaw(col, { record: false, kind: "undo" });
            for (const c of sortByPos(snapshotCards))
              await _createCardRaw(c, { record: false, kind: "undo" });
          },
          redo: () => _deleteColumnRaw(id, { record: false, kind: "redo" }),
        });
    },

    // ── Cards ────────────────────────────────────────────────
    createCard: async (columnId, title) => {
      const boardId = get().boardId!;
      const id = crypto.randomUUID();
      const last = get().columnCards(columnId).at(-1)?.position ?? null;
      const now = Date.now();
      const card: Card = {
        id,
        boardId,
        columnId,
        title,
        description: "",
        position: generateKeyBetween(last, null),
        dueDate: null,
        assignees: [],
        labels: [],
        commentCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const ok = await run(
        () => applyEvent({ name: "card.upsert", card }),
        () => api.post(`/boards/${boardId}/cards`, { id, columnId, title }),
      );
      if (!ok) return null;
      pushHistory({
        label: `Add card "${title}"`,
        undo: () => _deleteCardRaw(id, { record: false, kind: "undo" }),
        redo: () => _createCardRaw(card, { record: false, kind: "redo" }),
      });
      return id;
    },

    editCard: async (id, changes) => {
      const boardId = get().boardId!;
      const prev = get().cards.find((c) => c.id === id);
      if (!prev) return;
      const before = { title: prev.title, description: prev.description, dueDate: prev.dueDate };
      const ok = await run(
        () =>
          applyEvent({
            name: "card.upsert",
            card: { ...prev, ...changes, updatedAt: Date.now() },
          }),
        () => api.patch(`/boards/${boardId}/cards/${id}`, changes),
      );
      if (ok)
        pushHistory({
          label: "Edit card",
          undo: () => _patchCardRaw(id, before, { record: false, kind: "undo" }),
          redo: () => _patchCardRaw(id, changes, { record: false, kind: "redo" }),
        });
    },

    moveCard: async (id, toColumnId, beforeId, afterId) => {
      const cur = get().cards.find((c) => c.id === id);
      if (!cur) return;
      const siblings = get().columnCards(cur.columnId);
      const idx = siblings.findIndex((c) => c.id === id);
      const origBefore = siblings[idx - 1]?.id ?? null;
      const origAfter = siblings[idx + 1]?.id ?? null;
      const origCol = cur.columnId;
      const ok = await _moveCardRaw(id, toColumnId, beforeId, afterId);
      if (ok)
        pushHistory({
          label: "Move card",
          undo: () =>
            _moveCardRaw(id, origCol, origBefore, origAfter, {
              record: false,
              kind: "undo",
            }),
          redo: () =>
            _moveCardRaw(id, toColumnId, beforeId, afterId, {
              record: false,
              kind: "redo",
            }),
        });
    },

    deleteCard: async (id) => {
      const snapshot = get().cards.find((c) => c.id === id);
      if (!snapshot) return;
      const ok = await _deleteCardRaw(id);
      if (ok)
        pushHistory({
          label: `Delete card "${snapshot.title}"`,
          undo: () => _createCardRaw(snapshot, { record: false, kind: "undo" }),
          redo: () => _deleteCardRaw(id, { record: false, kind: "redo" }),
        });
    },

    addAssignee: async (cardId, userId) => {
      const ok = await _setAssignee(cardId, userId, true);
      if (ok)
        pushHistory({
          label: "Assign member",
          undo: () => _setAssignee(cardId, userId, false, { record: false, kind: "undo" }),
          redo: () => _setAssignee(cardId, userId, true, { record: false, kind: "redo" }),
        });
    },
    removeAssignee: async (cardId, userId) => {
      const ok = await _setAssignee(cardId, userId, false);
      if (ok)
        pushHistory({
          label: "Unassign member",
          undo: () => _setAssignee(cardId, userId, true, { record: false, kind: "undo" }),
          redo: () => _setAssignee(cardId, userId, false, { record: false, kind: "redo" }),
        });
    },

    toggleCardLabel: async (cardId, labelId, on) => {
      const ok = await _setCardLabel(cardId, labelId, on);
      if (ok)
        pushHistory({
          label: on ? "Add label" : "Remove label",
          undo: () => _setCardLabel(cardId, labelId, !on, { record: false, kind: "undo" }),
          redo: () => _setCardLabel(cardId, labelId, on, { record: false, kind: "redo" }),
        });
    },

    // ── Labels (admin) ───────────────────────────────────────
    createLabel: async (name, color) => {
      const boardId = get().boardId!;
      const id = crypto.randomUUID();
      const label: Label = { id, boardId, name, color };
      await run(
        () => applyEvent({ name: "label.upsert", label }),
        () => api.post(`/boards/${boardId}/labels`, { id, name, color }),
      );
    },
    updateLabel: async (id, name, color) => {
      const boardId = get().boardId!;
      const prev = get().labels.find((l) => l.id === id);
      if (!prev) return;
      await run(
        () => applyEvent({ name: "label.upsert", label: { ...prev, name, color } }),
        () => api.patch(`/boards/${boardId}/labels/${id}`, { name, color }),
      );
    },
    deleteLabel: async (id) => {
      const boardId = get().boardId!;
      await run(
        () => applyEvent({ name: "label.delete", id }),
        () => api.del(`/boards/${boardId}/labels/${id}`),
      );
    },

    // ── Comments ─────────────────────────────────────────────
    loadComments: async (cardId) => {
      const boardId = get().boardId!;
      try {
        const { comments } = await api.get<{ comments: Comment[] }>(
          `/boards/${boardId}/cards/${cardId}/comments`,
        );
        set((s) => ({ commentsByCard: { ...s.commentsByCard, [cardId]: comments } }));
      } catch {
        /* ignore */
      }
    },
    addComment: async (cardId, bodyText) => {
      const boardId = get().boardId!;
      try {
        await api.post(`/boards/${boardId}/cards/${cardId}/comments`, { body: bodyText });
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't post comment");
      }
    },
    editComment: async (cardId, id, bodyText) => {
      const boardId = get().boardId!;
      try {
        await api.patch(`/boards/${boardId}/cards/${cardId}/comments/${id}`, { body: bodyText });
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't edit comment");
      }
    },
    deleteComment: async (cardId, id) => {
      const boardId = get().boardId!;
      try {
        await api.del(`/boards/${boardId}/cards/${cardId}/comments/${id}`);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't delete comment");
      }
    },

    // ── Members / board ──────────────────────────────────────
    invite: async (email, role) => {
      const boardId = get().boardId!;
      return api.post<{ alreadyMember?: boolean; emailSent?: boolean }>(
        `/boards/${boardId}/invitations`,
        { email, role },
      );
    },
    changeRole: async (userId, role) => {
      const boardId = get().boardId!;
      try {
        await api.patch(`/boards/${boardId}/members/${userId}`, { role });
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't change role");
      }
    },
    removeMember: async (userId) => {
      const boardId = get().boardId!;
      try {
        await api.del(`/boards/${boardId}/members/${userId}`);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't remove member");
      }
    },
    renameBoard: async (name) => {
      const boardId = get().boardId!;
      const prev = get().board;
      set((s) => ({ board: s.board ? { ...s.board, name } : s.board }));
      try {
        await api.patch(`/boards/${boardId}`, { name });
        void useAuth.getState().refreshBoards();
      } catch (err) {
        set({ board: prev });
        toast.error(err instanceof ApiError ? err.message : "Couldn't rename board");
      }
    },
    deleteBoard: async () => {
      const boardId = get().boardId!;
      try {
        await api.del(`/boards/${boardId}`);
        await useAuth.getState().refreshBoards();
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't delete board");
        throw err;
      }
    },

    // ── History ──────────────────────────────────────────────
    undo: async () => {
      const stack = get().undoStack;
      const entry = stack.at(-1);
      if (!entry) return;
      set({ undoStack: stack.slice(0, -1) });
      try {
        await entry.undo();
        set((s) => ({ redoStack: [...s.redoStack, entry].slice(-MAX_HISTORY) }));
      } catch {
        toast.message("Nothing to undo — that item is gone.");
      }
    },
    redo: async () => {
      const stack = get().redoStack;
      const entry = stack.at(-1);
      if (!entry) return;
      set({ redoStack: stack.slice(0, -1) });
      try {
        await entry.redo();
        set((s) => ({ undoStack: [...s.undoStack, entry].slice(-MAX_HISTORY) }));
      } catch {
        toast.message("Nothing to redo — that item is gone.");
      }
    },
  };

  // ── Low-level raw ops (used by mutations + history), hoisted ──
  async function _createColumnRaw(col: Column, opts?: MutOpts): Promise<boolean> {
    const boardId = get().boardId!;
    return run(
      () => applyEvent({ name: "column.upsert", column: col }),
      () => api.post(`/boards/${boardId}/columns`, body({ id: col.id, name: col.name }, opts)),
    );
  };
  async function _deleteColumnRaw(id: string, opts?: MutOpts): Promise<boolean> {
    const boardId = get().boardId!;
    return run(
      () => applyEvent({ name: "column.delete", id }),
      () => api.del(`/boards/${boardId}/columns/${id}`, opts?.kind ? { kind: opts.kind } : undefined),
    );
  };
  async function _renameColumnRaw(id: string, name: string, opts?: MutOpts): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().columns.find((c) => c.id === id);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    return run(
      () => applyEvent({ name: "column.upsert", column: { ...prev, name } }),
      () => api.patch(`/boards/${boardId}/columns/${id}`, body({ name }, opts)),
    );
  };
  async function _moveColumnRaw(
    id: string,
    beforeId: string | null,
    afterId: string | null,
    opts?: MutOpts,
  ): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().columns.find((c) => c.id === id);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    const beforeKey = beforeId ? get().columns.find((c) => c.id === beforeId)?.position ?? null : null;
    const afterKey = afterId ? get().columns.find((c) => c.id === afterId)?.position ?? null : null;
    let position: string;
    try {
      position = generateKeyBetween(beforeKey, afterKey);
    } catch {
      position = prev.position;
    }
    return run(
      () => applyEvent({ name: "column.upsert", column: { ...prev, position } }),
      () => api.post(`/boards/${boardId}/columns/${id}/move`, body({ beforeId, afterId }, opts)),
    );
  };

  async function _createCardRaw(card: Card, opts?: MutOpts): Promise<boolean> {
    const boardId = get().boardId!;
    // Re-append to end of its column for a clean, valid position.
    const last = get().columnCards(card.columnId).at(-1)?.position ?? null;
    const restored: Card = { ...card, position: generateKeyBetween(last, null), commentCount: 0 };
    const ok = await run(
      () => applyEvent({ name: "card.upsert", card: restored }),
      () =>
        api.post(
          `/boards/${boardId}/cards`,
          body(
            { id: card.id, columnId: card.columnId, title: card.title, description: card.description, dueDate: card.dueDate },
            opts,
          ),
        ),
    );
    // Restore assignees/labels that existed on the snapshot (best-effort).
    if (ok) {
      for (const uid of card.assignees)
        await _setAssignee(card.id, uid, true, { record: false, kind: opts?.kind });
      for (const lid of card.labels)
        if (get().labels.some((l) => l.id === lid))
          await _setCardLabel(card.id, lid, true, { record: false, kind: opts?.kind });
    }
    return ok;
  };
  async function _deleteCardRaw(id: string, opts?: MutOpts): Promise<boolean> {
    const boardId = get().boardId!;
    return run(
      () => applyEvent({ name: "card.delete", id }),
      () => api.del(`/boards/${boardId}/cards/${id}`, opts?.kind ? { kind: opts.kind } : undefined),
    );
  };
  async function _patchCardRaw(
    id: string,
    changes: { title?: string; description?: string; dueDate?: number | null },
    opts?: MutOpts,
  ): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().cards.find((c) => c.id === id);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    return run(
      () => applyEvent({ name: "card.upsert", card: { ...prev, ...changes, updatedAt: Date.now() } }),
      () => api.patch(`/boards/${boardId}/cards/${id}`, body({ ...changes }, opts)),
    );
  };
  async function _moveCardRaw(
    id: string,
    toColumnId: string,
    beforeId: string | null,
    afterId: string | null,
    opts?: MutOpts,
  ): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().cards.find((c) => c.id === id);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    const beforeKey = beforeId ? get().cards.find((c) => c.id === beforeId)?.position ?? null : null;
    const afterKey = afterId ? get().cards.find((c) => c.id === afterId)?.position ?? null : null;
    let position: string;
    try {
      position = generateKeyBetween(beforeKey, afterKey);
    } catch {
      position = prev.position;
    }
    return run(
      () =>
        applyEvent({
          name: "card.upsert",
          card: { ...prev, columnId: toColumnId, position, updatedAt: Date.now() },
        }),
      () =>
        api.post(
          `/boards/${boardId}/cards/${id}/move`,
          body({ columnId: toColumnId, beforeId, afterId }, opts),
        ),
    );
  };
  async function _setAssignee(
    cardId: string,
    userId: string,
    on: boolean,
    opts?: MutOpts,
  ): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().cards.find((c) => c.id === cardId);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    const assignees = on
      ? [...new Set([...prev.assignees, userId])]
      : prev.assignees.filter((u) => u !== userId);
    return run(
      () => applyEvent({ name: "card.upsert", card: { ...prev, assignees } }),
      () =>
        on
          ? api.post(`/boards/${boardId}/cards/${cardId}/assignees`, body({ userId }, opts))
          : api.del(
              `/boards/${boardId}/cards/${cardId}/assignees/${userId}`,
              opts?.kind ? { kind: opts.kind } : undefined,
            ),
    );
  };
  async function _setCardLabel(
    cardId: string,
    labelId: string,
    on: boolean,
    opts?: MutOpts,
  ): Promise<boolean> {
    const boardId = get().boardId!;
    const prev = get().cards.find((c) => c.id === cardId);
    if (!prev) {
      toast.message("That item no longer exists — skipped.");
      return false;
    }
    const labels = on
      ? [...new Set([...prev.labels, labelId])]
      : prev.labels.filter((l) => l !== labelId);
    return run(
      () => applyEvent({ name: "card.upsert", card: { ...prev, labels } }),
      () =>
        on
          ? api.post(`/boards/${boardId}/cards/${cardId}/labels`, body({ labelId }, opts))
          : api.del(
              `/boards/${boardId}/cards/${cardId}/labels/${labelId}`,
              opts?.kind ? { kind: opts.kind } : undefined,
            ),
    );
  };

  return store;
});
