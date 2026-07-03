import { useState, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { useStore } from "../store.ts";
import { Button } from "./ui.tsx";

export function AddColumn() {
  const createColumn = useStore((s) => s.createColumn);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  function submit() {
    const n = name.trim();
    if (n) createColumn(n);
    setName("");
    setAdding(false);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") submit();
    if (e.key === "Escape") {
      setAdding(false);
      setName("");
    }
  }

  if (!adding) {
    return (
      <button
        onClick={() => setAdding(true)}
        className="flex w-[300px] shrink-0 items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-2/40 px-4 py-3 text-[13.5px] font-medium text-ink-3 transition-colors hover:border-brand-400 hover:bg-surface-2 hover:text-ink focus-ring"
      >
        <Plus size={17} /> Add a column
      </button>
    );
  }

  return (
    <div className="w-[300px] shrink-0 rounded-2xl border border-line bg-surface p-2.5 shadow-card">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => {
          if (!name.trim()) setAdding(false);
        }}
        placeholder="Column name…"
        className="h-9 w-full rounded-lg border border-brand-400 bg-surface px-2.5 text-sm font-semibold text-ink focus-ring"
      />
      <div className="mt-2 flex items-center gap-1.5">
        <Button size="sm" onClick={submit}>
          Add column
        </Button>
        <Button size="sm" variant="ghost" onClick={() => (setAdding(false), setName(""))}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
