import { useEffect, useMemo, useState } from "react";
import {
  Tag,
  Users,
  CalendarClock,
  Trash2,
  Plus,
  Check,
  Pencil,
  MoreHorizontal,
  Clock,
  History as HistoryIcon,
} from "lucide-react";
import { useBoard } from "../store/board.ts";
import { useAuth } from "../store/auth.ts";
import { canAdmin, canMutate } from "../lib/perms.ts";
import { relativeTime, toDateInput, fromDateInput } from "../lib/time.ts";
import { api } from "../lib/api.ts";
import type { Activity, Comment } from "../lib/types.ts";
import { Modal } from "./Modal.tsx";
import { Avatar } from "./Avatar.tsx";
import { Menu, MenuItem } from "./Menu.tsx";
import { LabelChip, DueBadge } from "./CardMeta.tsx";
import { MentionText } from "./MentionText.tsx";
import { CommentComposer } from "./CommentComposer.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { X } from "lucide-react";

export function CardModal({ cardId, onClose }: { cardId: string; onClose: () => void }) {
  const card = useBoard((s) => s.cards.find((c) => c.id === cardId));
  const columns = useBoard((s) => s.columns);
  const members = useBoard((s) => s.members);
  const labels = useBoard((s) => s.labels);
  const role = useBoard((s) => s.role);
  const comments = useBoard((s) => s.commentsByCard[cardId]);
  const meId = useAuth((s) => s.user?.id);

  const editCard = useBoard((s) => s.editCard);
  const deleteCard = useBoard((s) => s.deleteCard);
  const loadComments = useBoard((s) => s.loadComments);
  const addComment = useBoard((s) => s.addComment);

  const editable = canMutate(role);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void loadComments(cardId);
  }, [cardId, loadComments]);

  const column = columns.find((c) => c.id === card?.columnId);
  const membersMap = useMemo(() => new Map(members.map((m) => [m.userId, m])), [members]);

  if (!card) {
    return (
      <Modal open onClose={onClose} size="md">
        <div className="p-10 text-center text-muted">
          <p>This card was deleted.</p>
          <button className="btn btn-secondary mt-4" onClick={onClose}>
            Close
          </button>
        </div>
      </Modal>
    );
  }

  const cardLabels = card.labels.map((id) => labels.find((l) => l.id === id)).filter(Boolean);
  const assignees = card.assignees.map((id) => membersMap.get(id)).filter(Boolean);

  return (
    <Modal open onClose={onClose} size="lg" labelledBy="card-title">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-faint">
          <span className="chip bg-surface-3 text-muted">{column?.name ?? "—"}</span>
          <span className="font-mono">created {relativeTime(card.createdAt)}</span>
        </div>
        <div className="flex items-center gap-1">
          {editable && (
            <button className="btn-icon" onClick={() => setConfirmDelete(true)} aria-label="Delete card">
              <Trash2 size={17} />
            </button>
          )}
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="grid gap-0 sm:grid-cols-[1fr_240px]">
        {/* Main */}
        <div className="min-w-0 border-border p-5 sm:border-r">
          <TitleEditor
            value={card.title}
            editable={editable}
            onSave={(title) => title.trim() && editCard(cardId, { title: title.trim() })}
          />

          <DescriptionEditor
            value={card.description}
            editable={editable}
            onSave={(description) => editCard(cardId, { description })}
          />

          {/* Tabs */}
          <div className="mt-6 flex items-center gap-1 border-b border-border">
            <TabButton active={tab === "comments"} onClick={() => setTab("comments")} icon={<MoreHorizontal size={15} />}>
              Comments {comments?.length ? `(${comments.length})` : ""}
            </TabButton>
            <TabButton active={tab === "history"} onClick={() => setTab("history")} icon={<HistoryIcon size={15} />}>
              History
            </TabButton>
          </div>

          {tab === "comments" ? (
            <div className="mt-4 space-y-4">
              {editable && (
                <CommentComposer members={members} onSubmit={(body) => addComment(cardId, body)} />
              )}
              <div className="space-y-3">
                {(comments ?? []).map((c) => (
                  <CommentRow key={c.id} comment={c} cardId={cardId} meId={meId} />
                ))}
                {comments && comments.length === 0 && (
                  <p className="py-4 text-center text-sm text-faint">No comments yet.</p>
                )}
              </div>
            </div>
          ) : (
            <HistoryTab cardId={cardId} />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-5 bg-surface/40 p-5">
          <Section icon={<Users size={13} />} title="Assignees">
            <div className="flex flex-wrap items-center gap-1.5">
              {assignees.map(
                (m) =>
                  m && (
                    <span key={m.userId} className="flex items-center" title={m.name}>
                      <Avatar id={m.userId} name={m.name} size={26} />
                    </span>
                  ),
              )}
              {editable && (
                <AssigneePicker cardId={cardId} assigned={card.assignees} />
              )}
              {!editable && assignees.length === 0 && (
                <span className="text-xs text-faint">None</span>
              )}
            </div>
          </Section>

          <Section icon={<Tag size={13} />} title="Labels">
            <div className="flex flex-wrap items-center gap-1.5">
              {cardLabels.map((l) => l && <LabelChip key={l.id} label={l} />)}
              {editable && <LabelPicker cardId={cardId} applied={card.labels} />}
              {!editable && cardLabels.length === 0 && (
                <span className="text-xs text-faint">None</span>
              )}
            </div>
          </Section>

          <Section icon={<CalendarClock size={13} />} title="Due date">
            {editable ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  className="field py-1.5 text-xs"
                  value={toDateInput(card.dueDate)}
                  onChange={(e) => editCard(cardId, { dueDate: fromDateInput(e.target.value) })}
                />
                {card.dueDate != null && (
                  <button
                    className="btn-icon h-8 w-8"
                    onClick={() => editCard(cardId, { dueDate: null })}
                    aria-label="Clear due date"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            ) : card.dueDate != null ? (
              <DueBadge due={card.dueDate} />
            ) : (
              <span className="text-xs text-faint">None</span>
            )}
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete card?"
        danger
        confirmLabel="Delete card"
        message={<>“{card.title}” will be permanently deleted.</>}
        onConfirm={async () => {
          await deleteCard(cardId);
          onClose();
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </Modal>
  );
}

function TitleEditor({
  value,
  editable,
  onSave,
}: {
  value: string;
  editable: boolean;
  onSave: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    return (
      <textarea
        id="card-title"
        className="field resize-none text-lg font-semibold"
        rows={2}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false);
          if (draft !== value) onSave(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLTextAreaElement).blur();
          }
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
      />
    );
  }
  return (
    <h1
      id="card-title"
      className={`font-display text-xl font-bold leading-snug tracking-tight ${editable ? "cursor-text rounded-md hover:bg-surface-3/50" : ""} -mx-1 px-1`}
      onClick={() => {
        if (editable) {
          setDraft(value);
          setEditing(true);
        }
      }}
    >
      {value}
    </h1>
  );
}

function DescriptionEditor({
  value,
  editable,
  onSave,
}: {
  value: string;
  editable: boolean;
  onSave: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (editing) {
    return (
      <div className="mt-4">
        <textarea
          className="field min-h-[120px] resize-y text-sm"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a more detailed description…"
        />
        <div className="mt-2 flex gap-2">
          <button
            className="btn btn-primary px-3 py-1.5 text-xs"
            onClick={() => {
              setEditing(false);
              if (draft !== value) onSave(draft);
            }}
          >
            <Check size={14} /> Save
          </button>
          <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => (setDraft(value), setEditing(false))}>
            Cancel
          </button>
        </div>
      </div>
    );
  }
  return (
    <div
      className={`mt-4 rounded-lg border border-transparent p-3 text-sm ${editable ? "cursor-text hover:border-border hover:bg-ink-2/50" : ""}`}
      onClick={() => {
        if (editable) {
          setDraft(value);
          setEditing(true);
        }
      }}
    >
      {value ? (
        <p className="whitespace-pre-wrap leading-relaxed text-muted">{value}</p>
      ) : (
        <p className="flex items-center gap-1.5 text-faint">
          <Pencil size={13} /> {editable ? "Add a description…" : "No description"}
        </p>
      )}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
        {icon} {title}
      </div>
      {children}
    </div>
  );
}

function AssigneePicker({ cardId, assigned }: { cardId: string; assigned: string[] }) {
  const members = useBoard((s) => s.members);
  const add = useBoard((s) => s.addAssignee);
  const remove = useBoard((s) => s.removeAssignee);
  return (
    <Menu
      align="left"
      width={230}
      trigger={
        <button className="grid h-[26px] w-[26px] place-items-center rounded-full border border-dashed border-border-strong text-faint hover:text-text" aria-label="Add assignee">
          <Plus size={14} />
        </button>
      }
    >
      {() => (
        <div className="max-h-64 overflow-y-auto">
          {members.map((m) => {
            const on = assigned.includes(m.userId);
            return (
              <button
                key={m.userId}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-3"
                onClick={() => (on ? remove(cardId, m.userId) : add(cardId, m.userId))}
              >
                <Avatar id={m.userId} name={m.name} size={24} />
                <span className="flex-1 truncate">{m.name}</span>
                {on && <Check size={15} className="text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </Menu>
  );
}

function LabelPicker({ cardId, applied }: { cardId: string; applied: string[] }) {
  const labels = useBoard((s) => s.labels);
  const role = useBoard((s) => s.role);
  const toggle = useBoard((s) => s.toggleCardLabel);
  const createLabel = useBoard((s) => s.createLabel);
  const [newName, setNewName] = useState("");
  const [color, setColor] = useState("#7C6BF5");
  return (
    <Menu
      align="left"
      width={240}
      trigger={
        <button className="grid h-[22px] w-8 place-items-center rounded-full border border-dashed border-border-strong text-faint hover:text-text" aria-label="Add label">
          <Plus size={13} />
        </button>
      }
    >
      {() => (
        <div className="max-h-72 overflow-y-auto">
          {labels.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-faint">No labels yet.</p>
          )}
          {labels.map((l) => {
            const on = applied.includes(l.id);
            return (
              <button
                key={l.id}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-3"
                onClick={() => toggle(cardId, l.id, !on)}
              >
                <span className="h-3.5 w-3.5 rounded" style={{ background: l.color }} />
                <span className="flex-1 truncate">{l.name}</span>
                {on && <Check size={14} className="text-primary" />}
              </button>
            );
          })}
          {canAdmin(role) && (
            <div className="mt-1 border-t border-border p-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-7 w-7 shrink-0 cursor-pointer rounded border border-border bg-transparent"
                  aria-label="Label color"
                />
                <input
                  className="field h-7 py-1 text-xs"
                  placeholder="New label"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newName.trim()) {
                      createLabel(newName.trim(), color);
                      setNewName("");
                    }
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Menu>
  );
}

function CommentRow({ comment, cardId, meId }: { comment: Comment; cardId: string; meId?: string }) {
  const editComment = useBoard((s) => s.editComment);
  const deleteComment = useBoard((s) => s.deleteComment);
  const members = useBoard((s) => s.members);
  const [editing, setEditing] = useState(false);
  const mine = comment.authorId === meId;

  return (
    <div className="flex gap-2.5">
      <Avatar id={comment.authorId} name={comment.authorName} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{comment.authorName}</span>
          <span className="font-mono text-[11px] text-faint">{relativeTime(comment.createdAt)}</span>
          {comment.updatedAt > comment.createdAt + 1000 && (
            <span className="text-[10px] text-faint">(edited)</span>
          )}
          {mine && !editing && (
            <Menu
              align="right"
              width={150}
              trigger={
                <button className="btn-icon ml-auto h-6 w-6" aria-label="Comment actions">
                  <MoreHorizontal size={14} />
                </button>
              }
            >
              {(close) => (
                <>
                  <MenuItem icon={<Pencil size={13} />} onClick={() => (close(), setEditing(true))}>
                    Edit
                  </MenuItem>
                  <MenuItem icon={<Trash2 size={13} />} danger onClick={() => (close(), deleteComment(cardId, comment.id))}>
                    Delete
                  </MenuItem>
                </>
              )}
            </Menu>
          )}
        </div>
        {editing ? (
          <div className="mt-1.5">
            <CommentComposer
              members={members}
              initial={comment.body.replace(/@\[([^\]]+)\]\([0-9a-fA-F-]+\)/g, "@$1")}
              submitLabel="Save"
              autoFocus
              onCancel={() => setEditing(false)}
              onSubmit={async (body) => {
                await editComment(cardId, comment.id, body);
                setEditing(false);
              }}
            />
          </div>
        ) : (
          <div className="mt-0.5 rounded-lg bg-ink-2/60 px-3 py-2 text-sm leading-relaxed text-muted">
            <MentionText body={comment.body} meId={meId} />
          </div>
        )}
      </div>
    </div>
  );
}

function HistoryTab({ cardId }: { cardId: string }) {
  const boardId = useBoard((s) => s.boardId);
  const [items, setItems] = useState<Activity[] | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .get<{ activities: Activity[] }>(`/boards/${boardId}/cards/${cardId}/activity`)
      .then((r) => alive && setItems(r.activities))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [boardId, cardId]);

  if (!items) return <p className="mt-4 text-sm text-faint">Loading history…</p>;
  if (items.length === 0) return <p className="mt-4 text-sm text-faint">No history yet.</p>;
  return (
    <ol className="mt-4 space-y-3">
      {[...items].reverse().map((a) => (
        <li key={a.id} className="flex gap-2.5 text-sm">
          <span className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-3 text-faint">
            <Clock size={12} />
          </span>
          <div>
            <p className="text-muted">
              {a.summary}
              {a.kind !== "normal" && (
                <span className="ml-1.5 font-mono text-[10px] uppercase text-primary">· {a.kind}</span>
              )}
            </p>
            <p className="font-mono text-[11px] text-faint">{relativeTime(a.createdAt)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors"
      style={{
        borderColor: active ? "var(--color-primary)" : "transparent",
        color: active ? "var(--color-text)" : "var(--color-faint)",
      }}
    >
      {icon} {children}
    </button>
  );
}
