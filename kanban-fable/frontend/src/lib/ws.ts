import type { ServerMessage } from "./types.ts";

export type ConnStatus = "connecting" | "online" | "offline";

interface Handlers {
  onMessage: (msg: ServerMessage) => void;
  onStatus: (status: ConnStatus) => void;
  /** Fired on every successful (re)open with whether it followed a drop. */
  onOpen: (isReconnect: boolean) => void;
}

/**
 * A board-scoped WebSocket that auto-reconnects with capped backoff and
 * signals reconnection so the store can fully resync (R6).
 */
export class BoardSocket {
  private ws: WebSocket | null = null;
  private closedByUs = false;
  private everOpened = false;
  private retry = 0;
  private pingTimer?: ReturnType<typeof setInterval>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private onBrowserOffline = () => {
    // Instant feedback rather than waiting for a WS ping timeout.
    this.handlers.onStatus("offline");
    this.ws?.close();
  };
  private onBrowserOnline = () => {
    if (this.closedByUs) return;
    this.retry = 0;
    clearTimeout(this.reconnectTimer);
    if (!this.ws || this.ws.readyState > WebSocket.OPEN) this.open();
  };

  constructor(
    private boardId: string,
    private token: string,
    private handlers: Handlers,
  ) {}

  connect(): void {
    this.closedByUs = false;
    window.addEventListener("offline", this.onBrowserOffline);
    window.addEventListener("online", this.onBrowserOnline);
    this.open();
  }

  private open(): void {
    this.handlers.onStatus("connecting");
    const apiBase = import.meta.env.VITE_API_BASE as string | undefined;
    let wsOrigin: string;
    if (apiBase) {
      const u = new URL(apiBase);
      wsOrigin = `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}`;
    } else {
      wsOrigin = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
    }
    const url = `${wsOrigin}/ws?token=${encodeURIComponent(
      this.token,
    )}&boardId=${encodeURIComponent(this.boardId)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.retry = 0;
      const isReconnect = this.everOpened;
      this.everOpened = true;
      this.handlers.onStatus("online");
      this.handlers.onOpen(isReconnect);
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ type: "ping" }));
      }, 25_000);
    };

    ws.onmessage = (ev) => {
      try {
        this.handlers.onMessage(JSON.parse(ev.data) as ServerMessage);
      } catch {
        /* ignore malformed frames */
      }
    };

    ws.onclose = () => {
      this.clearPing();
      this.ws = null;
      if (this.closedByUs) return;
      this.handlers.onStatus("offline");
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will follow and drive reconnection.
      try {
        ws.close();
      } catch {
        /* noop */
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUs) return;
    this.retry++;
    const delay = Math.min(500 * 2 ** Math.min(this.retry, 5), 8000);
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  private clearPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = undefined;
  }

  close(): void {
    this.closedByUs = true;
    window.removeEventListener("offline", this.onBrowserOffline);
    window.removeEventListener("online", this.onBrowserOnline);
    this.clearPing();
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* noop */
      }
      this.ws = null;
    }
  }
}
