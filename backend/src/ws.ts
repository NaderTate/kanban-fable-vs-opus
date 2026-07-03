import type { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { userFromToken } from "./auth.ts";
import { getMembership } from "./permissions.ts";
import { buildSnapshot } from "./serialize.ts";
import type { PublicUser } from "./types.ts";

interface Client {
  ws: WebSocket;
  user: PublicUser;
  boardId: string | null;
  alive: boolean;
}

type ServerEvent =
  | { t: "snapshot"; boardId: string; data: unknown }
  | { t: "ev"; event: string; boardId: string; data: unknown }
  | { t: "presence"; boardId: string; users: PublicUser[] }
  | { t: "you"; boardId: string; role?: string; kicked?: boolean }
  | { t: "error"; message: string }
  | { t: "pong" };

class Hub {
  private clients = new Set<Client>();
  private byBoard = new Map<string, Set<Client>>();

  attach(server: HttpServer): void {
    const wss = new WebSocketServer({ server, path: "/ws" });

    wss.on("connection", (ws, req) => {
      // Auth on the WS handshake: token is a query param (browsers can't set
      // Authorization headers on WebSocket). Reject anonymous connections.
      const url = new URL(req.url ?? "", "http://localhost");
      const token = url.searchParams.get("token");
      const user = token ? userFromToken(token) : null;
      if (!user) {
        this.send(ws, { t: "error", message: "unauthorized" });
        ws.close(4001, "unauthorized");
        return;
      }

      const client: Client = { ws, user, boardId: null, alive: true };
      this.clients.add(client);

      ws.on("pong", () => {
        client.alive = true;
      });

      ws.on("message", (raw) => {
        let msg: { t?: string; boardId?: string };
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (msg.t === "subscribe" && typeof msg.boardId === "string") {
          this.subscribe(client, msg.boardId);
        } else if (msg.t === "unsubscribe") {
          this.unsubscribe(client);
        } else if (msg.t === "ping") {
          this.send(ws, { t: "pong" });
        }
      });

      ws.on("close", () => {
        this.unsubscribe(client);
        this.clients.delete(client);
      });

      ws.on("error", () => {
        this.unsubscribe(client);
        this.clients.delete(client);
      });
    });

    // Heartbeat: terminate connections that stop responding so presence stays
    // accurate on abrupt disconnects (closed laptop, killed tab).
    const interval = setInterval(() => {
      for (const client of this.clients) {
        if (!client.alive) {
          client.ws.terminate();
          continue;
        }
        client.alive = false;
        try {
          client.ws.ping();
        } catch {
          /* ignore */
        }
      }
    }, 15000);
    wss.on("close", () => clearInterval(interval));
  }

  private send(ws: WebSocket, msg: ServerEvent): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private subscribe(client: Client, boardId: string): void {
    // Re-check membership on every (re)subscribe — this is the WS-path
    // authorization R8/R16 require. A kicked user cannot resubscribe.
    const membership = getMembership(boardId, client.user.id);
    if (!membership) {
      this.send(client.ws, { t: "error", message: "not a member" });
      return;
    }
    // Leave any previous board first.
    this.unsubscribe(client);
    client.boardId = boardId;
    let set = this.byBoard.get(boardId);
    if (!set) {
      set = new Set();
      this.byBoard.set(boardId, set);
    }
    set.add(client);

    // Send authoritative snapshot (also serves as reconnect resync — R6).
    const snapshot = buildSnapshot(boardId, client.user.id, this.presenceUsers(boardId).map((u) => u.id));
    if (snapshot) {
      this.send(client.ws, { t: "snapshot", boardId, data: snapshot });
    }
    this.send(client.ws, { t: "you", boardId, role: membership.role });
    this.broadcastPresence(boardId);
  }

  private unsubscribe(client: Client): void {
    const boardId = client.boardId;
    if (!boardId) return;
    const set = this.byBoard.get(boardId);
    if (set) {
      set.delete(client);
      if (set.size === 0) this.byBoard.delete(boardId);
    }
    client.boardId = null;
    this.broadcastPresence(boardId);
  }

  private presenceUsers(boardId: string): PublicUser[] {
    const set = this.byBoard.get(boardId);
    if (!set) return [];
    const seen = new Map<string, PublicUser>();
    for (const c of set) seen.set(c.user.id, c.user);
    return Array.from(seen.values());
  }

  private broadcastPresence(boardId: string): void {
    const users = this.presenceUsers(boardId);
    const set = this.byBoard.get(boardId);
    if (!set) return;
    for (const c of set) this.send(c.ws, { t: "presence", boardId, users });
  }

  // --- public API for routes ------------------------------------------------

  /** Ids of users currently viewing a board (deduped across tabs). */
  presenceIds(boardId: string): string[] {
    return this.presenceUsers(boardId).map((u) => u.id);
  }

  /** Broadcast an entity event to everyone currently viewing a board. */
  broadcast(boardId: string, event: string, data: unknown): void {
    const set = this.byBoard.get(boardId);
    if (!set) return;
    const msg: ServerEvent = { t: "ev", event, boardId, data };
    for (const c of set) this.send(c.ws, msg);
  }

  /** Push an event to every connection of a specific user (any board). */
  sendToUser(userId: string, event: string, data: unknown, boardId = ""): void {
    for (const c of this.clients) {
      if (c.user.id === userId) this.send(c.ws, { t: "ev", event, boardId, data });
    }
  }

  /** Notify a user their role changed on a board (live power flip — R16). */
  notifyRole(userId: string, boardId: string, role: string): void {
    for (const c of this.clients) {
      if (c.user.id === userId && c.boardId === boardId) {
        this.send(c.ws, { t: "you", boardId, role });
      }
    }
  }

  /** Kick a user from a board they're viewing: lock out + unsubscribe. */
  kickFromBoard(userId: string, boardId: string): void {
    for (const c of this.clients) {
      if (c.user.id === userId && c.boardId === boardId) {
        this.send(c.ws, { t: "you", boardId, kicked: true });
        this.unsubscribe(c);
      }
    }
  }

  /** Force-refresh presence recalculation for a board (e.g. after cascade). */
  dropBoard(boardId: string): void {
    const set = this.byBoard.get(boardId);
    if (!set) return;
    for (const c of set) c.boardId = null;
    this.byBoard.delete(boardId);
  }
}

export const hub = new Hub();
