import type { WebSocket } from "ws";
import type { ActivityDTO, BoardEvent, ServerMessage } from "./types.ts";

interface Conn {
  ws: WebSocket;
  userId: string;
  boardId: string;
  alive: boolean;
}

const byBoard = new Map<string, Set<Conn>>();
const byUser = new Map<string, Set<Conn>>();

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* ignore broken pipe */
    }
  }
}

export function presenceUserIds(boardId: string): string[] {
  const conns = byBoard.get(boardId);
  if (!conns) return [];
  return [...new Set([...conns].map((c) => c.userId))];
}

function broadcastPresence(boardId: string): void {
  const users = presenceUserIds(boardId);
  const conns = byBoard.get(boardId);
  if (!conns) return;
  for (const c of conns) send(c.ws, { type: "presence", users });
}

export function addConn(ws: WebSocket, userId: string, boardId: string): Conn {
  const conn: Conn = { ws, userId, boardId, alive: true };
  let bset = byBoard.get(boardId);
  if (!bset) byBoard.set(boardId, (bset = new Set()));
  bset.add(conn);
  let uset = byUser.get(userId);
  if (!uset) byUser.set(userId, (uset = new Set()));
  uset.add(conn);
  send(ws, { type: "hello", presence: presenceUserIds(boardId) });
  broadcastPresence(boardId);
  return conn;
}

export function removeConn(conn: Conn): void {
  const bset = byBoard.get(conn.boardId);
  if (bset) {
    bset.delete(conn);
    if (bset.size === 0) byBoard.delete(conn.boardId);
  }
  const uset = byUser.get(conn.userId);
  if (uset) {
    uset.delete(conn);
    if (uset.size === 0) byUser.delete(conn.userId);
  }
  broadcastPresence(conn.boardId);
}

/** Broadcast an authoritative board mutation to everyone viewing the board. */
export function broadcastEvent(
  boardId: string,
  event: BoardEvent,
  activity: ActivityDTO | null,
): void {
  const conns = byBoard.get(boardId);
  if (!conns) return;
  const msg: ServerMessage = { type: "event", event, activity };
  for (const c of conns) send(c.ws, msg);
}

/** Deliver a message to every connection of a user viewing a given board. */
export function notifyUserOnBoard(
  userId: string,
  boardId: string,
  msg: ServerMessage,
): void {
  const uset = byUser.get(userId);
  if (!uset) return;
  for (const c of uset) if (c.boardId === boardId) send(c.ws, msg);
}

/** Deliver a message to all of a user's connections, on any board. */
export function notifyUser(userId: string, msg: ServerMessage): void {
  const uset = byUser.get(userId);
  if (!uset) return;
  for (const c of uset) send(c.ws, msg);
}

/** Notify every member currently viewing a board (e.g. board deleted). */
export function notifyBoard(boardId: string, msg: ServerMessage): void {
  const conns = byBoard.get(boardId);
  if (!conns) return;
  for (const c of [...conns]) send(c.ws, msg);
}

/** Stop a kicked user from receiving further board events, keep socket to deliver notice. */
export function detachUserFromBoard(userId: string, boardId: string): void {
  const bset = byBoard.get(boardId);
  if (!bset) return;
  for (const c of [...bset]) {
    if (c.userId === userId) bset.delete(c);
  }
  if (bset.size === 0) byBoard.delete(boardId);
  broadcastPresence(boardId);
}
