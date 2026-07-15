import type { Request } from "express";
import type { ActivityKind } from "./types.ts";

/**
 * Undo/redo dispatch the INVERSE of an action through the normal mutation
 * pipeline (R13/R21). They pass `_kind` so the resulting activity entry is
 * marked undo/redo while everything else (persist, broadcast, converge) is
 * identical to a normal mutation.
 */
export function activityKind(req: Request): ActivityKind {
  const k = (req.body ?? {})._kind;
  return k === "undo" || k === "redo" ? k : "normal";
}

export function clampStr(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v;
  if (s.length > max) return null;
  return s;
}
