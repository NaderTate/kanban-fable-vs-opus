import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { WifiOff, Loader2 } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { canManageBoard } from "../lib/perms.ts";
import { TopBar } from "../components/TopBar.tsx";
import { FilterBar } from "../components/FilterBar.tsx";
import { Board } from "../components/Board.tsx";
import { ActivityFeed } from "../components/ActivityFeed.tsx";
import { CommandPalette } from "../components/CommandPalette.tsx";
import { CardModal } from "../components/CardModal.tsx";
import { MembersDialog } from "../components/MembersDialog.tsx";
import { LabelsDialog } from "../components/LabelsDialog.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { Modal, ModalHeader } from "../components/Modal.tsx";
import { LockedOut } from "../components/LockedOut.tsx";
import { EmptyBoard } from "../components/EmptyBoard.tsx";

function isEditableTarget(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  if (!t) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable;
}

export function BoardPage() {
  const { boardId = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const openBoard = useBoard((s) => s.openBoard);
  const closeBoard = useBoard((s) => s.closeBoard);
  const loading = useBoard((s) => s.loading);
  const access = useBoard((s) => s.access);
  const status = useBoard((s) => s.status);
  const role = useBoard((s) => s.role);
  const columns = useBoard((s) => s.columns);
  const undo = useBoard((s) => s.undo);
  const redo = useBoard((s) => s.redo);

  const [members, setMembers] = useState(false);
  const [labels, setLabels] = useState(false);
  const [activity, setActivity] = useState(false);
  const [palette, setPalette] = useState(false);
  const [rename, setRename] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const openCardId = params.get("card");

  useEffect(() => {
    void openBoard(boardId);
    return () => closeBoard();
  }, [boardId, openBoard, closeBoard]);

  // Global keyboard shortcuts (R13/R21/R22).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (isEditableTarget(e.target)) return;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        void undo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        void redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  function openCard(id: string) {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("card", id);
        return p;
      },
      { replace: false },
    );
  }
  function closeCard() {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.delete("card");
        return p;
      },
      { replace: false },
    );
  }

  if (access !== "ok") return <LockedOut reason={access} />;

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-ink text-muted">
        <Loader2 className="animate-spin" size={22} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-ink">
      <TopBar
        onOpenMembers={() => setMembers(true)}
        onOpenLabels={() => setLabels(true)}
        onToggleActivity={() => setActivity((a) => !a)}
        onOpenPalette={() => setPalette(true)}
        onRenameBoard={() => setRename(true)}
        onDeleteBoard={() => setConfirmDelete(true)}
      />

      {status === "offline" && (
        <div
          data-testid="offline-banner"
          className="flex items-center justify-center gap-2 py-1.5 text-xs font-medium"
          style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
        >
          <WifiOff size={14} /> You're offline — reconnecting. Changes will sync when you're back.
        </div>
      )}

      <FilterBar />

      <div className="relative min-h-0 flex-1">
        {columns.length === 0 ? <EmptyBoard /> : <Board onOpenCard={openCard} />}
      </div>

      <ActivityFeed open={activity} onClose={() => setActivity(false)} />
      <CommandPalette open={palette} onClose={() => setPalette(false)} onOpenCard={openCard} />
      <MembersDialog open={members} onClose={() => setMembers(false)} />
      <LabelsDialog open={labels} onClose={() => setLabels(false)} />
      {openCardId && <CardModal cardId={openCardId} onClose={closeCard} />}

      <RenameBoardDialog open={rename} onClose={() => setRename(false)} />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this board?"
        danger
        confirmLabel="Delete board"
        message="This permanently deletes the board and all its columns, cards, comments, and pending invites. This cannot be undone."
        onConfirm={async () => {
          if (!canManageBoard(role)) return;
          await useBoard.getState().deleteBoard();
          navigate("/");
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function RenameBoardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const board = useBoard((s) => s.board);
  const renameBoard = useBoard((s) => s.renameBoard);
  const [name, setName] = useState(board?.name ?? "");

  useEffect(() => {
    if (open) setName(board?.name ?? "");
  }, [open, board?.name]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() && name.trim() !== board?.name) renameBoard(name.trim());
    onClose();
  }
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <ModalHeader title="Rename board" onClose={onClose} />
      <form onSubmit={submit} className="p-5">
        <input
          className="field"
          value={name}
          autoFocus
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
