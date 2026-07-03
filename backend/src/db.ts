import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DB_PATH = process.env.DB_PATH ?? "./data/kanban.db";
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH, { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA busy_timeout = 5000;");

/**
 * Schema is created automatically on first boot. Deleting the DB file and
 * restarting reproduces the clean first-run experience (R11).
 */
export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE,
      name          TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token      TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS boards (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id         TEXT PRIMARY KEY,
      board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role       TEXT NOT NULL CHECK (role IN ('owner','admin','member','viewer')),
      created_at INTEGER NOT NULL,
      UNIQUE(board_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_memberships_board ON memberships(board_id);
    CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);

    CREATE TABLE IF NOT EXISTS invitations (
      id         TEXT PRIMARY KEY,
      board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      email      TEXT NOT NULL,
      role       TEXT NOT NULL CHECK (role IN ('admin','member','viewer')),
      token      TEXT NOT NULL UNIQUE,
      invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invitations_board ON invitations(board_id);

    CREATE TABLE IF NOT EXISTS columns (
      id         TEXT PRIMARY KEY,
      board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      position   TEXT NOT NULL,
      wip_limit  INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_columns_board ON columns(board_id);

    CREATE TABLE IF NOT EXISTS cards (
      id          TEXT PRIMARY KEY,
      board_id    TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      column_id   TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      position    TEXT NOT NULL,
      due_date    INTEGER,
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cards_board ON cards(board_id);
    CREATE INDEX IF NOT EXISTS idx_cards_column ON cards(column_id);

    CREATE TABLE IF NOT EXISTS assignments (
      card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (card_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS labels (
      id       TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      name     TEXT NOT NULL,
      color    TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_labels_board ON labels(board_id);

    CREATE TABLE IF NOT EXISTS card_labels (
      card_id  TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      PRIMARY KEY (card_id, label_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id         TEXT PRIMARY KEY,
      card_id    TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      author_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body       TEXT NOT NULL,
      mentions   TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_comments_card ON comments(card_id);

    CREATE TABLE IF NOT EXISTS activities (
      id         TEXT PRIMARY KEY,
      board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      card_id    TEXT,
      actor_id   TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      type       TEXT NOT NULL,
      summary    TEXT NOT NULL,
      kind       TEXT NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal','undo','redo')),
      created_at INTEGER NOT NULL,
      seq        INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_activities_board ON activities(board_id, seq DESC);
    CREATE INDEX IF NOT EXISTS idx_activities_card ON activities(card_id, seq DESC);
  `);
}

/** Monotonic sequence for total ordering of activity entries (R19). */
let seqCounter = 0;
export function initSeq(): void {
  const row = db
    .query<{ m: number | null }, []>("SELECT MAX(seq) AS m FROM activities")
    .get();
  seqCounter = row?.m ?? 0;
}
export function nextSeq(): number {
  return ++seqCounter;
}
