import { Router } from "express";
import { db } from "../db.ts";
import { idFrom } from "../auth.ts";
import { canMutate } from "../access.ts";
import { AppError, asyncH, requireMember } from "../http.ts";
import { sendMentionEmail } from "../email.ts";
import { cardDTO, commentDTO, logActivity } from "../repo.ts";
import { broadcastEvent } from "../ws.ts";
import type { CommentDTO } from "../types.ts";

export const commentRouter = Router({ mergeParams: true });
commentRouter.use(requireMember);

const MENTION_RE = /@\[[^\]]+\]\(([0-9a-fA-F-]+)\)/g;
/** Render mention markup `@[Name](id)` as plain `@Name` for email/plaintext. */
function stripMentions(body: string): string {
  return body.replace(/@\[([^\]]+)\]\([0-9a-fA-F-]+\)/g, "@$1");
}

/** Derive mentioned user ids from the body; keep only real board members. */
function extractMentions(boardId: string, body: string, excludeUserId: string): string[] {
  const ids = new Set<string>();
  let m: RegExpExecArray | null;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(body))) ids.add(m[1]!);
  const result: string[] = [];
  for (const id of ids) {
    if (id === excludeUserId) continue;
    const member = db
      .query<{ user_id: string }, [string, string]>(
        "SELECT user_id FROM memberships WHERE board_id = ? AND user_id = ?",
      )
      .get(boardId, id);
    if (member) result.push(id);
  }
  return result;
}

function refreshCardCount(boardId: string, cardId: string): void {
  const card = cardDTO(cardId);
  if (card) broadcastEvent(boardId, { name: "card.upsert", card }, null);
}

commentRouter.get(
  "/",
  asyncH(async (req, res) => {
    const rows = db
      .query<
        Omit<CommentDTO, "mentions"> & { mentions: string },
        [string]
      >(
        `SELECT c.id, c.card_id AS cardId, c.board_id AS boardId, c.author_id AS authorId,
                u.name AS authorName, c.body, c.mentions,
                c.created_at AS createdAt, c.updated_at AS updatedAt
           FROM comments c JOIN users u ON u.id = c.author_id
          WHERE c.card_id = ? ORDER BY c.created_at ASC`,
      )
      .all(req.params.cardId);
    res.json({
      comments: rows.map((r) => ({ ...r, mentions: JSON.parse(r.mentions) })),
    });
  }),
);

commentRouter.post(
  "/",
  asyncH(async (req, res) => {
    if (!canMutate(req.role!))
      throw new AppError(403, "Viewers can't comment on cards");
    const card = cardDTO(req.params.cardId);
    if (!card || card.boardId !== req.params.boardId)
      throw new AppError(404, "Card not found");
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!body) throw new AppError(400, "Comment can't be empty");
    if (body.length > 5000) throw new AppError(400, "Comment is too long");

    const mentions = extractMentions(req.params.boardId, body, req.user!.id);
    const id = idFrom(req.body?.id);
    const now = Date.now();
    db.query(
      `INSERT INTO comments (id, card_id, board_id, author_id, body, mentions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, req.params.cardId, req.params.boardId, req.user!.id, body, JSON.stringify(mentions), now, now);

    const comment = commentDTO(id)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: req.params.cardId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "comment.created",
      summary: `${req.user!.name} commented on "${card.title}"`,
    });
    broadcastEvent(req.params.boardId, { name: "comment.upsert", comment }, activity);
    refreshCardCount(req.params.boardId, req.params.cardId);
    res.json({ comment });

    // Fire-and-forget mention emails: never block or fail the mutation (R17).
    if (mentions.length) {
      const recipients = db
        .query<{ email: string }, string[]>(
          `SELECT email FROM users WHERE id IN (${mentions.map(() => "?").join(",")})`,
        )
        .all(...mentions);
      void Promise.allSettled(
        recipients.map((r) =>
          sendMentionEmail({
            to: r.email,
            mentionerName: req.user!.name,
            cardTitle: card.title,
            boardId: req.params.boardId,
            cardId: req.params.cardId,
            body: stripMentions(body).slice(0, 500),
          }),
        ),
      ).then((results) => {
        for (const res of results)
          if (res.status === "rejected")
            console.error("[mention] email failed:", res.reason);
      });
    }
  }),
);

commentRouter.patch(
  "/:commentId",
  asyncH(async (req, res) => {
    const existing = commentDTO(req.params.commentId);
    if (!existing || existing.cardId !== req.params.cardId)
      throw new AppError(404, "Comment not found");
    if (existing.authorId !== req.user!.id)
      throw new AppError(403, "You can only edit your own comments");
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!body) throw new AppError(400, "Comment can't be empty");
    if (body.length > 5000) throw new AppError(400, "Comment is too long");
    const mentions = extractMentions(req.params.boardId, body, req.user!.id);
    db.query("UPDATE comments SET body = ?, mentions = ?, updated_at = ? WHERE id = ?").run(
      body,
      JSON.stringify(mentions),
      Date.now(),
      req.params.commentId,
    );
    const comment = commentDTO(req.params.commentId)!;
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: req.params.cardId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "comment.updated",
      summary: `${req.user!.name} edited a comment`,
    });
    broadcastEvent(req.params.boardId, { name: "comment.upsert", comment }, activity);
    res.json({ comment });
  }),
);

commentRouter.delete(
  "/:commentId",
  asyncH(async (req, res) => {
    const existing = commentDTO(req.params.commentId);
    if (!existing || existing.cardId !== req.params.cardId)
      throw new AppError(404, "Comment not found");
    if (existing.authorId !== req.user!.id)
      throw new AppError(403, "You can only delete your own comments");
    db.query("DELETE FROM comments WHERE id = ?").run(req.params.commentId);
    const activity = logActivity({
      boardId: req.params.boardId,
      cardId: req.params.cardId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      type: "comment.deleted",
      summary: `${req.user!.name} deleted a comment`,
    });
    broadcastEvent(
      req.params.boardId,
      { name: "comment.delete", id: req.params.commentId, cardId: req.params.cardId },
      activity,
    );
    refreshCardCount(req.params.boardId, req.params.cardId);
    res.json({ ok: true });
  }),
);
