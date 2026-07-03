/**
 * Test scaffolding only (never shipped). Directly reads/writes the backend
 * SQLite DB so multi-user scenarios can be set up without emailing invented
 * addresses. Real email flows are tested separately against the monitored
 * self-test inbox only.
 */
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";

const db = new Database("../backend/data/kanban.db");
const [cmd, ...args] = process.argv.slice(2);

function boardIdByName(name: string): string {
  const r = db.query<{ id: string }, [string]>("SELECT id FROM boards WHERE name = ? ORDER BY created_at DESC LIMIT 1").get(name);
  if (!r) throw new Error(`board not found: ${name}`);
  return r.id;
}
function userIdByEmail(email: string): string {
  const r = db.query<{ id: string }, [string]>("SELECT id FROM users WHERE email = ?").get(email.toLowerCase());
  if (!r) throw new Error(`user not found: ${email}`);
  return r.id;
}

if (cmd === "member-add") {
  const [email, boardName, role] = args;
  const boardId = boardIdByName(boardName!);
  const userId = userIdByEmail(email!);
  const existing = db.query("SELECT id FROM memberships WHERE board_id=? AND user_id=?").get(boardId, userId);
  if (!existing)
    db.query("INSERT INTO memberships (id, board_id, user_id, role, created_at) VALUES (?,?,?,?,?)").run(
      randomUUID(), boardId, userId, role ?? "member", Date.now(),
    );
  console.log(boardId);
} else if (cmd === "invite-token") {
  const [boardName, email] = args;
  const boardId = boardIdByName(boardName!);
  const r = db.query<{ token: string }, [string, string]>(
    "SELECT token FROM invitations WHERE board_id=? AND email=? AND status='pending' ORDER BY created_at DESC LIMIT 1",
  ).get(boardId, email!.toLowerCase());
  console.log(r?.token ?? "");
} else if (cmd === "board-id") {
  console.log(boardIdByName(args[0]!));
} else if (cmd === "delete-user") {
  // Test cleanup only: remove a user (cascades memberships) so email flows re-run cleanly.
  const [email] = args;
  db.query("DELETE FROM users WHERE email = ?").run(email!.toLowerCase());
  console.log("deleted");
} else if (cmd === "expire-invite") {
  // Force an invitation to look expired (for tamper/expiry tests).
  const [token] = args;
  db.query("UPDATE invitations SET expires_at=? WHERE token=?").run(Date.now() - 1000, token!);
  console.log("expired");
} else {
  console.error("unknown command", cmd);
  process.exit(1);
}
