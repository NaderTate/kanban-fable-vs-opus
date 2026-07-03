import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useAuth } from "../store/auth.ts";
import { ApiError } from "../lib/api.ts";
import { Modal, ModalHeader } from "./Modal.tsx";

export function CreateBoardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const createBoard = useAuth((s) => s.createBoard);
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const board = await createBoard(name.trim());
      onClose();
      setName("");
      navigate(`/board/${board.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create board");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="sm" labelledBy="create-board-title">
      <ModalHeader title="Create a board" id="create-board-title" onClose={onClose} />
      <form onSubmit={submit} className="p-5">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted">Board name</span>
          <input
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Q3 Roadmap"
            autoFocus
            maxLength={80}
          />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" data-testid="create-board-submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : "Create board"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
