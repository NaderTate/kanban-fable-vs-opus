import { Router } from "express";
import {
  createSession,
  createUser,
  destroySession,
  findUserByEmail,
  hashPassword,
  requireAuth,
  verifyPassword,
  bearerToken,
} from "../auth.ts";
import { loginLimiter, clientIp } from "../ratelimit.ts";

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validEmail(v: unknown): v is string {
  return typeof v === "string" && EMAIL_RE.test(v) && v.length <= 254;
}

authRouter.post("/signup", async (req, res) => {
  const { email, name, password } = req.body ?? {};
  if (!validEmail(email)) {
    res.status(400).json({ error: "A valid email is required" });
    return;
  }
  if (typeof name !== "string" || name.trim().length < 1 || name.length > 80) {
    res.status(400).json({ error: "Name is required" });
    return;
  }
  if (typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }
  if (findUserByEmail(email)) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }
  const hash = await hashPassword(password);
  const user = createUser(email, name.trim(), hash);
  const token = createSession(user.id);
  res.status(201).json({ token, user });
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const ip = clientIp(req);
  const emailKey = typeof email === "string" ? `email:${email.toLowerCase()}` : "email:?";
  const ipKey = `ip:${ip}`;

  // Rate limit BEFORE verifying, so brute force is blunted (R15). Generic 429
  // message that does not reveal whether the account exists.
  if (loginLimiter.isBlocked(emailKey) || loginLimiter.isBlocked(ipKey)) {
    res
      .status(429)
      .json({ error: "Too many attempts. Please wait a few minutes and try again." });
    return;
  }

  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const user = findUserByEmail(email);
  const ok = user ? await verifyPassword(password, user.password_hash) : false;
  if (!user || !ok) {
    loginLimiter.hit(emailKey);
    loginLimiter.hit(ipKey);
    // Same message whether the account exists or not.
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  loginLimiter.clear(emailKey);
  const token = createSession(user.id);
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post("/logout", requireAuth, (req, res) => {
  const token = bearerToken(req);
  if (token) destroySession(token);
  res.json({ ok: true });
});
