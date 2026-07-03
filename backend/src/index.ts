import express from "express";
import { createServer } from "http";
import { migrate } from "./db.ts";
import { config } from "./config.ts";
import { hub } from "./ws.ts";
import { authRouter } from "./routes/auth.ts";
import { boardsRouter } from "./routes/boards.ts";
import { columnsRouter } from "./routes/columns.ts";
import { cardsRouter } from "./routes/cards.ts";
import { assignmentsRouter } from "./routes/assignments.ts";
import { cardLabelsRouter } from "./routes/cardLabels.ts";
import { cardActivityRouter } from "./routes/cardActivity.ts";
import { commentsRouter } from "./routes/comments.ts";
import { labelsRouter } from "./routes/labels.ts";
import { membersRouter } from "./routes/members.ts";
import { boardInvitationsRouter, publicInvitationsRouter } from "./routes/invitations.ts";

migrate();

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Auth + public invitation flow.
app.use("/api/auth", authRouter);
app.use("/api/invitations", publicInvitationsRouter);

// Board-scoped resources. Each router re-checks auth + membership + role, so
// authorization holds against direct API calls (R8/R16).
app.use("/api/boards", boardsRouter);
app.use("/api/boards/:boardId/columns", columnsRouter);
app.use("/api/boards/:boardId/cards", cardsRouter);
app.use("/api/boards/:boardId/cards", assignmentsRouter);
app.use("/api/boards/:boardId/cards", cardLabelsRouter);
app.use("/api/boards/:boardId/cards", commentsRouter);
app.use("/api/boards/:boardId/cards", cardActivityRouter);
app.use("/api/boards/:boardId/labels", labelsRouter);
app.use("/api/boards/:boardId/members", membersRouter);
app.use("/api/boards/:boardId/invitations", boardInvitationsRouter);

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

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
