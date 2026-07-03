import { useEffect, useState } from "react";
import {
  X,
  Trash2,
  CalendarClock,
  Tag as TagIcon,
  UserPlus,
  Check,
  AlignLeft,
  Clock,
} from "lucide-react";
import { useStore } from "../store.ts";
import { roleAtLeast } from "../types.ts";
import type { CardDTO } from "../types.ts";
import { Modal, Button, IconButton, TextArea } from "./ui.tsx";
import { Avatar } from "./Avatar.tsx";
import { Menu, MenuItem } from "./Menu.tsx";
import { toDatetimeLocal, isOverdue, dueLabel } from "../lib/time.ts";
import { CommentsSection } from "./CommentsSection.tsx";
import { CardHistory } from "./CardHistory.tsx";

type Tab = "details" | "activity";

export function CardModal() {
  const openCardId = useStore((s) => s.openCardId);
  const card = useStore((s) => (openCardId ? s.data?.cards[openCardId] : undefined));
  const openCard = useStore((s) => s.openCard);

  // Keep mounted only when a card is open.
  if (!openCardId || !card) return null;
  return <CardModalInner key={card.id} card={card} onClose={() => openCard(null)} />;
}

function CardModalInner({ card, onClose }: { card: CardDTO; onClose: () => void }) {
  const role = useStore((s) => s.data?.board.role);
  const columns = useStore((s) => s.data?.columns);
  const editCard = useStore((s) => s.editCard);
  const deleteCard = useStore((s) => s.deleteCard);
  const canEdit = roleAtLeast(role, "member");

  const [title, setTitle] = useState(card.title);
  const [desc, setDesc] = useState(card.description);
  const [editingDesc, setEditingDesc] = useState(false);
  const [tab, setTab] = useState<Tab>("details");

  // Sync from realtime updates when not actively editing that field.
  useEffect(() => setTitle(card.title), [card.title]);
  useEffect(() => {
    if (!editingDesc) setDesc(card.description);
  }, [card.description, editingDesc]);

  const columnName = columns?.[card.columnId]?.name ?? "";

  function saveTitle() {
    const t = title.trim();
    if (t && t !== card.title) editCard(card.id, { title: t });
    else setTitle(card.title);
  }
  function saveDesc() {
    setEditingDesc(false);
    if (desc !== card.description) editCard(card.id, { description: desc });
  }

  return (
    <Modal open onClose={onClose} className="max-w-3xl">
      <div className="flex items-start gap-3 border-b border-line px-5 py-4">
        <div className="mt-1 text-ink-3">
          <AlignLeft size={18} />
        </div>
        <div className="min-w-0 flex-1">
          {canEdit ? (
            <TextArea
              value={title}
              rows={1}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLTextAreaElement).blur();
                }
              }}
              className="border-transparent bg-transparent px-1 py-0.5 font-display text-lg font-bold text-ink focus:border-brand-400"
            />
          ) : (
            <h2 className="px-1 font-display text-lg font-bold text-ink">{card.title}</h2>
          )}
          <p className="mt-0.5 px-1 text-[12.5px] text-ink-3">
            in <span className="font-medium text-ink-2">{columnName}</span>
          </p>
        </div>
        {canEdit && (
          <Menu
            trigger={({ toggle }) => (
              <IconButton label="Card actions" onClick={toggle}>
                <span className="text-lg leading-none">⋯</span>
              </IconButton>
            )}
          >
            <MenuItem
              icon={<Trash2 size={15} />}
              danger
              onClick={() => {
                deleteCard(card.id);
                onClose();
              }}
            >
              Delete card
            </MenuItem>
          </Menu>
        )}
        <IconButton label="Close" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-line px-5 pt-2">
        <TabButton active={tab === "details"} onClick={() => setTab("details")}>
          <AlignLeft size={14} /> Details
        </TabButton>
        <TabButton active={tab === "activity"} onClick={() => setTab("activity")}>
          <Clock size={14} /> History
        </TabButton>
      </div>

      <div className="max-h-[62vh] overflow-y-auto scroll-thin">
        {tab === "details" ? (
          <div className="grid gap-6 p-5 sm:grid-cols-[1fr_200px]">
            <div className="min-w-0 space-y-6 sm:order-1">
              {/* Description */}
              <section>
                <h3 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
                  Description
                </h3>
                {canEdit ? (
                  editingDesc ? (
                    <div>
                      <TextArea
                        autoFocus
                        rows={5}
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        placeholder="Add more detail…"
                      />
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" onClick={saveDesc}>
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setDesc(card.description);
                            setEditingDesc(false);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setEditingDesc(true)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-left text-sm text-ink-2 transition-colors hover:border-line-strong"
                    >
                      {card.description.trim() ? (
                        <span className="whitespace-pre-wrap text-ink">{card.description}</span>
                      ) : (
                        <span className="text-ink-3">Add a more detailed description…</span>
                      )}
                    </button>
                  )
                ) : (
                  <p className="whitespace-pre-wrap text-sm text-ink-2">
                    {card.description.trim() || "No description."}
                  </p>
                )}
              </section>

              {/* Comments */}
              <CommentsSection card={card} canComment={canEdit} />
            </div>

            {/* Sidebar */}
            <div className="space-y-5 sm:order-2">
              <AssigneesField card={card} canEdit={canEdit} />
              <LabelsField card={card} canEdit={canEdit} />
              <DueDateField card={card} canEdit={canEdit} />
            </div>
          </div>
        ) : (
          <div className="p-5">
            <CardHistory cardId={card.id} />
          </div>
        )}
      </div>
    </Modal>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2 pt-1 text-[13px] font-semibold transition-colors ${
        active
          ? "border-brand-500 text-ink"
          : "border-transparent text-ink-3 hover:text-ink-2"
      }`}
    >
      {children}
    </button>
  );
}

function AssigneesField({ card, canEdit }: { card: CardDTO; canEdit: boolean }) {
  const members = useStore((s) => s.data?.members ?? {});
  const setAssignees = useStore((s) => s.setAssignees);
  const list = Object.values(members);
  const assigned = card.assignees.map((id) => members[id]).filter(Boolean);

  function toggle(userId: string) {
    const next = card.assignees.includes(userId)
      ? card.assignees.filter((id) => id !== userId)
      : [...card.assignees, userId];
    setAssignees(card.id, next);
  }

  return (
    <section>
      <h3 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
        Assignees
      </h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {assigned.map((m) => (
          <span
            key={m!.userId}
            className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2 text-[12px] font-medium text-ink"
          >
            <Avatar id={m!.userId} name={m!.name} size={20} />
            {m!.name.split(" ")[0]}
          </span>
        ))}
        {canEdit && (
          <Menu
            width={220}
            trigger={({ toggle: t }) => (
              <button
                onClick={t}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-line-strong px-2 text-[12px] font-medium text-ink-2 hover:border-brand-400 hover:text-ink focus-ring"
              >
                <UserPlus size={13} /> Assign
              </button>
            )}
          >
            {list.map((m) => (
              <MenuItem
                key={m.userId}
                closeOnClick={false}
                onClick={() => toggle(m.userId)}
                icon={<Avatar id={m.userId} name={m.name} size={20} />}
              >
                <span className="flex items-center justify-between">
                  {m.name}
                  {card.assignees.includes(m.userId) && (
                    <Check size={14} className="text-brand-500" />
                  )}
                </span>
              </MenuItem>
            ))}
          </Menu>
        )}
        {assigned.length === 0 && !canEdit && (
          <span className="text-[13px] text-ink-3">Unassigned</span>
        )}
      </div>
    </section>
  );
}

function LabelsField({ card, canEdit }: { card: CardDTO; canEdit: boolean }) {
  const labels = useStore((s) => s.data?.labels ?? {});
  const role = useStore((s) => s.data?.board.role);
  const setCardLabels = useStore((s) => s.setCardLabels);
  const applied = card.labelIds.map((id) => labels[id]).filter(Boolean);
  const all = Object.values(labels);
  const canManage = roleAtLeast(role, "admin");

  function toggle(labelId: string) {
    const next = card.labelIds.includes(labelId)
      ? card.labelIds.filter((id) => id !== labelId)
      : [...card.labelIds, labelId];
    setCardLabels(card.id, next);
  }

  return (
    <section>
      <h3 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
        Labels
      </h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {applied.map((l) => (
          <span
            key={l!.id}
            className="inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold text-white"
            style={{ background: l!.color }}
          >
            {l!.name}
          </span>
        ))}
        {canEdit && (
          <Menu
            width={220}
            trigger={({ toggle: t }) => (
              <button
                onClick={t}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-line-strong px-2 text-[12px] font-medium text-ink-2 hover:border-brand-400 hover:text-ink focus-ring"
              >
                <TagIcon size={13} /> Label
              </button>
            )}
          >
            {all.length === 0 && (
              <div className="px-2.5 py-2 text-[12.5px] text-ink-3">
                {canManage ? "No labels yet — create some below." : "No labels yet."}
              </div>
            )}
            {all.map((l) => (
              <MenuItem
                key={l.id}
                closeOnClick={false}
                onClick={() => toggle(l.id)}
                icon={<span className="h-3 w-3 rounded-full" style={{ background: l.color }} />}
              >
                <span className="flex items-center justify-between">
                  {l.name}
                  {card.labelIds.includes(l.id) && <Check size={14} className="text-brand-500" />}
                </span>
              </MenuItem>
            ))}
            {canManage && <ManageLabelsLink />}
          </Menu>
        )}
      </div>
    </section>
  );
}

function ManageLabelsLink() {
  return (
    <div className="mt-1 border-t border-line px-2.5 pt-1.5 text-[11.5px] text-ink-3">
      Manage labels from the board’s{" "}
      <button
        className="font-semibold text-brand-500 hover:underline"
        onClick={() => window.dispatchEvent(new CustomEvent("kanban:manage-labels"))}
      >
        Labels panel
      </button>
    </div>
  );
}

function DueDateField({ card, canEdit }: { card: CardDTO; canEdit: boolean }) {
  const editCard = useStore((s) => s.editCard);
  const overdue = isOverdue(card.dueDate);
  return (
    <section>
      <h3 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
        Due date
      </h3>
      {canEdit ? (
        <div className="space-y-1.5">
          <input
            type="datetime-local"
            value={card.dueDate != null ? toDatetimeLocal(card.dueDate) : ""}
            onChange={(e) => {
              const v = e.target.value;
              editCard(card.id, { dueDate: v ? new Date(v).getTime() : null });
            }}
            className={`h-9 w-full rounded-lg border bg-surface px-2.5 text-[13px] text-ink focus-ring ${
              overdue ? "border-red-400" : "border-line-strong"
            }`}
          />
          {card.dueDate != null && (
            <button
              onClick={() => editCard(card.id, { dueDate: null })}
              className="text-[12px] font-medium text-ink-3 hover:text-red-500"
            >
              Clear due date
            </button>
          )}
        </div>
      ) : card.dueDate != null ? (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-semibold ${
            overdue ? "bg-red-500/12 text-red-600" : "bg-surface-2 text-ink-2"
          }`}
        >
          <CalendarClock size={13} /> {dueLabel(card.dueDate)}
        </span>
      ) : (
        <span className="text-[13px] text-ink-3">No due date</span>
      )}
    </section>
  );
}
