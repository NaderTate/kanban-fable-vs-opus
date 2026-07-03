import { create } from "zustand";
import { toast } from "sonner";
import {
  api,
  ApiError,
  clearToken,
  getToken,
  setToken,
} from "./lib/api.ts";
import { RealtimeClient, type ConnStatus } from "./lib/ws.ts";
import type {
  ActivityDTO,
  BoardDTO,
  CardDTO,
  ColumnDTO,
  CommentDTO,
  LabelDTO,
  MemberDTO,
  PublicUser,
  Role,
  ServerMessage,
  SnapshotDTO,
} from "./types.ts";

export interface FilterState {
  labelIds: string[];
  assignees: string[];
  due: "any" | "overdue" | "has" | "none";
  text: string;
}

export const EMPTY_FILTER: FilterState = { labelIds: [], assignees: [], due: "any", text: "" };

interface BoardData {
  board: BoardDTO;
  columns: Record<string, ColumnDTO>;
  cards: Record<string, CardDTO>;
  labels: Record<string, LabelDTO>;
  members: Record<string, MemberDTO>;
  activity: ActivityDTO[];
  presence: PublicUser[];
}

interface UndoEntry {
  describe: string;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

interface StoreState {
  // auth
  user: PublicUser | null;
  authReady: boolean;

  // boards
  boards: BoardDTO[];
  boardsReady: boolean;
  activeBoardId: string | null;
  data: BoardData | null;
  boardLoading: boolean;
  lockedOut: boolean; // membership revoked / non-member

  // realtime
  conn: ConnStatus;

  // undo/redo (per-user, client-side)
  undoStack: UndoEntry[];
  redoStack: UndoEntry[];

  // ui
  filter: FilterState;
  openCardId: string | null;

  // actions
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, name: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  onAuthed: (user: PublicUser) => Promise<void>;

  refreshBoards: () => Promise<void>;
  createBoard: (name: string) => Promise<string | null>;
  selectBoard: (id: string) => Promise<void>;
  renameBoard: (name: string) => Promise<void>;
  deleteBoard: () => Promise<void>;

  setFilter: (patch: Partial<FilterState>) => void;
  openCard: (id: string | null) => void;

  // mutations
  createColumn: (name: string) => Promise<void>;
  renameColumn: (id: string, name: string) => Promise<void>;
  moveColumn: (id: string, position: number) => Promise<void>;
  deleteColumn: (id: string) => Promise<void>;
  setColumnWip: (id: string, wip: number | null) => Promise<void>;

  createCard: (columnId: string, title: string) => Promise<void>;
  editCard: (
    id: string,
    patch: { title?: string; description?: string; dueDate?: number | null }
  ) => Promise<void>;
  moveCard: (id: string, columnId: string, position: number) => Promise<void>;
  previewMoveCard: (id: string, columnId: string, position: number) => void;
  commitCardMove: (
    id: string,
    from: { columnId: string; position: number },
    columnId: string,
    position: number
  ) => Promise<void>;
  deleteCard: (id: string) => Promise<void>;
  setAssignees: (id: string, userIds: string[]) => Promise<void>;
  setCardLabels: (id: string, labelIds: string[]) => Promise<void>;

  createLabel: (name: string, color: string) => Promise<void>;
  updateLabel: (id: string, patch: { name?: string; color?: string }) => Promise<void>;
  deleteLabel: (id: string) => Promise<void>;

  changeRole: (userId: string, role: Role) => Promise<void>;
  kickMember: (userId: string) => Promise<void>;

  undo: () => Promise<void>;
  redo: () => Promise<void>;

