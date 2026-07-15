import { useState } from "react";
import { Plus, Trash2, Check } from "lucide-react";
import { useBoard } from "../store/board.ts";
import type { Label } from "../lib/types.ts";
import { Modal, ModalHeader } from "./Modal.tsx";

const SWATCHES = ["#7C6BF5", "#EC4899", "#F59E0B", "#10B981", "#3B82F6", "#F43F5E", "#06B6D4", "#84CC16"];

export function LabelsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const labels = useBoard((s) => s.labels);
  const createLabel = useBoard((s) => s.createLabel);
  const [name, setName] = useState("");
  const [color, setColor] = useState(SWATCHES[0]!);

  function add() {
    if (!name.trim()) return;
    createLabel(name.trim(), color);
    setName("");
  }

  return (
    <Modal open={open} onClose={onClose} size="md" labelledBy="labels-title">
      <ModalHeader title="Labels" id="labels-title" onClose={onClose} />
      <div className="p-5">
        <div className="mb-5 rounded-xl border border-border bg-ink-2/50 p-3">
          <label className="mb-2 block text-xs font-medium text-muted">New label</label>
          <div className="flex items-center gap-2">
            <input
              className="field"
              placeholder="Label name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <button className="btn btn-primary shrink-0" onClick={add} disabled={!name.trim()}>
              <Plus size={16} /> Add
            </button>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            {SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className="grid h-6 w-6 place-items-center rounded-md transition-transform hover:scale-110"
                style={{ background: c, outline: color === c ? "2px solid var(--color-text)" : "none", outlineOffset: 2 }}
                aria-label={`Color ${c}`}
              >
                {color === c && <Check size={13} className="text-white" />}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          {labels.length === 0 && (
            <p className="py-6 text-center text-sm text-faint">No labels yet. Create one above.</p>
          )}
          {labels.map((l) => (
            <LabelRow key={l.id} label={l} />
          ))}
        </div>
      </div>
    </Modal>
  );
}

function LabelRow({ label }: { label: Label }) {
  const updateLabel = useBoard((s) => s.updateLabel);
  const deleteLabel = useBoard((s) => s.deleteLabel);
  const [name, setName] = useState(label.name);
  return (
    <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-surface-2/50">
      <input
        type="color"
        value={label.color}
        onChange={(e) => updateLabel(label.id, name, e.target.value)}
        className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-border bg-transparent"
        aria-label="Label color"
      />
      <input
        className="field flex-1 py-1.5"
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name !== label.name && updateLabel(label.id, name.trim(), label.color)}
      />
      <span
        className="chip shrink-0"
        style={{
          background: `color-mix(in srgb, ${label.color} 20%, transparent)`,
          color: label.color,
        }}
      >
        {label.name}
      </span>
      <button
        className="btn-icon h-8 w-8 text-faint hover:text-danger"
        onClick={() => deleteLabel(label.id)}
        aria-label="Delete label"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}
