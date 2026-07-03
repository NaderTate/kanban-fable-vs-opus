import { useEffect, useState } from "react";
import { Tag, Trash2, Plus, X, Pencil } from "lucide-react";
import { useStore } from "../store.ts";
import { roleAtLeast, type LabelDTO } from "../types.ts";
import { Modal, IconButton, Button, Input } from "./ui.tsx";

const PALETTE = [
  "#6d5cf0",
  "#e0447a",
  "#2fa4a4",
  "#e08a2f",
  "#3b82c4",
  "#8b45c9",
  "#2f9e5e",
  "#c9463b",
  "#d17ba0",
  "#c99a2f",
];

export function LabelManager() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("kanban:manage-labels", onOpen);
    return () => window.removeEventListener("kanban:manage-labels", onOpen);
  }, []);
  if (!open) return null;
  return <LabelModal onClose={() => setOpen(false)} />;
}

export function LabelsButton() {
  const role = useStore((s) => s.data?.board.role);
  if (!roleAtLeast(role, "admin")) return null;
  return (
    <IconButton
      label="Manage labels"
      className="border border-line bg-surface"
      onClick={() => window.dispatchEvent(new CustomEvent("kanban:manage-labels"))}
    >
      <Tag size={16} />
    </IconButton>
  );
}

function LabelModal({ onClose }: { onClose: () => void }) {
  const labelsMap = useStore((s) => s.data?.labels);
  const labels = Object.values(labelsMap ?? {});
  const createLabel = useStore((s) => s.createLabel);
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]!);

  return (
    <Modal open onClose={onClose} className="max-w-md p-0">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h3 className="font-display text-lg font-bold text-ink">Labels</h3>
        <IconButton label="Close" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>

      <div className="max-h-[42vh] space-y-1.5 overflow-y-auto scroll-thin px-5 py-4">
        {labels.length === 0 && (
          <p className="py-4 text-center text-[13px] text-ink-3">No labels yet.</p>
        )}
        {labels.map((l) => (
          <LabelRow key={l.id} label={l} />
        ))}
      </div>

      <div className="border-t border-line px-5 py-4">
        <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-3">
          New label
        </h4>
        <div className="flex items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Label name"
            onKeyDown={(e) => {
              if (e.key === "Enter" && name.trim()) {
                createLabel(name.trim(), color);
                setName("");
              }
            }}
          />
          <Button
            onClick={() => {
              if (name.trim()) {
                createLabel(name.trim(), color);
                setName("");
              }
            }}
          >
            <Plus size={16} /> Add
          </Button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {PALETTE.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`h-6 w-6 rounded-full ring-offset-2 ring-offset-surface transition ${
                color === c ? "ring-2 ring-ink" : ""
              }`}
              style={{ background: c }}
              aria-label={`Choose color ${c}`}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
}

function LabelRow({ label }: { label: LabelDTO }) {
  const updateLabel = useStore((s) => s.updateLabel);
  const deleteLabel = useStore((s) => s.deleteLabel);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(label.name);

  return (
    <div className="flex items-center gap-2.5 rounded-lg px-1 py-1">
      <span className="h-4 w-8 shrink-0 rounded" style={{ background: label.color }} />
      {editing ? (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (name.trim() && name.trim() !== label.name) updateLabel(label.id, { name: name.trim() });
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              setName(label.name);
              setEditing(false);
            }
          }}
          className="h-7 flex-1 rounded-md border border-brand-400 bg-surface px-2 text-[13px] text-ink focus-ring"
        />
      ) : (
        <span className="flex-1 truncate text-[13.5px] font-medium text-ink">{label.name}</span>
      )}
      <IconButton label="Rename label" className="h-7 w-7" onClick={() => setEditing(true)}>
        <Pencil size={14} />
      </IconButton>
      <IconButton label="Delete label" className="h-7 w-7" onClick={() => deleteLabel(label.id)}>
        <Trash2 size={14} className="text-ink-3 hover:text-red-500" />
      </IconButton>
    </div>
  );
}