  // internal
  _applyServer: (msg: ServerMessage) => void;
  _pushUndo: (e: UndoEntry) => void;
}

let realtime: RealtimeClient | null = null;

function emptyBoardData(snap: SnapshotDTO): BoardData {
  return {
    board: snap.board,
    columns: Object.fromEntries(snap.columns.map((c) => [c.id, c])),
    cards: Object.fromEntries(snap.cards.map((c) => [c.id, c])),
    labels: Object.fromEntries(snap.labels.map((l) => [l.id, l])),
    members: Object.fromEntries(snap.members.map((m) => [m.userId, m])),
    activity: snap.activity,
    presence: snap.presence
      .map((id) => snap.members.find((m) => m.userId === id))
      .filter((m): m is MemberDTO => !!m)
      .map((m) => ({ id: m.userId, name: m.name, email: m.email })),
  };
}

export const useStore = create<StoreState>((set, get) => ({
  user: null,
  authReady: false,
  boards: [],
  boardsReady: false,
  activeBoardId: null,
  data: null,
  boardLoading: false,
  lockedOut: false,
  conn: "connecting",
  undoStack: [],
  redoStack: [],
  filter: EMPTY_FILTER,
  openCardId: null,

  bootstrap: async () => {
    const token = getToken();
    if (!token) {
      set({ authReady: true });
      return;
    }
    try {
      const { user } = await api.me();
      await get().onAuthed(user);
    } catch {
      clearToken();
      set({ user: null, authReady: true });
    }
  },

  onAuthed: async (user) => {
    set({ user, authReady: true });
    if (!realtime) {
      realtime = new RealtimeClient({
        onMessage: (msg) => get()._applyServer(msg),
        onStatus: (conn) => set({ conn }),
      });
    }
    realtime.connect();
    await get().refreshBoards();
  },

  login: async (email, password) => {
    const { token, user } = await api.login(email, password);
    setToken(token);
    await get().onAuthed(user);
  },

  signup: async (email, name, password) => {
    const { token, user } = await api.signup(email, name, password);
    setToken(token);
    await get().onAuthed(user);
  },

  logout: async () => {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    clearToken();
    realtime?.close();
    realtime = null;
    set({
      user: null,
      boards: [],
      boardsReady: false,
      activeBoardId: null,
      data: null,
      undoStack: [],
      redoStack: [],
      lockedOut: false,
    });
  },

  refreshBoards: async () => {
    const { boards } = await api.listBoards();
    set({ boards, boardsReady: true });
    const active = get().activeBoardId;
    if (active && !boards.some((b) => b.id === active)) {
      // Active board vanished (deleted / kicked).
      set({ activeBoardId: null, data: null });
    }
  },

  createBoard: async (name) => {
    try {
      const { board } = await api.createBoard(name);
      set({ boards: [...get().boards, board] });
      await get().selectBoard(board.id);
      return board.id;
    } catch (e) {
      toast.error(errMsg(e, "Could not create board"));
      return null;
    }
  },

  selectBoard: async (id) => {
    set({
      activeBoardId: id,
      data: null,
      boardLoading: true,
      lockedOut: false,
      undoStack: [],
      redoStack: [],
      openCardId: null,
    });
    localStorage.setItem("kanban.lastBoard", id);
    try {
      const { snapshot } = await api.snapshot(id);
      set({ data: emptyBoardData(snapshot), boardLoading: false });
    } catch (e) {
      set({ boardLoading: false });
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
        set({ lockedOut: true });
      } else {
        toast.error(errMsg(e, "Could not load board"));
      }
    }
    realtime?.subscribe(id);
  },

  renameBoard: async (name) => {
    const id = get().activeBoardId;
    if (!id) return;
    try {
      await api.renameBoard(id, name);
    } catch (e) {
      toast.error(errMsg(e, "Could not rename board"));
    }
  },

  deleteBoard: async () => {
    const id = get().activeBoardId;
    if (!id) return;
    try {
      await api.deleteBoard(id);
      set({
        boards: get().boards.filter((b) => b.id !== id),
        activeBoardId: null,
        data: null,
      });
    } catch (e) {
      toast.error(errMsg(e, "Could not delete board"));
    }
  },

  setFilter: (patch) => set({ filter: { ...get().filter, ...patch } }),
  openCard: (id) => set({ openCardId: id }),

  // ----- columns ------------------------------------------------------------

  createColumn: async (name) => {
    const boardId = get().activeBoardId!;
    try {
      await api.createColumn(boardId, name);
    } catch (e) {
      toast.error(errMsg(e, "Could not create column"));
    }
  },

  renameColumn: async (id, name) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.columns[id];
    if (!prev) return;
    patchColumn(set, get, id, { name });
    try {
      await api.updateColumn(boardId, id, { name });
      get()._pushUndo({
        describe: "Rename column",
        undo: () => api.updateColumn(boardId, id, { name: prev.name, _kind: "undo" }).then(() => {}),
        redo: () => api.updateColumn(boardId, id, { name, _kind: "redo" }).then(() => {}),
      });
    } catch (e) {
      patchColumn(set, get, id, { name: prev.name });
      toast.error(errMsg(e, "Could not rename column"));
    }
  },

  moveColumn: async (id, position) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.columns[id];
    if (!prev) return;
    const prevPos = prev.position;
    patchColumn(set, get, id, { position });
    try {
      await api.updateColumn(boardId, id, { position });
      get()._pushUndo({
        describe: "Move column",
        undo: () =>
          api.updateColumn(boardId, id, { position: prevPos, _kind: "undo" }).then(() => {}),
        redo: () => api.updateColumn(boardId, id, { position, _kind: "redo" }).then(() => {}),
      });
    } catch (e) {
      patchColumn(set, get, id, { position: prevPos });
      toast.error(errMsg(e, "Could not move column"));
    }
  },

