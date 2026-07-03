import { useState, type KeyboardEvent } from "react";
import { Plus, X } from "lucide-react";
import { useBoard } from "../store/board.ts";

export function AddColumn() {
  const createColumn = useBoard((s) => s.createColumn);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  function submit() {
    const v = name.trim();
    if (!v) return;
    void createColumn(v);
    setName("");
    setOpen(false);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter") submit();
    if (e.key === "Escape") {
      setOpen(false);
      setName("");
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        data-testid="add-column"
        className="flex w-[300px] shrink-0 items-center gap-2 rounded-[14px] border border-dashed border-border-strong/60 px-3.5 py-3 text-sm font-medium text-muted transition-colors hover:border-primary/60 hover:text-text"
        style={{ background: "color-mix(in srgb, var(--color-surface) 40%, transparent)" }}
      >
        <Plus size={17} /> Add column
      </button>
    );
  }

  return (
    <div className="panel w-[300px] shrink-0 p-2.5" style={{ background: "var(--color-surface)" }}>
      <input
        className="field"
        placeholder="Column name"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKey}
        maxLength={60}
      />
      <div className="mt-2 flex items-center gap-2">
        <button className="btn btn-primary px-3 py-1.5 text-xs" onClick={submit}>
          Add column
        </button>
        <button className="btn-icon h-7 w-7" onClick={() => (setOpen(false), setName(""))} aria-label="Cancel">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
