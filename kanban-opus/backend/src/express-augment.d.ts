import type { PublicUser, Role } from "./types.ts";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      user?: PublicUser;
      // Set by requireBoard middleware once membership is resolved.
      boardId?: string;
      boardRole?: Role;
    }
  }
}

export {};
