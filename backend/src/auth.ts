import type { NextFunction, Request, Response } from "express";
import { db, newId, now } from "./db.ts";
import { config } from "./config.ts";
import type { PublicUser, UserRow } from "./types.ts";

// --- password hashing (Bun's built-in argon2id) ---------------------------

export function hashPassword(plain: string): Promise<string> {
  return Bun.password.hash(plain, { algorithm: "argon2id" });
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return Bun.password.verify(plain, hash);
}

// --- sessions --------------------------------------------------------------

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function createSession(userId: string): string {
  const token = randomToken();
  const ts = now();
  db.query(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  ).run(token, userId, ts, ts + config.session.ttlMs);
  return token;
}

export function destroySession(token: string): void {
  db.query("DELETE FROM sessions WHERE token = ?").run(token);
}

export function userFromToken(token: string): PublicUser | null {
  const row = db
    .query<{ id: string; email: string; name: string; expires_at: number }, [string]>(
      `SELECT u.id as id, u.email as email, u.name as name, s.expires_at as expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (row.expires_at < now()) {
    db.query("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name };
}

// --- users -----------------------------------------------------------------

export function findUserByEmail(email: string): UserRow | null {
  return (
    db
      .query<UserRow, [string]>("SELECT * FROM users WHERE email = ?")
      .get(email.toLowerCase()) ?? null
  );
}

export function createUser(email: string, name: string, passwordHash: string): PublicUser {
  const id = newId();
  db.query(
    "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, email.toLowerCase(), name, passwordHash, now());
  return { id, email: email.toLowerCase(), name };
}

export function publicUser(id: string): PublicUser | null {
  return (
    db
      .query<PublicUser, [string]>("SELECT id, email, name FROM users WHERE id = ?")
      .get(id) ?? null
  );
}

// --- middleware ------------------------------------------------------------

export function bearerToken(req: Request): string | null {
  const h = req.header("authorization");
  if (h && h.startsWith("Bearer ")) return h.slice(7).trim();
  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = bearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const user = userFromToken(token);
  if (!user) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  req.userId = user.id;
  req.user = user;
  next();
}