  deleteColumn: async (id) => {
    const boardId = get().activeBoardId!;
    const col = get().data?.columns[id];
    if (!col) return;
    // Optimistically remove column + its cards.
    const removedCards = Object.values(get().data!.cards).filter((c) => c.columnId === id);
    removeColumn(set, get, id);
    try {
      await api.deleteColumn(boardId, id);
      // No undo restore for columns in this build's undo set (cards are the
      // primary undoable entities); deletion still syncs + converges.
    } catch (e) {
      // rollback
      const data = get().data;
      if (data) {
        const cols = { ...data.columns, [id]: col };
        const cards = { ...data.cards };
        for (const c of removedCards) cards[c.id] = c;
        set({ data: { ...data, columns: cols, cards } });
      }
      toast.error(errMsg(e, "Could not delete column"));
    }
  },

  setColumnWip: async (id, wip) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.columns[id];
    if (!prev) return;
    patchColumn(set, get, id, { wipLimit: wip });
    try {
      await api.setColumnWip(boardId, id, wip);
    } catch (e) {
      patchColumn(set, get, id, { wipLimit: prev.wipLimit });
      toast.error(errMsg(e, "Could not update WIP limit"));
    }
  },

  // ----- cards --------------------------------------------------------------

  createCard: async (columnId, title) => {
    const boardId = get().activeBoardId!;
    try {
      const { card } = await api.createCard(boardId, { columnId, title });
      upsertCard(set, get, card);
      get()._pushUndo({
        describe: "Create card",
        undo: () => api.deleteCard(boardId, card.id, "undo").then(() => {}),
        redo: () => api.restoreCard(boardId, card, "redo").then(() => {}),
      });
    } catch (e) {
      if (e instanceof ApiError && e.code === "wip_limit") toast.error(e.message);
      else toast.error(errMsg(e, "Could not create card"));
    }
  },

  editCard: async (id, patch) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.cards[id];
    if (!prev) return;
    const before = { title: prev.title, description: prev.description, dueDate: prev.dueDate };
    upsertCard(set, get, { ...prev, ...patch });
    try {
      await api.updateCard(boardId, id, patch);
      get()._pushUndo({
        describe: "Edit card",
        undo: () => api.updateCard(boardId, id, { ...before, _kind: "undo" }).then(() => {}),
        redo: () => api.updateCard(boardId, id, { ...patch, _kind: "redo" }).then(() => {}),
      });
    } catch (e) {
      upsertCard(set, get, prev);
      toast.error(errMsg(e, "Could not save card"));
    }
  },

  moveCard: async (id, columnId, position) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.cards[id];
    if (!prev) return;
    const before = { columnId: prev.columnId, position: prev.position };
    upsertCard(set, get, { ...prev, columnId, position });
    try {
      await api.moveCard(boardId, id, columnId, position);
      get()._pushUndo({
        describe: "Move card",
        undo: () =>
          api.moveCard(boardId, id, before.columnId, before.position, "undo").then(() => {}),
        redo: () => api.moveCard(boardId, id, columnId, position, "redo").then(() => {}),
      });
    } catch (e) {
      upsertCard(set, get, prev);
      if (e instanceof ApiError && e.code === "wip_limit") toast.error(e.message);
      else toast.error(errMsg(e, "Could not move card"));
    }
  },

  previewMoveCard: (id, columnId, position) => {
    const prev = get().data?.cards[id];
    if (!prev) return;
    if (prev.columnId === columnId && prev.position === position) return;
    upsertCard(set, get, { ...prev, columnId, position });
  },

  commitCardMove: async (id, from, columnId, position) => {
    const boardId = get().activeBoardId!;
    const cur = get().data?.cards[id];
    if (!cur) return;
    upsertCard(set, get, { ...cur, columnId, position });
    if (from.columnId === columnId && from.position === position) return;
    try {
      await api.moveCard(boardId, id, columnId, position);
      get()._pushUndo({
        describe: "Move card",
        undo: () =>
          api.moveCard(boardId, id, from.columnId, from.position, "undo").then(() => {}),
        redo: () => api.moveCard(boardId, id, columnId, position, "redo").then(() => {}),
      });
    } catch (e) {
      const c = get().data?.cards[id];
      if (c) upsertCard(set, get, { ...c, columnId: from.columnId, position: from.position });
      if (e instanceof ApiError && e.code === "wip_limit") toast.error(e.message);
      else toast.error(errMsg(e, "Could not move card"));
    }
  },

  deleteCard: async (id) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.cards[id];
    if (!prev) return;
    removeCard(set, get, id);
    try {
      await api.deleteCard(boardId, id);
      get()._pushUndo({
        describe: "Delete card",
        undo: () => api.restoreCard(boardId, prev, "undo").then(() => {}),
        redo: () => api.deleteCard(boardId, id, "redo").then(() => {}),
      });
    } catch (e) {
      upsertCard(set, get, prev);
      toast.error(errMsg(e, "Could not delete card"));
    }
  },

  setAssignees: async (id, userIds) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.cards[id];
    if (!prev) return;
    const before = prev.assignees;
    upsertCard(set, get, { ...prev, assignees: userIds });
    try {
      await api.setAssignees(boardId, id, userIds);
      get()._pushUndo({
        describe: "Change assignees",
        undo: () => api.setAssignees(boardId, id, before, "undo").then(() => {}),
        redo: () => api.setAssignees(boardId, id, userIds, "redo").then(() => {}),
      });
    } catch (e) {
      upsertCard(set, get, prev);
      toast.error(errMsg(e, "Could not change assignees"));
    }
  },

  setCardLabels: async (id, labelIds) => {
    const boardId = get().activeBoardId!;
    const prev = get().data?.cards[id];
    if (!prev) return;
    const before = prev.labelIds;
    upsertCard(set, get, { ...prev, labelIds });
    try {
      await api.setCardLabels(boardId, id, labelIds);
      get()._pushUndo({
        describe: "Change labels",
        undo: () => api.setCardLabels(boardId, id, before, "undo").then(() => {}),
        redo: () => api.setCardLabels(boardId, id, labelIds, "redo").then(() => {}),
      });
    } catch (e) {
      upsertCard(set, get, prev);
      toast.error(errMsg(e, "Could not change labels"));
    }
  },

  // ----- labels -------------------------------------------------------------

  createLabel: async (name, color) => {
    const boardId = get().activeBoardId!;
    try {
      await api.createLabel(boardId, name, color);
    } catch (e) {
      toast.error(errMsg(e, "Could not create label"));
    }
  },
  updateLabel: async (id, patch) => {
    const boardId = get().activeBoardId!;
    try {
      await api.updateLabel(boardId, id, patch);
    } catch (e) {
      toast.error(errMsg(e, "Could not update label"));
    }
  },
  deleteLabel: async (id) => {
    const boardId = get().activeBoardId!;
    try {
      await api.deleteLabel(boardId, id);
    } catch (e) {
      toast.error(errMsg(e, "Could not delete label"));
    }
  },

  // ----- members ------------------------------------------------------------

  changeRole: async (userId, role) => {
    const boardId = get().activeBoardId!;
    try {
      await api.changeRole(boardId, userId, role);
    } catch (e) {
      toast.error(errMsg(e, "Could not change role"));
    }
  },
  kickMember: async (userId) => {
    const boardId = get().activeBoardId!;
    try {
      await api.kickMember(boardId, userId);
    } catch (e) {
      toast.error(errMsg(e, "Could not remove member"));
    }
  },

  // ----- undo / redo --------------------------------------------------------

  undo: async () => {
    const stack = get().undoStack;
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1]!;
    set({ undoStack: stack.slice(0, -1) });
    try {
      await entry.undo();
      set({ redoStack: [...get().redoStack, entry] });
    } catch (e) {
      handleUndoError(e, "undo");
    }
  },

  redo: async () => {
    const stack = get().redoStack;
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1]!;
    set({ redoStack: stack.slice(0, -1) });
    try {
      await entry.redo();
      set({ undoStack: [...get().undoStack, entry] });
    } catch (e) {
      handleUndoError(e, "redo");
    }
  },

  _pushUndo: (e) => {
    const stack = [...get().undoStack, e];
    // Keep at least the last 10; cap memory at 50.
    set({ undoStack: stack.slice(-50), redoStack: [] });
  },

  // ----- realtime apply -----------------------------------------------------

  _applyServer: (msg) => {
    const state = get();
    if (msg.t === "snapshot") {
      if (msg.boardId !== state.activeBoardId) return;
      set({ data: emptyBoardData(msg.data), boardLoading: false, lockedOut: false });
      return;
    }
    if (msg.t === "presence") {
      const data = state.data;
      if (!data || msg.boardId !== state.activeBoardId) return;
      set({ data: { ...data, presence: msg.users } });
      return;
    }
    if (msg.t === "you") {
      if (msg.boardId !== state.activeBoardId) return;
      if (msg.kicked) {
        set({ lockedOut: true, data: null });
        get().refreshBoards();
        return;
      }
      if (msg.role && state.data) {
        set({ data: { ...state.data, board: { ...state.data.board, role: msg.role } } });
        // Reflect in boards list too.
        set({
          boards: state.boards.map((b) =>
            b.id === msg.boardId ? { ...b, role: msg.role! } : b
          ),
        });
      }
      return;
    }
    if (msg.t === "ev") {
      applyEvent(set, get, msg.event, msg.boardId, msg.data);
      return;
    }
  },
}));

