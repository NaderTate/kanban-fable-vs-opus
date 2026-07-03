import { randomBytes, randomUUID } from "node:crypto";
import { db } from "./db.ts";
import type { User } from "./types.ts";

export function newId(): string {
  return randomUUID();
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Honor a client-supplied UUID for created entities so optimistic inserts and
 * broadcast events share one id (clean convergence, no temp→real swap).
 */
export function idFrom(raw: unknown): string {
  return typeof raw === "string" && UUID_RE.test(raw) ? raw : newId();
}

/** Cryptographically random opaque token (sessions, invites). */
export function newToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  try {
    return await Bun.password.verify(password, hash);
  } catch {
    return false;
  }
}

export function createSession(userId: string): string {
  const token = newToken();
  db.query(
    "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
  ).run(token, userId, Date.now());
  return token;
}

export function destroySession(token: string): void {
  db.query("DELETE FROM sessions WHERE token = ?").run(token);
}

interface UserRow {
  id: string;
  email: string;
  name: string;
}

export function userForToken(token: string | undefined): User | null {
  if (!token) return null;
  const row = db
    .query<UserRow, [string]>(
      `SELECT u.id, u.email, u.name
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ?`,
    )
    .get(token);
  return row ?? null;
}
