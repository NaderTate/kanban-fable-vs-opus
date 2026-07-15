import { useState } from "react";
import { Columns3, LayoutGrid, Lock, Plus } from "lucide-react";
import { useStore } from "../store.ts";
import { AddColumn } from "./AddColumn.tsx";
import { Button } from "./ui.tsx";
import { BrandMark } from "./BrandMark.tsx";

export function BoardEmptyState({ canEdit }: { canEdit: boolean }) {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-500">
          <Columns3 size={30} strokeWidth={2} />
        </div>
        <h2 className="font-display text-xl font-bold text-ink">This board is empty</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-2">
          {canEdit
            ? "Columns are the stages of your workflow. Add your first one to start dropping in cards."
            : "No columns have been created yet. You'll see them here as soon as a teammate adds one."}
        </p>
        {canEdit && (
          <div className="mt-6 flex justify-center">
            <AddColumn />
          </div>
        )}
      </div>
    </div>
  );
}

export function NoBoardsState() {
  const createBoard = useStore((s) => s.createBoard);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    await createBoard(n);
    setBusy(false);
  }

  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-500">
          <LayoutGrid size={30} strokeWidth={2} />
        </div>
        <h2 className="font-display text-2xl font-bold text-ink">Create your first board</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-2">
          Boards hold your columns, cards, and teammates. Name your first one to get going.
        </p>
        <div className="mx-auto mt-6 flex max-w-sm items-center gap-2">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
            placeholder="e.g. Product Roadmap"
            className="h-11 flex-1 rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand-400 focus-ring"
          />
          <Button onClick={create} disabled={busy} className="h-11">
            <Plus size={17} /> Create
          </Button>
        </div>
      </div>
    </div>
  );
}

export function LockedOutState() {
  const refreshBoards = useStore((s) => s.refreshBoards);
  const selectNone = useStore((s) => s.openCard);
  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
          <Lock size={28} strokeWidth={2} />
        </div>
        <h2 className="font-display text-xl font-bold text-ink">You don't have access</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-2">
          You're not a member of this board, or your access was removed. Ask an admin to invite
          you back.
        </p>
        <div className="mt-6">
          <Button
            variant="secondary"
            onClick={() => {
              selectNone(null);
              refreshBoards();
            }}
          >
            Back to my boards
          </Button>
        </div>
      </div>
    </div>
  );
}

export function LoadingBoard() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-ink-3">
        <BrandMark size={40} />
        <span className="text-sm">Loading board…</span>
      </div>
    </div>
  );
}
