import type { Role } from "./types.ts";

/** Non-viewers can mutate cards, columns, assignments, comments, apply labels. */
export function canMutate(role: Role): boolean {
  return role !== "viewer";
}

/** Admins and owners: invite, kick, change roles, label CRUD, WIP limits. */
export function canAdmin(role: Role): boolean {
  return role === "owner" || role === "admin";
}

/** Only the owner can rename/delete the board. */
export function canManageBoard(role: Role): boolean {
  return role === "owner";
}

const RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1, viewer: 0 };

/** Can `actor` set a membership's role to `target`? Owner role is never assignable. */
export function canAssignRole(actor: Role, target: Role): boolean {
  if (target === "owner") return false; // exactly one owner, fixed
  return actor === "owner" || actor === "admin";
}

/** Admins may act on members strictly below owner; owner may act on anyone but self-as-owner. */
export function canActOnMember(actor: Role, subject: Role): boolean {
  if (subject === "owner") return false; // owner not removable/demotable
  if (actor === "owner") return true;
  if (actor === "admin") return RANK[subject] <= RANK.admin;
  return false;
}
