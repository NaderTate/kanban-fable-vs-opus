import { Router } from "express";
import { db, newId, now } from "../db.ts";
import { config } from "../config.ts";
import { requireAuth } from "../auth.ts";
import { requireBoard } from "../permissions.ts";
import { listComments, serializeCard, serializeComment } from "../serialize.ts";
import { listMembers } from "../serialize.ts";
import { logActivity } from "../activity.ts";
import { hub } from "../ws.ts";
import { sendMentionEmail } from "../email.ts";
import type { MemberDTO } from "../types.ts";

// Mounted at /api/boards/:boardId/cards
export const commentsRouter = Router({ mergeParams: true });

commentsRouter.use(requireAuth);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Authoritative mention extraction: @FullName of a board member (longest first). */
function extractMentions(body: string, members: MemberDTO[]): string[] {
  const ids = new Set<string>();
  const sorted = [...members].sort((a, b) => b.name.length - a.name.length);
  for (const m of sorted) {
    const re = new RegExp(`@${escapeRegex(m.name)}(?![\\p{L}\\p{N}])`, "iu");
    if (re.test(body)) ids.add(m.userId);
  }
  return [...ids];
}

function cardBoardName(boardId: string): string {
  return (
    db.query<{ name: string }, [string]>("SELECT name FROM boards WHERE id = ?").get(boardId)
      ?.name ?? "a board"
  );
}

commentsRouter.get("/:cardId/comments", requireBoard("viewer"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  res.json({ comments: listComments(card.id) });
});

// Post a comment (member+, non-viewer). Mentions parsed server-side; one email
// per mentioned member, never blocking the mutation (R17).
commentsRouter.post("/:cardId/comments", requireBoard("member"), (req, res) => {
  const card = serializeCard(req.params.cardId!);
  if (!card || card.boardId !== req.boardId) {
    res.status(404).json({ error: "Card not found" });
    return;
  }
  const { body } = req.body ?? {};
  if (typeof body !== "string" || body.trim().length < 1 || body.length > 5000) {
    res.status(400).json({ error: "Comment body is required" });
    return;
  }
  const members = listMembers(req.boardId!);
  const mentions = extractMentions(body, members);

  const id = newId();
  const ts = now();
  const tx = db.transaction(() => {
    db.query(
      "INSERT INTO comments (id, card_id, board_id, author_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, card.id, req.boardId!, req.userId!, body.trim(), ts, ts);
    for (const uid of mentions) {
      db.query("INSERT OR IGNORE INTO comment_mentions (comment_id, user_id) VALUES (?, ?)").run(
        id,
        uid
      );
    }
  });
  tx();

  const comment = serializeComment(id)!;
  hub.broadcast(req.boardId!, "comment.upsert", comment);
  const updatedCard = serializeCard(card.id)!;
  hub.broadcast(req.boardId!, "card.upsert", updatedCard);
  logActivity(req.boardId!, req.userId!, "comment.create", { title: card.title }, {
    cardId: card.id,
  });

  // Fire mention emails: one per member, skip self, never block the response.
  const authorName =
    db.query<{ name: string }, [string]>("SELECT name FROM users WHERE id = ?").get(req.userId!)
      ?.name ?? "Someone";
  const boardName = cardBoardName(req.boardId!);
  const deepLink = `${config.appUrl}/?board=${req.boardId}&card=${card.id}`;
  for (const uid of mentions) {
    if (uid === req.userId) continue; // mentioning yourself sends none
    const member = members.find((m) => m.userId === uid);
    if (!member) continue;
    void sendMentionEmail({
      to: member.email,
      mentionerName: authorName,
      cardTitle: card.title,
      boardName,
      deepLink,
      snippet: body.trim().slice(0, 280),
    }).catch((e) => {
      console.error("[email] mention notification failed:", e instanceof Error ? e.message : e);
    });
  }

  res.status(201).json({ comment });
});

// Edit own comment (author only). No new emails on edit.
commentsRouter.patch("/:cardId/comments/:commentId", requireBoard("member"), (req, res) => {
  const comment = serializeComment(req.params.commentId!);
  if (!comment || comment.cardId !== req.params.cardId || comment.boardId !== req.boardId) {
    res.status(404).json({ error: "Comment not found" });
    return;
  }
  if (comment.authorId !== req.userId) {
    res.status(403).json({ error: "You can only edit your own comments" });
    return;
  }
  const { body } = req.body ?? {};
  if (typeof body !== "string" || body.trim().length < 1 || body.length > 5000) {
    res.status(400).json({ error: "Comment body is required" });
    return;
  }
  const members = listMembers(req.boardId!);
  const mentions = extractMentions(body, members);
  const tx = db.transaction(() => {
    db.query("UPDATE comments SET body = ?, updated_at = ? WHERE id = ?").run(
      body.trim(),
      now(),
      comment.id
    );
    db.query("DELETE FROM comment_mentions WHERE comment_id = ?").run(comment.id);
    for (const uid of mentions) {
      db.query("INSERT OR IGNORE INTO comment_mentions (comment_id, user_id) VALUES (?, ?)").run(
        comment.id,
        uid
      );
    }
  });
  tx();
  const updated = serializeComment(comment.id)!;
  hub.broadcast(req.boardId!, "comment.upsert", updated);
  logActivity(req.boardId!, req.userId!, "comment.edit", { title: cardTitle(comment.cardId) }, {
    cardId: comment.cardId,
  });
  res.json({ comment: updated });
});

// Delete own comment (author only).
commentsRouter.delete("/:cardId/comments/:commentId", requireBoard("member"), (req, res) => {
  const comment = serializeComment(req.params.commentId!);
  if (!comment || comment.cardId !== req.params.cardId || comment.boardId !== req.boardId) {
    res.status(404).json({ error: "Comment not found" });
    return;
  }
  if (comment.authorId !== req.userId) {
    res.status(403).json({ error: "You can only delete your own comments" });
    return;
  }
  db.query("DELETE FROM comments WHERE id = ?").run(comment.id);
  hub.broadcast(req.boardId!, "comment.delete", { id: comment.id, cardId: comment.cardId });
  const card = serializeCard(comment.cardId);
  if (card) hub.broadcast(req.boardId!, "card.upsert", card);
  logActivity(req.boardId!, req.userId!, "comment.delete", { title: cardTitle(comment.cardId) }, {
    cardId: comment.cardId,
  });
  res.json({ ok: true });
});

function cardTitle(cardId: string): string {
  return (
    db.query<{ title: string }, [string]>("SELECT title FROM cards WHERE id = ?").get(cardId)
      ?.title ?? ""
  );
}
