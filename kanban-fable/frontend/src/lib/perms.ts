import type { Role } from "./types.ts";

/** UI affordance gating only — the server enforces all of these too (R8/R16). */
export const canMutate = (role: Role): boolean => role !== "viewer";
export const canAdmin = (role: Role): boolean => role === "owner" || role === "admin";
export const canManageBoard = (role: Role): boolean => role === "owner";

const RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1, viewer: 0 };
export const canActOnMember = (actor: Role, subject: Role): boolean => {
  if (subject === "owner") return false;
  if (actor === "owner") return true;
  if (actor === "admin") return RANK[subject] <= RANK.admin;
  return false;
};
