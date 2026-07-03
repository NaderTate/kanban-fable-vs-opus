import express from "express";
import { migrate } from "./db.ts";
import { config } from "./config.ts";

migrate();

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const server = app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`[kanban] backend listening on http://localhost:${config.port}`);
});

export { app, server };
