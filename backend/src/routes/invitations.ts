import { Router } from "express";
import { db, newId, now } from "../db.ts";
import { config } from "../config.ts";
import { requireAuth, createSession, findUserByEmail, hashPassword } from "../auth.ts";
import { requireBoard, getMembership } from "../permissions.ts";
import { serializeBoard, serializeMember } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { notifyMembers } from "../notify.ts";
import { hub } from "../ws.ts";
import { sendInviteEmail } from "../email.ts";
import { inviteLimiter } from "../ratelimit.ts";
import type { Role } from "../types.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_ROLES: Role[] = ["viewer", "member", "admin"];

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

interface InviteRow {
  id: string;
  board_id: string;
  email: string;
  role: string;
  token: string;
  inviter_id: string;
  status: string;
  created_at: number;
  expires_at: number;
  accepted_at: number | null;
}

function findInvite(token: string): InviteRow | null {
  return (
    db.query<InviteRow, [string]>("SELECT * FROM invitations WHERE token = ?").get(token) ?? null
  );
}

// Reason a token is unusable, or null if it's a valid pending invite.
function inviteProblem(inv: InviteRow | null): string | null {
  if (!inv) return "This invitation link is invalid.";
  if (inv.status === "accepted") return "This invitation has already been used.";
  if (inv.status === "revoked") return "This invitation is no longer valid.";
  if (inv.expires_at < now()) return "This invitation has expired.";
  return null;
}

// ---- board-scoped: create an invitation (admin+) -------------------------

export const boardInvitationsRouter = Router({ mergeParams: true });
boardInvitationsRouter.use(requireAuth);

boardInvitationsRouter.post("/", requireBoard("admin"), (req, res) => {
  const { email, role } = req.body ?? {};
  if (typeof email !== "string" || !EMAIL_RE.test(email)) {
    res.status(400).json({ error: "A valid email is required" });
    return;
  }
  if (typeof role !== "string" || !INVITE_ROLES.includes(role as Role)) {
    res.status(400).json({ error: "Role must be viewer, member, or admin" });
    return;
  }

  // Rate limit invitation sends per inviting member (R15).
  if (!inviteLimiter.hit(`member:${req.userId}`)) {
    res
      .status(429)
      .json({ error: "You've sent too many invitations recently. Please try again later." });
    return;
  }

  const normEmail = email.toLowerCase();

  // Already a member? Handle gracefully — no duplicate, no email (R9).
  const existingUser = findUserByEmail(normEmail);
  if (existingUser && getMembership(req.boardId!, existingUser.id)) {
    res.json({ alreadyMember: true });
    return;
  }

  // Supersede any prior pending invite for this email on this board.
  db.query(
    "UPDATE invitations SET status = 'revoked' WHERE board_id = ? AND email = ? AND status = 'pending'"
  ).run(req.boardId!, normEmail);

  const id = newId();
  const token = randomToken();
  const ts = now();
  db.query(
    `INSERT INTO invitations (id, board_id, email, role, token, inviter_id, status, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).run(id, req.boardId!, normEmail, role, token, req.userId!, ts, ts + config.invite.ttlMs);

  const boardName =
    db.query<{ name: string }, [string]>("SELECT name FROM boards WHERE id = ?").get(req.boardId!)
      ?.name ?? "a board";
  const inviterName = req.user!.name;
  const acceptUrl = `${config.appUrl}/invite/${token}`;

  logActivity(req.boardId!, req.userId!, "member.invite", { email: normEmail, role });

  // Send the real email; failure is logged but doesn't fail invite creation.
  let emailSent = true;
  void sendInviteEmail({ to: normEmail, boardName, inviterName, role, acceptUrl }).catch((e) => {
    emailSent = false;
    console.error("[email] invite send failed:", e instanceof Error ? e.message : e);
  });

  res.status(201).json({
    invitation: { id, email: normEmail, role },
    emailSent,
  });
});

// ---- public: view + accept an invitation ---------------------------------

export const publicInvitationsRouter = Router();

publicInvitationsRouter.get("/:token", (req, res) => {
  const inv = findInvite(req.params.token!);
  const problem = inviteProblem(inv);
  if (problem || !inv) {
    res.status(inv ? 410 : 404).json({ error: problem ?? "Invalid invitation" });
    return;
  }
  const boardName =
    db.query<{ name: string }, [string]>("SELECT name FROM boards WHERE id = ?").get(inv.board_id)
      ?.name ?? "a board";
  const inviterName =
    db.query<{ name: string }, [string]>("SELECT name FROM users WHERE id = ?").get(inv.inviter_id)
      ?.name ?? "A teammate";
  res.json({ boardName, email: inv.email, role: inv.role as Role, inviterName });
});

// Add a member to the board and broadcast the change. Shared by both accept paths.
function joinBoard(inv: InviteRow, userId: string): void {
  const already = getMembership(inv.board_id, userId);
  const tx = db.transaction(() => {
    if (!already) {
      db.query(
        "INSERT INTO memberships (id, board_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)"
      ).run(newId(), inv.board_id, userId, inv.role, now());
    }
    db.query("UPDATE invitations SET status = 'accepted', accepted_at = ? WHERE id = ?").run(
      now(),
      inv.id
    );
  });
  tx();
  if (!already) {
    const member = serializeMember(inv.board_id, userId)!;
    hub.broadcast(inv.board_id, "member.upsert", member);
    notifyMembers(inv.board_id, "member.upsert", member);
    // The new member's board list gains this board in real time (R14).
    const board = serializeBoard(inv.board_id, userId)!;
    hub.sendToUser(userId, "board.upsert", board, inv.board_id);
    logActivity(inv.board_id, userId, "member.join", {});
  }
}

// Logged-in user accepts.
publicInvitationsRouter.post("/:token/accept", requireAuth, (req, res) => {
  const inv = findInvite(req.params.token!);
  const problem = inviteProblem(inv);
  if (problem || !inv) {
    res.status(inv ? 410 : 404).json({ error: problem ?? "Invalid invitation" });
    return;
  }
  joinBoard(inv, req.userId!);
  res.json({ boardId: inv.board_id });
});

// New user creates an account against the invited email, then joins.
publicInvitationsRouter.post("/:token/accept-signup", async (req, res) => {
  const inv = findInvite(req.params.token!);
  const problem = inviteProblem(inv);
  if (problem || !inv) {
    res.status(inv ? 410 : 404).json({ error: problem ?? "Invalid invitation" });
    return;
  }
  const { name, password } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 80) {
    res.status(400).json({ error: "Name is required" });
    return;
  }
  if (typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }
  if (findUserByEmail(inv.email)) {
    res
      .status(409)
      .json({ error: "An account with this email already exists — sign in to accept." });
    return;
  }
  const hash = await hashPassword(password);
  const userId = newId();
  db.query(
    "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(userId, inv.email, name.trim(), hash, now());
  joinBoard(inv, userId);
  const token = createSession(userId);
  res.status(201).json({
    token,
    user: { id: userId, email: inv.email, name: name.trim() },
    boardId: inv.board_id,
  });
});
