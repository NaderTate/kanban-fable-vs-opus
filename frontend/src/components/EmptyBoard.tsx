import { useState, type KeyboardEvent } from "react";
import { Columns3, Plus } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { canMutate } from "../lib/perms.ts";

export function EmptyBoard() {
  const role = useBoard((s) => s.role);
  const createColumn = useBoard((s) => s.createColumn);
  const editable = canMutate(role);
  const [name, setName] = useState("");

  function submit(e?: KeyboardEvent) {
    e?.preventDefault?.();
    if (!name.trim()) return;
    void createColumn(name.trim());
    setName("");
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl"
          style={{ background: "var(--color-surface-3)" }}
        >
          <Columns3 size={28} className="text-primary" />
        </div>
        <h2 className="font-display mt-5 text-xl font-bold tracking-tight">
          {editable ? "Build your board" : "This board is empty"}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
          {editable
            ? "Start with a column like To do, Doing, or Done — then add cards and drag them across as work moves."
            : "There are no columns here yet. You'll see them appear as soon as someone adds one."}
        </p>

        {editable && (
          <div className="mx-auto mt-6 flex max-w-xs items-center gap-2">
            <input
              className="field"
              placeholder="First column name"
              value={name}
              autoFocus
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit(e)}
            />
            <button className="btn btn-primary shrink-0" onClick={() => submit()} disabled={!name.trim()}>
              <Plus size={16} /> Add
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
