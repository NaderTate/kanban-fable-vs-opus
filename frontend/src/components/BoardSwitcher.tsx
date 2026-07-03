import { useState } from "react";
import { ChevronDown, Plus, Check, Pencil, Trash2, LayoutGrid } from "lucide-react";
import { useStore } from "../store.ts";
import { Menu, MenuItem, MenuLabel, MenuSep } from "./Menu.tsx";
import { Button, Input, Modal } from "./ui.tsx";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

export function BoardSwitcher() {
  const boards = useStore((s) => s.boards);
  const activeId = useStore((s) => s.activeBoardId);
  const selectBoard = useStore((s) => s.selectBoard);
  const renameBoard = useStore((s) => s.renameBoard);
  const deleteBoard = useStore((s) => s.deleteBoard);
  const active = boards.find((b) => b.id === activeId);

  const [createOpen, setCreateOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <>
      <Menu
        width={264}
        align="left"
        trigger={({ toggle }) => (
          <button
            onClick={toggle}
            className="flex max-w-[240px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-surface-3 focus-ring"
          >
            <span className="truncate font-display text-[15px] font-bold text-ink">
              {active ? active.name : "Select a board"}
            </span>
            <ChevronDown size={16} className="shrink-0 text-ink-3" />
          </button>
        )}
      >
        <MenuLabel>Your boards</MenuLabel>
        <div className="max-h-64 overflow-y-auto">
          {boards.map((b) => (
            <MenuItem
              key={b.id}
              icon={
                b.id === activeId ? (
                  <Check size={15} className="text-brand-500" />
                ) : (
                  <LayoutGrid size={15} />
                )
              }
              onClick={() => selectBoard(b.id)}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate">{b.name}</span>
                <span className="shrink-0 text-[10.5px] font-semibold uppercase text-ink-3">
                  {ROLE_LABEL[b.role]}
                </span>
              </span>
            </MenuItem>
          ))}
          {boards.length === 0 && (
            <div className="px-2.5 py-2 text-[13px] text-ink-3">No boards yet</div>
          )}
        </div>
        <MenuSep />
        <MenuItem icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
          New board
        </MenuItem>
        {active && active.role === "owner" && (
          <>
            <MenuItem icon={<Pencil size={15} />} onClick={() => setRenameOpen(true)}>
              Rename board
            </MenuItem>
            <MenuItem icon={<Trash2 size={15} />} danger onClick={() => setConfirmDelete(true)}>
              Delete board
            </MenuItem>
          </>
        )}
      </Menu>

      {createOpen && <CreateBoardModal onClose={() => setCreateOpen(false)} />}
      {renameOpen && active && (
        <RenameBoardModal
          current={active.name}
          onClose={() => setRenameOpen(false)}
          onSave={(n) => {
            renameBoard(n);
            setRenameOpen(false);
          }}
        />
      )}
      {confirmDelete && active && (
        <Modal open onClose={() => setConfirmDelete(false)} className="max-w-md p-6">
          <h3 className="font-display text-lg font-bold text-ink">Delete “{active.name}”?</h3>
          <p className="mt-2 text-sm text-ink-2">
            This permanently deletes the board and all of its columns, cards, comments, and pending
            invitations. This cannot be undone.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                deleteBoard();
                setConfirmDelete(false);
              }}
            >
              Delete board
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function CreateBoardModal({ onClose }: { onClose: () => void }) {
  const createBoard = useStore((s) => s.createBoard);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  async function create() {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    const id = await createBoard(n);
    setBusy(false);
    if (id) onClose();
  }
  return (
    <Modal open onClose={onClose} className="max-w-md p-6">
      <h3 className="font-display text-lg font-bold text-ink">Create a board</h3>
      <p className="mt-1 text-sm text-ink-2">You'll be its owner and can invite teammates.</p>
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && create()}
        placeholder="Board name"
        className="mt-4"
      />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={create} disabled={busy}>
          Create board
        </Button>
      </div>
    </Modal>
  );
}

function RenameBoardModal({
  current,
  onClose,
  onSave,
}: {
  current: string;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(current);
  return (
    <Modal open onClose={onClose} className="max-w-md p-6">
      <h3 className="font-display text-lg font-bold text-ink">Rename board</h3>
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && name.trim()) onSave(name.trim());
        }}
        className="mt-4"
      />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => name.trim() && onSave(name.trim())}>Save</Button>
      </div>
    </Modal>
  );
}
