import type { NextFunction, Request, Response } from "express";
import { userForToken } from "./auth.ts";
import { getMembership } from "./repo.ts";
import type { Role, User } from "./types.ts";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
      role?: Role;
    }
  }
}

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function asyncH(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

function bearer(req: Request): string | undefined {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return h.slice(7);
  return undefined;
}

/** Populates req.user if a valid session token is present (does not reject). */
export function withUser(req: Request, _res: Response, next: NextFunction): void {
  const u = userForToken(bearer(req));
  if (u) req.user = u;
  next();
}

/** Rejects with 401 if not authenticated. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new AppError(401, "Authentication required");
  next();
}

/**
 * Resolves board membership for req.user on :boardId. Rejects non-members with
 * 403 so authorization holds against direct API calls (R8/R14/R16).
 */
export function requireMember(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new AppError(401, "Authentication required");
  const boardId = req.params.boardId;
  const m = getMembership(boardId, req.user.id);
  if (!m) throw new AppError(403, "You are not a member of this board");
  req.role = m.role;
  next();
}

/** Reads the undo/redo marker a client attaches so the feed can label it (R19). */
export function actKind(req: Request): "normal" | "undo" | "redo" {
  const k = (req.body as { kind?: unknown } | undefined)?.kind;
  return k === "undo" || k === "redo" ? k : "normal";
}

export function clientIp(req: Request): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.length) return xff.split(",")[0]!.trim();
  return req.socket.remoteAddress ?? "unknown";
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Malformed JSON body / other body-parser errors carry a numeric status.
  const status = (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({ error: "Invalid request" });
    return;
  }
  console.error("[error]", err);
  res.status(500).json({ error: "Internal server error" });
}