// --- helpers ---------------------------------------------------------------

type SetFn = (partial: Partial<StoreState>) => void;
type GetFn = () => StoreState;

function upsertCard(set: SetFn, get: GetFn, card: CardDTO): void {
  const data = get().data;
  if (!data || data.board.id !== card.boardId) return;
  set({ data: { ...data, cards: { ...data.cards, [card.id]: card } } });
}

function removeCard(set: SetFn, get: GetFn, id: string): void {
  const data = get().data;
  if (!data) return;
  const cards = { ...data.cards };
  delete cards[id];
  set({ data: { ...data, cards } });
}

function patchColumn(set: SetFn, get: GetFn, id: string, patch: Partial<ColumnDTO>): void {
  const data = get().data;
  if (!data || !data.columns[id]) return;
  set({
    data: { ...data, columns: { ...data.columns, [id]: { ...data.columns[id]!, ...patch } } },
  });
}

function removeColumn(set: SetFn, get: GetFn, id: string): void {
  const data = get().data;
  if (!data) return;
  const columns = { ...data.columns };
  delete columns[id];
  const cards = { ...data.cards };
  for (const c of Object.values(cards)) if (c.columnId === id) delete cards[c.id];
  set({ data: { ...data, columns, cards } });
}

function applyEvent(
  set: SetFn,
  get: GetFn,
  event: string,
  boardId: string,
  payload: unknown
): void {
  const state = get();

  // Board-list events can arrive for boards other than the active one.
  if (event === "board.upsert") {
    const board = payload as BoardDTO;
    const exists = state.boards.some((b) => b.id === board.id);
    set({
      boards: exists
        ? state.boards.map((b) => (b.id === board.id ? board : b))
        : [...state.boards, board],
    });
    if (state.data && state.data.board.id === board.id) {
      set({ data: { ...state.data, board: { ...state.data.board, name: board.name } } });
    }
    return;
  }
  if (event === "board.delete") {
    const { id } = payload as { id: string };
    set({ boards: state.boards.filter((b) => b.id !== id) });
    if (state.activeBoardId === id) {
      set({ activeBoardId: null, data: null, lockedOut: false });
      toast("This board was deleted by its owner.");
    }
    return;
  }
  if (event === "board.removed") {
    // You were removed from this board (kicked). Drop it from the list; the
    // viewing tab is separately locked out via the `you:{kicked}` message.
    const { id } = payload as { id: string };
    set({ boards: state.boards.filter((b) => b.id !== id) });
    if (state.activeBoardId === id && !state.lockedOut) {
      set({ lockedOut: true, data: null });
    }
    return;
  }

  // Remaining events only matter for the active board.
  const data = state.data;
  if (!data || boardId !== state.activeBoardId) return;

  switch (event) {
    case "card.upsert":
      set({ data: { ...data, cards: { ...data.cards, [(payload as CardDTO).id]: payload as CardDTO } } });
      break;
    case "card.delete": {
      const cards = { ...data.cards };
      delete cards[(payload as { id: string }).id];
      set({ data: { ...data, cards } });
      break;
    }
    case "column.upsert":
      set({
        data: {
          ...data,
          columns: { ...data.columns, [(payload as ColumnDTO).id]: payload as ColumnDTO },
        },
      });
      break;
    case "column.delete": {
      const id = (payload as { id: string }).id;
      const columns = { ...data.columns };
      delete columns[id];
      const cards = { ...data.cards };
      for (const c of Object.values(cards)) if (c.columnId === id) delete cards[c.id];
      set({ data: { ...data, columns, cards } });
      break;
    }
    case "label.upsert":
      set({
        data: { ...data, labels: { ...data.labels, [(payload as LabelDTO).id]: payload as LabelDTO } },
      });
      break;
    case "label.delete": {
      const labels = { ...data.labels };
      delete labels[(payload as { id: string }).id];
      set({ data: { ...data, labels } });
      break;
    }
    case "member.upsert": {
      const m = payload as MemberDTO;
      set({ data: { ...data, members: { ...data.members, [m.userId]: m } } });
      break;
    }
    case "member.delete": {
      const { userId } = payload as { userId: string };
      const members = { ...data.members };
      delete members[userId];
      set({ data: { ...data, members } });
      break;
    }
    case "comment.upsert":
    case "comment.delete":
      // Comment list is managed by the open card modal; bump count via refetch
      // signal handled there. Also update commentCount if present.
      window.dispatchEvent(
        new CustomEvent("kanban:comment", { detail: { event, payload } })
      );
      break;
    case "activity.add": {
      const a = payload as ActivityDTO;
      if (data.activity.some((x) => x.id === a.id)) break; // dedupe (R19)
      set({ data: { ...data, activity: [a, ...data.activity].slice(0, 200) } });
      break;
    }
    default:
      break;
  }
}

function errMsg(e: unknown, fallback: string): string {
  if (e instanceof ApiError) return e.message;
  return fallback;
}

function handleUndoError(e: unknown, kind: "undo" | "redo"): void {
  if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
    toast(`Nothing to ${kind} — that item no longer exists.`);
  } else {
    toast.error(errMsg(e, `Could not ${kind}`));
  }
}

export type { BoardData, CommentDTO };
