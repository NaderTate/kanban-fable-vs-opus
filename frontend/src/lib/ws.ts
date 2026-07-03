import type { ServerMessage } from "../types.ts";
import { getToken } from "./api.ts";

export type ConnStatus = "connecting" | "online" | "offline";

interface Handlers {
  onMessage: (msg: ServerMessage) => void;
  onStatus: (status: ConnStatus) => void;
}

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private boardId: string | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private closedByUs = false;

  constructor(private handlers: Handlers) {}

  connect(): void {
    this.closedByUs = false;
    const token = getToken();
    if (!token) return;
    this.cleanupSocket();
    this.handlers.onStatus(this.reconnectAttempts === 0 ? "connecting" : "connecting");

    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${location.host}/ws?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.handlers.onStatus("online");
      // Re-subscribe to the active board — this also triggers a fresh snapshot
      // for full resync after a reconnect (R6).
      if (this.boardId) this.send({ t: "subscribe", boardId: this.boardId });
      this.startPing();
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this.handlers.onMessage(msg);
    };

    ws.onclose = () => {
      this.stopPing();
      if (this.closedByUs) return;
      this.handlers.onStatus("offline");
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will follow and drive reconnect.
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => this.send({ t: "ping" }), 20000);
  }
  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 10000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  subscribe(boardId: string): void {
    this.boardId = boardId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ t: "subscribe", boardId });
    } else if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }
  }

  unsubscribe(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ t: "unsubscribe" });
    }
    this.boardId = null;
  }

  private send(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  private cleanupSocket(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
  }

  close(): void {
    this.closedByUs = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    this.cleanupSocket();
    this.boardId = null;
  }
}
