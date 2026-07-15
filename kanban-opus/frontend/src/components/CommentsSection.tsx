import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useStore } from "../store.ts";
import { api } from "../lib/api.ts";
import type { CardDTO, CommentDTO, MemberDTO } from "../types.ts";
import { extractMentions, renderBody } from "../lib/mentions.tsx";
import { relativeTime, fullTime } from "../lib/time.ts";
import { Avatar } from "./Avatar.tsx";
import { Button } from "./ui.tsx";

export function CommentsSection({ card, canComment }: { card: CardDTO; canComment: boolean }) {
  const boardId = useStore((s) => s.activeBoardId)!;
  const me = useStore((s) => s.user);
  const membersMap = useStore((s) => s.data?.members ?? {});
  const members = Object.values(membersMap);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listComments(boardId, card.id)
      .then((r) => {
        if (!cancelled) setComments(r.comments);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [boardId, card.id]);

  // Live updates pushed from the store via a window event.
  useEffect(() => {
    function onEvent(e: Event) {
      const { event, payload } = (e as CustomEvent).detail as {
        event: string;
        payload: { id: string; cardId?: string } & CommentDTO;
      };
      if (payload.cardId && payload.cardId !== card.id) return;
      if (event === "comment.upsert") {
        setComments((prev) => {
          const exists = prev.some((c) => c.id === payload.id);
          return exists
            ? prev.map((c) => (c.id === payload.id ? (payload as CommentDTO) : c))
            : [...prev, payload as CommentDTO];
        });
      } else if (event === "comment.delete") {
        setComments((prev) => prev.filter((c) => c.id !== payload.id));
      }
    }
    window.addEventListener("kanban:comment", onEvent);
    return () => window.removeEventListener("kanban:comment", onEvent);
  }, [card.id]);

  const sorted = [...comments].sort((a, b) => a.createdAt - b.createdAt);

  return (
    <section>
      <h3 className="mb-3 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
        Comments {comments.length > 0 && <span className="text-ink-2">· {comments.length}</span>}
      </h3>

      {canComment && (
        <Composer
          members={members}
          onSubmit={async (body, mentions) => {
            try {
              await api.createComment(boardId, card.id, body, mentions);
            } catch {
              toast.error("Could not post comment");
            }
          }}
        />
      )}

      <div className="mt-4 space-y-4">
        {loading && <p className="text-[13px] text-ink-3">Loading…</p>}
        {!loading && sorted.length === 0 && (
          <p className="text-[13px] text-ink-3">No comments yet.</p>
        )}
        {sorted.map((c) => (
          <CommentRow
            key={c.id}
            comment={c}
            members={members}
            isAuthor={c.authorId === me?.id}
            boardId={boardId}
            cardId={card.id}
          />
        ))}
      </div>
    </section>
  );
}

function CommentRow({
  comment,
  members,
  isAuthor,
  boardId,
  cardId,
}: {
  comment: CommentDTO;
  members: MemberDTO[];
  isAuthor: boolean;
  boardId: string;
  cardId: string;
}) {
  const author = members.find((m) => m.userId === comment.authorId);
  const [editing, setEditing] = useState(false);
  const mm = members.map((m) => ({ userId: m.userId, name: m.name }));

  return (
    <div className="flex gap-2.5" id={`comment-${comment.id}`}>
      <Avatar id={comment.authorId} name={author?.name ?? "?"} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[13px] font-semibold text-ink">{author?.name ?? "Unknown"}</span>
          <span className="text-[11.5px] text-ink-3" title={fullTime(comment.createdAt)}>
            {relativeTime(comment.createdAt)}
            {comment.updatedAt > comment.createdAt + 1000 ? " · edited" : ""}
          </span>
        </div>
        {editing ? (
          <div className="mt-1">
            <Composer
              members={members}
              initial={comment.body}
              submitLabel="Save"
              onCancel={() => setEditing(false)}
              onSubmit={async (body, mentions) => {
                try {
                  await api.updateComment(boardId, cardId, comment.id, body, mentions);
                  setEditing(false);
                } catch {
                  toast.error("Could not save comment");
                }
              }}
            />
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">
            {renderBody(comment.body, mm)}
          </p>
        )}
        {isAuthor && !editing && (
          <div className="mt-1 flex gap-3 text-[12px] font-medium text-ink-3">
            <button className="hover:text-ink" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button
              className="hover:text-red-500"
              onClick={async () => {
                try {
                  await api.deleteComment(boardId, cardId, comment.id);
                } catch {
                  toast.error("Could not delete comment");
                }
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface ComposerProps {
  members: MemberDTO[];
  initial?: string;
  submitLabel?: string;
  onSubmit: (body: string, mentions: string[]) => void | Promise<void>;
  onCancel?: () => void;
}

function Composer({ members, initial = "", submitLabel = "Comment", onSubmit, onCancel }: ComposerProps) {
  const [text, setText] = useState(initial);
  const [picker, setPicker] = useState<{ query: string; start: number } | null>(null);
  const [hi, setHi] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  const mm = members.map((m) => ({ userId: m.userId, name: m.name }));

  const matches = picker
    ? members
        .filter((m) => m.name.toLowerCase().includes(picker.query.toLowerCase()))
        .slice(0, 6)
    : [];

  function onChange(value: string, caret: number) {
    setText(value);
    // Detect an active @mention token ending at the caret.
    const upto = value.slice(0, caret);
    const at = upto.lastIndexOf("@");
    if (at >= 0) {
      const between = upto.slice(at + 1);
      // Active if no newline; allow spaces so multi-word names can be searched.
      if (!/[\n]/.test(between) && between.length <= 40) {
        setPicker({ query: between, start: at });
        setHi(0);
        return;
      }
    }
    setPicker(null);
  }

  function choose(m: MemberDTO) {
    if (!picker) return;
    const before = text.slice(0, picker.start);
    const after = text.slice((ref.current?.selectionStart ?? text.length));
    const next = `${before}@${m.name} ${after}`;
    setText(next);
    setPicker(null);
    requestAnimationFrame(() => {
      const pos = before.length + m.name.length + 2;
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
    });
  }

  function submit() {
    const body = text.trim();
    if (!body) return;
    onSubmit(body, extractMentions(body, mm));
    if (!onCancel) setText("");
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={text}
        rows={initial ? 3 : 2}
        placeholder="Write a comment…  Use @ to mention"
        onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
        onKeyDown={(e) => {
          if (picker && matches.length > 0) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => (h + 1) % matches.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => (h - 1 + matches.length) % matches.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              choose(matches[hi]!);
              return;
            }
            if (e.key === "Escape") {
              setPicker(null);
              return;
            }
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        className="w-full resize-none rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-[13.5px] text-ink placeholder:text-ink-3 focus:border-brand-400 focus-ring"
      />
      {picker && matches.length > 0 && (
        <div className="absolute bottom-full z-30 mb-1 w-60 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-pop">
          {matches.map((m, i) => (
            <button
              key={m.userId}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(m);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] ${
                i === hi ? "bg-brand-500/10 text-ink" : "text-ink-2 hover:bg-surface-3"
              }`}
            >
              <Avatar id={m.userId} name={m.name} size={22} />
              <span className="truncate">{m.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-1.5 flex items-center gap-2">
        <Button size="sm" onClick={submit}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <span className="ml-auto text-[11px] text-ink-3">⌘/Ctrl+Enter to send</span>
      </div>
    </div>
  );
}
