import http from "node:http";
import express from "express";
import { WebSocketServer, type WebSocket } from "ws";
import { initSchema, initSeq } from "./db.ts";
import { userForToken } from "./auth.ts";
import { getMembership } from "./repo.ts";
import { errorHandler, withUser } from "./http.ts";
import { addConn, removeConn } from "./ws.ts";
import { authRouter } from "./routes/auth.ts";
import { boardRouter } from "./routes/boards.ts";
import { columnRouter } from "./routes/columns.ts";
import { cardRouter } from "./routes/cards.ts";
import { commentRouter } from "./routes/comments.ts";
import { labelRouter } from "./routes/labels.ts";

initSchema();
initSeq();

const PORT = Number(process.env.PORT ?? 3001);
const APP_URL = process.env.APP_URL ?? "http://localhost:5173";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));

// CORS for the Vite dev frontend (R: frontend on 5173, backend on 3001).
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === APP_URL || origin === "http://localhost:5173") {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use(withUser);
app.use("/api/auth", authRouter);
app.use("/api/boards", boardRouter);
app.use("/api/boards/:boardId/columns", columnRouter);
app.use("/api/boards/:boardId/cards", cardRouter);
app.use("/api/boards/:boardId/cards/:cardId/comments", commentRouter);
app.use("/api/boards/:boardId/labels", labelRouter);

app.use(errorHandler);

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

interface AliveWS extends WebSocket {
  isAlive?: boolean;
}

server.on("upgrade", (req, socket, head) => {
  let url: URL;
  try {
    url = new URL(req.url ?? "", "http://localhost");
  } catch {
    socket.destroy();
    return;
  }
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  const token = url.searchParams.get("token") ?? undefined;
  const boardId = url.searchParams.get("boardId") ?? "";
  const user = userForToken(token);
  if (!user) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }
  // Authorize the WebSocket path per board (R8/R14/R16).
  if (!boardId || !getMembership(boardId, user.id)) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const conn = addConn(ws, user.id, boardId);
    (ws as AliveWS).isAlive = true;
    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(String(data)) as { type?: string };
        if (msg.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
      } catch {
        /* ignore malformed frames */
      }
    });
    ws.on("pong", () => {
      (ws as AliveWS).isAlive = true;
    });
    ws.on("close", () => removeConn(conn));
    ws.on("error", () => removeConn(conn));
  });
});

// Heartbeat: drop half-open sockets so presence stays accurate (R7).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients as Set<AliveWS>) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* ignore */
    }
  }
}, 30_000);
heartbeat.unref?.();

server.listen(PORT, () => {
  console.log(`\n  Fable 5 · Kanban API`);
  console.log(`  → http://localhost:${PORT}`);
  console.log(`  → WebSocket ws://localhost:${PORT}/ws`);
  console.log(`  → CORS origin ${APP_URL}\n`);
});
