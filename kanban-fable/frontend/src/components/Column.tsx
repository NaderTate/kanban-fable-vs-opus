import { useState, type KeyboardEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, MoreHorizontal, Pencil, Gauge, Trash2, X } from "lucide-react";
import type { Card, Column as Col, Label, Member } from "../lib/types.ts";
import { useBoard } from "../store/board.ts";
import { SortableCard } from "./CardTile.tsx";
import { Menu, MenuItem } from "./Menu.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { Modal, ModalHeader } from "./Modal.tsx";

interface ColumnProps {
  column: Col;
  cardIds: string[];
  cardsMap: Map<string, Card>;
  labels: Map<string, Label>;
  members: Map<string, Member>;
  totalCount: number;
  canMutate: boolean;
  canAdmin: boolean;
  filterActive: boolean;
  onOpenCard: (id: string) => void;
}

export function Column({
  column,
  cardIds,
  cardsMap,
  labels,
  members,
  totalCount,
  canMutate,
  canAdmin,
  filterActive,
  onOpenCard,
}: ColumnProps) {
  const createCard = useBoard((s) => s.createCard);
  const renameColumn = useBoard((s) => s.renameColumn);
  const deleteColumn = useBoard((s) => s.deleteColumn);

  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(column.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [wipOpen, setWipOpen] = useState(false);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    data: { type: "column" },
    disabled: !canMutate,
  });

  const atLimit = column.wipLimit != null && totalCount >= column.wipLimit;
  const overLimit = column.wipLimit != null && totalCount > column.wipLimit;

  async function submitCard(e?: KeyboardEvent) {
    const value = text.trim();
    if (!value) return;
    setText("");
    await createCard(column.id, value);
    e?.currentTarget && (e.currentTarget as HTMLTextAreaElement).focus();
  }

  function commitRename() {
    setRenaming(false);
    const v = nameDraft.trim();
    if (v && v !== column.name) renameColumn(column.id, v);
    else setNameDraft(column.name);
  }

  return (
    <div
      ref={setNodeRef}
      data-testid="column"
      data-column-name={column.name}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="flex max-h-full w-[300px] shrink-0 flex-col"
    >
      <div className="panel flex max-h-full flex-col overflow-hidden" style={{ background: "var(--color-surface)" }}>
        {/* Header */}
        <div className="flex items-center gap-1.5 px-2.5 py-2.5">
          {canMutate && (
            <button
              className="btn-icon h-7 w-6 cursor-grab text-faint active:cursor-grabbing"
              {...attributes}
              {...listeners}
              aria-label="Drag column"
            >
              <GripVertical size={16} />
            </button>
          )}
          {renaming ? (
            <input
              className="field h-8 flex-1 py-1"
              value={nameDraft}
              autoFocus
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setNameDraft(column.name);
                  setRenaming(false);
                }
              }}
              maxLength={60}
            />
          ) : (
            <h3
              className={`flex-1 truncate text-sm font-semibold ${canMutate ? "cursor-text" : ""} ${!canMutate ? "pl-1.5" : ""}`}
              onClick={() => canMutate && (setNameDraft(column.name), setRenaming(true))}
              title={column.name}
            >
              {column.name}
            </h3>
          )}
          <span
            className="chip font-mono text-[11px] tabular-nums"
            style={
              overLimit
                ? { background: "var(--color-danger-soft)", color: "var(--color-danger)" }
                : atLimit
                  ? { background: "color-mix(in srgb, var(--color-warning) 18%, transparent)", color: "var(--color-warning)" }
                  : { background: "var(--color-surface-3)", color: "var(--color-muted)" }
            }
            title={column.wipLimit != null ? `WIP limit ${column.wipLimit}` : "Cards"}
          >
            {totalCount}
            {column.wipLimit != null && `/${column.wipLimit}`}
          </span>
          {(canMutate || canAdmin) && (
            <Menu
              align="right"
              width={200}
              trigger={
                <button className="btn-icon h-7 w-7" aria-label="Column menu">
                  <MoreHorizontal size={16} />
                </button>
              }
            >
              {(close) => (
                <>
                  {canMutate && (
                    <MenuItem icon={<Pencil size={14} />} onClick={() => (close(), setNameDraft(column.name), setRenaming(true))}>
                      Rename column
                    </MenuItem>
                  )}
                  {canAdmin && (
                    <MenuItem icon={<Gauge size={14} />} onClick={() => (close(), setWipOpen(true))}>
                      {column.wipLimit != null ? "Edit WIP limit" : "Set WIP limit"}
                    </MenuItem>
                  )}
                  {canMutate && (
                    <MenuItem icon={<Trash2 size={14} />} danger onClick={() => (close(), setConfirmDelete(true))}>
                      Delete column
                    </MenuItem>
                  )}
                </>
              )}
            </Menu>
          )}
        </div>

        {/* Cards */}
        <div className="flex-1 space-y-2 overflow-y-auto px-2.5 pb-2" style={{ minHeight: 8 }}>
          <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
            {cardIds.map((id) => {
              const card = cardsMap.get(id);
              if (!card) return null;
              return (
                <SortableCard
                  key={id}
                  card={card}
                  labels={labels}
                  members={members}
                  onOpen={() => onOpenCard(id)}
                  disabled={!canMutate}
                />
              );
            })}
          </SortableContext>

          {cardIds.length === 0 && (
            <div className="rounded-xl border border-dashed border-border/70 py-6 text-center text-xs text-faint">
              {filterActive && totalCount > 0 ? "No cards match the filter" : "No cards yet"}
            </div>
          )}
        </div>

        {/* Add card */}
        {canMutate && (
          <div className="px-2.5 pb-2.5">
            {adding ? (
              <div className="rounded-xl border border-border bg-surface-2 p-2">
                <textarea
                  className="field min-h-[56px] resize-none border-0 bg-transparent p-1.5 focus:shadow-none"
                  placeholder="What needs doing?"
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void submitCard(e);
                    }
                    if (e.key === "Escape") {
                      setAdding(false);
                      setText("");
                    }
                  }}
                />
                <div className="mt-1.5 flex items-center gap-2">
                  <button className="btn btn-primary px-3 py-1.5 text-xs" onClick={() => void submitCard()}>
                    Add card
                  </button>
                  <button className="btn-icon h-7 w-7" onClick={() => (setAdding(false), setText(""))} aria-label="Cancel">
                    <X size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                data-testid="add-card"
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-faint transition-colors hover:bg-surface-3 hover:text-text"
                onClick={() => setAdding(true)}
              >
                <Plus size={16} /> Add a card
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete column?"
        danger
        confirmLabel="Delete column"
        message={
          <>
            <strong className="text-text">{column.name}</strong> and its {totalCount}{" "}
            {totalCount === 1 ? "card" : "cards"} will be permanently deleted.
          </>
        }
        onConfirm={() => deleteColumn(column.id)}
        onClose={() => setConfirmDelete(false)}
      />

      <WipDialog open={wipOpen} column={column} onClose={() => setWipOpen(false)} />
    </div>
  );
}

function WipDialog({ open, column, onClose }: { open: boolean; column: Col; onClose: () => void }) {
  const setWipLimit = useBoard((s) => s.setWipLimit);
  const [value, setValue] = useState(column.wipLimit?.toString() ?? "");

  function save() {
    const n = parseInt(value, 10);
    setWipLimit(column.id, Number.isFinite(n) && n > 0 ? n : null);
    onClose();
  }
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <ModalHeader title="WIP limit" onClose={onClose} />
      <div className="p-5">
        <p className="text-sm text-muted">
          Cap how many cards <strong className="text-text">{column.name}</strong> can hold. Moves
          and creates that exceed the limit are rejected.
        </p>
        <input
          type="number"
          min={1}
          className="field mt-4"
          placeholder="No limit"
          value={value}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <div className="mt-5 flex justify-between">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setWipLimit(column.id, null);
              onClose();
            }}
          >
            Clear limit
          </button>
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={save}>
              Save
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
