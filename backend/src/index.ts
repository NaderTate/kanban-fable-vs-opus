import express from "express";
import { createServer } from "http";
import { migrate } from "./db.ts";
import { config } from "./config.ts";
import { hub } from "./ws.ts";
import { authRouter } from "./routes/auth.ts";
import { boardsRouter } from "./routes/boards.ts";
import { columnsRouter } from "./routes/columns.ts";
import { cardsRouter } from "./routes/cards.ts";

migrate();

const app = express();
app.use(express.json({ limit: "2mb" }));

// Health + readiness.
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Auth.
app.use("/api/auth", authRouter);

// Board-scoped resources. Each router re-checks auth + membership + role.
app.use("/api/boards", boardsRouter);
app.use("/api/boards/:boardId/columns", columnsRouter);
app.use("/api/boards/:boardId/cards", cardsRouter);

// Fallback JSON 404 for unknown API routes.
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Central error handler — never leak stack traces to clients.
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[kanban] unhandled error:", err instanceof Error ? err.message : err);
    if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
  }
);

const server = createServer(app);
hub.attach(server);

server.listen(config.port, () => {
  console.log(`[kanban] backend listening on http://localhost:${config.port}`);
});

export { app, server };
