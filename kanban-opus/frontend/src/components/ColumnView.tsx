import { useState, type KeyboardEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Plus, MoreHorizontal, GripVertical, Pencil, Trash2, Gauge, X } from "lucide-react";
import type { CardDTO, ColumnDTO } from "../types.ts";
import { useStore } from "../store.ts";
import { CardTile } from "./CardTile.tsx";
import { Menu, MenuItem, MenuSep } from "./Menu.tsx";
import { Button, IconButton, Input, Modal, TextArea } from "./ui.tsx";

interface ColumnViewProps {
  column: ColumnDTO;
  cards: CardDTO[]; // filtered + ordered
  totalCount: number; // unfiltered count (for WIP display)
  canEdit: boolean;
  canAdmin: boolean;
}

export function ColumnView({ column, cards, totalCount, canEdit, canAdmin }: ColumnViewProps) {
  const createCard = useStore((s) => s.createCard);
  const renameColumn = useStore((s) => s.renameColumn);
  const deleteColumn = useStore((s) => s.deleteColumn);
  const setColumnWip = useStore((s) => s.setColumnWip);

  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(column.name);
  const [wipOpen, setWipOpen] = useState(false);

  const {
    setNodeRef: setSortRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `column:${column.id}`, data: { type: "column" }, disabled: !canEdit });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", columnId: column.id },
  });

  const atLimit = column.wipLimit != null && totalCount >= column.wipLimit;

  function submitCard() {
    const title = draft.trim();
    if (title) createCard(column.id, title);
    setDraft("");
    // keep composer open for rapid entry
  }

  function onDraftKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitCard();
    } else if (e.key === "Escape") {
      setAdding(false);
      setDraft("");
    }
  }

  function commitRename() {
    const n = nameDraft.trim();
    if (n && n !== column.name) renameColumn(column.id, n);
    else setNameDraft(column.name);
    setRenaming(false);
  }

  return (
    <div
      ref={setSortRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex max-h-full w-[300px] shrink-0 flex-col rounded-2xl border border-line bg-surface-2/70 ${
        isDragging ? "opacity-60" : ""
      }`}
    >
      {/* header */}
      <div className="flex items-center gap-1.5 px-3 pt-3">
        {canEdit && (
          <button
            {...attributes}
            {...listeners}
            aria-label="Reorder column"
            className="cursor-grab text-ink-3 opacity-0 transition-opacity hover:text-ink-2 focus-ring group-hover:opacity-100 active:cursor-grabbing"
          >
            <GripVertical size={16} />
          </button>
        )}
        {renaming ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") {
                setNameDraft(column.name);
                setRenaming(false);
              }
            }}
            className="h-7 min-w-0 flex-1 rounded-md border border-brand-400 bg-surface px-1.5 text-sm font-semibold text-ink focus-ring"
          />
        ) : (
          <button
            onClick={() => canEdit && (setNameDraft(column.name), setRenaming(true))}
            className={`min-w-0 flex-1 truncate text-left font-display text-[15px] font-semibold text-ink ${
              canEdit ? "cursor-text hover:text-brand-600" : "cursor-default"
            }`}
            title={column.name}
          >
            {column.name}
          </button>
        )}
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
            atLimit ? "bg-red-500/15 text-red-600" : "bg-surface-3 text-ink-2"
          }`}
          title={column.wipLimit != null ? "Cards / WIP limit" : "Card count"}
        >
          {totalCount}
          {column.wipLimit != null ? ` / ${column.wipLimit}` : ""}
        </span>
        {canEdit && (
          <Menu
            trigger={({ toggle }) => (
              <IconButton label="Column actions" onClick={toggle} className="shrink-0 h-7 w-7">
                <MoreHorizontal size={17} />
              </IconButton>
            )}
          >
            <MenuItem icon={<Pencil size={15} />} onClick={() => (setNameDraft(column.name), setRenaming(true))}>
              Rename
            </MenuItem>
            {canAdmin && (
              <MenuItem icon={<Gauge size={15} />} onClick={() => setWipOpen(true)}>
                {column.wipLimit != null ? "Change WIP limit" : "Set WIP limit"}
              </MenuItem>
            )}
            {canAdmin && column.wipLimit != null && (
              <MenuItem icon={<X size={15} />} onClick={() => setColumnWip(column.id, null)}>
                Clear WIP limit
              </MenuItem>
            )}
            <MenuSep />
            <MenuItem icon={<Trash2 size={15} />} danger onClick={() => deleteColumn(column.id)}>
              Delete column
            </MenuItem>
          </Menu>
        )}
      </div>

      {/* cards */}
      <div
        ref={setDropRef}
        className={`scroll-thin flex-1 space-y-2 overflow-y-auto p-3 transition-colors ${
          isOver ? "bg-brand-500/5" : ""
        }`}
      >
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <CardTile key={card.id} card={card} disabled={!canEdit} />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="rounded-xl border border-dashed border-line py-6 text-center text-[12.5px] text-ink-3">
            No cards
          </div>
        )}
      </div>

      {/* add card */}
      {canEdit && (
        <div className="p-2.5 pt-0">
          {adding ? (
            <div className="rounded-xl border border-line bg-surface p-2 shadow-card">
              <TextArea
                autoFocus
                rows={2}
                value={draft}
                placeholder="Card title…  (Enter to add)"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onDraftKey}
                onBlur={() => {
                  if (!draft.trim()) setAdding(false);
                }}
              />
              <div className="mt-1.5 flex items-center gap-1.5">
                <Button size="sm" onClick={submitCard}>
                  Add card
                </Button>
                <Button size="sm" variant="ghost" onClick={() => (setAdding(false), setDraft(""))}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="flex w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink focus-ring"
            >
              <Plus size={16} /> Add a card
            </button>
          )}
        </div>
      )}

      {wipOpen && (
        <WipModal
          current={column.wipLimit}
          onClose={() => setWipOpen(false)}
          onSave={(v) => {
            setColumnWip(column.id, v);
            setWipOpen(false);
          }}
        />
      )}
    </div>
  );
}

function WipModal({
  current,
  onClose,
  onSave,
}: {
  current: number | null;
  onClose: () => void;
  onSave: (v: number | null) => void;
}) {
  const [val, setVal] = useState(current != null ? String(current) : "");
  return (
    <Modal open onClose={onClose} className="max-w-sm p-5">
      <h3 className="font-display text-lg font-semibold text-ink">Column WIP limit</h3>
      <p className="mt-1 text-[13px] text-ink-2">
        Cap how many cards this column can hold. Moves that would exceed it are rejected.
      </p>
      <Input
        autoFocus
        type="number"
        min={0}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder="No limit"
        className="mt-4"
      />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            const n = val.trim() === "" ? null : Math.max(0, Math.floor(Number(val)));
            onSave(Number.isNaN(n as number) ? null : n);
          }}
        >
          Save
        </Button>
      </div>
    </Modal>
  );
}
