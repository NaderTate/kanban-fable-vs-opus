import { Router } from "express";
import { db } from "../db.ts";
import {
  createSession,
  destroySession,
  hashPassword,
  newId,
  verifyPassword,
} from "../auth.ts";
import { AppError, asyncH, clientIp, requireAuth } from "../http.ts";
import { loginLimiter } from "../ratelimit.ts";
import { listBoardsForUser, logActivity, memberDTO } from "../repo.ts";
import { broadcastEvent, notifyUser } from "../ws.ts";
import type { User } from "../types.ts";

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normEmail(v: unknown): string {
  if (typeof v !== "string") throw new AppError(400, "Email is required");
  const e = v.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) throw new AppError(400, "Enter a valid email address");
  return e;
}
function validName(v: unknown): string {
  if (typeof v !== "string" || v.trim().length < 1)
    throw new AppError(400, "Name is required");
  if (v.trim().length > 60) throw new AppError(400, "Name is too long");
  return v.trim();
}
function validPassword(v: unknown): string {
  if (typeof v !== "string" || v.length < 8)
    throw new AppError(400, "Password must be at least 8 characters");
  if (v.length > 200) throw new AppError(400, "Password is too long");
  return v;
}

function findUserByEmail(email: string): (User & { password_hash: string }) | null {
  return (
    db
      .query<User & { password_hash: string }, [string]>(
        "SELECT id, email, name, password_hash FROM users WHERE email = ?",
      )
      .get(email) ?? null
  );
}

function publicUser(u: User) {
  return { id: u.id, email: u.email, name: u.name };
}

authRouter.post(
  "/signup",
  asyncH(async (req, res) => {
    const email = normEmail(req.body?.email);
    const name = validName(req.body?.name);
    const password = validPassword(req.body?.password);
    if (findUserByEmail(email))
      throw new AppError(409, "An account with this email already exists");
    const id = newId();
    const hash = await hashPassword(password);
    db.query(
      "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(id, email, name, hash, Date.now());
    const token = createSession(id);
    res.json({ token, user: { id, email, name } });
  }),
);

authRouter.post(
  "/login",
  asyncH(async (req, res) => {
    const email = normEmail(req.body?.email);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const now = Date.now();
    const ipKey = `ip:${clientIp(req)}`;
    const emailKey = `email:${email}`;
    if (loginLimiter.isBlocked(ipKey, now) || loginLimiter.isBlocked(emailKey, now))
      throw new AppError(429, "Too many attempts. Please try again in a few minutes.");

    const user = findUserByEmail(email);
    const ok = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !ok) {
      loginLimiter.hit(ipKey, now);
      loginLimiter.hit(emailKey, now);
      throw new AppError(401, "Invalid email or password");
    }
    const token = createSession(user.id);
    res.json({ token, user: publicUser(user) });
  }),
);

authRouter.post(
  "/logout",
  asyncH(async (req, res) => {
    const h = req.headers.authorization;
    if (h?.startsWith("Bearer ")) destroySession(h.slice(7));
    res.json({ ok: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncH(async (req, res) => {
    res.json({ user: req.user, boards: listBoardsForUser(req.user!.id) });
  }),
);

// ---- Invitations (public: accept flow) ---------------------------------

interface InviteRow {
  id: string;
  board_id: string;
  email: string;
  role: "admin" | "member" | "viewer";
  status: string;
  expires_at: number;
  board_name: string | null;
  inviter_name: string | null;
}

function loadInvite(token: string): InviteRow | null {
  return (
    db
      .query<InviteRow, [string]>(
        `SELECT i.id, i.board_id, i.email, i.role, i.status, i.expires_at,
                b.name AS board_name, u.name AS inviter_name
           FROM invitations i
           LEFT JOIN boards b ON b.id = i.board_id
           LEFT JOIN users u ON u.id = i.invited_by
          WHERE i.token = ?`,
      )
      .get(token) ?? null
  );
}

function inviteProblem(inv: InviteRow | null): string | null {
  if (!inv) return "This invitation link is invalid.";
  if (!inv.board_name) return "The board for this invitation no longer exists.";
  if (inv.status === "accepted") return "This invitation has already been used.";
  if (inv.status === "revoked") return "This invitation has been revoked.";
  if (Date.now() > inv.expires_at) return "This invitation has expired.";
  return null;
}

authRouter.get(
  "/invitations/:token",
  asyncH(async (req, res) => {
    const inv = loadInvite(req.params.token);
    const problem = inviteProblem(inv);
    if (problem || !inv) {
      res.json({ valid: false, reason: problem });
      return;
    }
    const emailHasAccount = !!findUserByEmail(inv.email);
    res.json({
      valid: true,
      boardName: inv.board_name,
      inviterName: inv.inviter_name,
      email: inv.email,
      emailHasAccount,
    });
  }),
);

authRouter.post(
  "/invitations/:token/accept",
  asyncH(async (req, res) => {
    const inv = loadInvite(req.params.token);
    const problem = inviteProblem(inv);
    if (problem || !inv) throw new AppError(400, problem ?? "Invalid invitation");

    // Resolve the accepting user: logged-in session, or new account creation.
    let user: User;
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    const sessionToken = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : undefined;
    const sessionUser = sessionToken
      ? db
          .query<User, [string]>(
            "SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?",
          )
          .get(sessionToken)
      : null;

    if (sessionUser) {
      user = sessionUser;
    } else if (req.body?.name || req.body?.password) {
      if (findUserByEmail(inv.email))
        throw new AppError(
          409,
          "An account with this email already exists. Please log in, then open the invite link again.",
        );
      const name = validName(req.body?.name);
      const password = validPassword(req.body?.password);
      const id = newId();
      const hash = await hashPassword(password);
      db.query(
        "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(id, inv.email, name, hash, Date.now());
      user = { id, email: inv.email, name };
      token = createSession(id);
    } else {
      throw new AppError(400, "Sign in or create an account to accept.");
    }

    const existing = db
      .query<{ id: string }, [string, string]>(
        "SELECT id FROM memberships WHERE board_id = ? AND user_id = ?",
      )
      .get(inv.board_id, user.id);

    // Mark single-use invite consumed regardless (graceful for already-member).
    db.query("UPDATE invitations SET status = 'accepted' WHERE id = ?").run(inv.id);

    if (existing) {
      res.json({
        boardId: inv.board_id,
        alreadyMember: true,
        user: publicUser(user),
        ...(token ? { token } : {}),
      });
      return;
    }

    db.query(
      "INSERT INTO memberships (id, board_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(newId(), inv.board_id, user.id, inv.role, Date.now());

    const member = memberDTO(inv.board_id, user.id)!;
    const activity = logActivity({
      boardId: inv.board_id,
      cardId: null,
      actorId: user.id,
      actorName: user.name,
      type: "member.joined",
      summary: `${user.name} joined the board`,
    });
    broadcastEvent(inv.board_id, { name: "member.upsert", member }, activity);
    notifyUser(user.id, { type: "board_list_changed" });

    res.json({
      boardId: inv.board_id,
      alreadyMember: false,
      user: publicUser(user),
      ...(token ? { token } : {}),
    });
  }),
);
