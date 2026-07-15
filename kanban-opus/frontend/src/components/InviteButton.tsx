import { useState } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { useStore } from "../store.ts";
import { api, ApiError } from "../lib/api.ts";
import { roleAtLeast, type Role } from "../types.ts";
import { Button, Input, Label, Modal } from "./ui.tsx";

const ROLE_OPTIONS: { value: Role; label: string; hint: string }[] = [
  { value: "viewer", label: "Viewer", hint: "Read-only access" },
  { value: "member", label: "Member", hint: "Create & edit cards" },
  { value: "admin", label: "Admin", hint: "Invite & manage members" },
];

export function InviteButton() {
  const role = useStore((s) => s.data?.board.role);
  const boardId = useStore((s) => s.activeBoardId);
  const [open, setOpen] = useState(false);
  if (!roleAtLeast(role, "admin")) return null;

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <UserPlus size={15} /> Invite
      </Button>
      {open && boardId && <InviteModal boardId={boardId} onClose={() => setOpen(false)} />}
    </>
  );
}

function InviteModal({ boardId, onClose }: { boardId: string; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy || !email.trim()) return;
    setBusy(true);
    try {
      const res = (await api.invite(boardId, email.trim(), role)) as {
        alreadyMember?: boolean;
      };
      if (res.alreadyMember) {
        toast(`${email.trim()} is already a member of this board.`);
      } else {
        toast.success(`Invitation sent to ${email.trim()}.`);
      }
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not send invitation");
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} className="max-w-md p-6">
      <h3 className="font-display text-lg font-bold text-ink">Invite to this board</h3>
      <p className="mt-1 text-sm text-ink-2">
        We'll email a single-use link they can use to join.
      </p>
      <div className="mt-5">
        <Label>Email address</Label>
        <Input
          autoFocus
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="teammate@company.com"
        />
      </div>
      <div className="mt-4">
        <Label>Role</Label>
        <div className="grid grid-cols-3 gap-2">
          {ROLE_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => setRole(o.value)}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                role === o.value
                  ? "border-brand-400 bg-brand-500/8 ring-1 ring-brand-400"
                  : "border-line-strong hover:border-line-strong hover:bg-surface-2"
              }`}
            >
              <div className="text-[13px] font-semibold text-ink">{o.label}</div>
              <div className="mt-0.5 text-[11px] text-ink-3">{o.hint}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={send} disabled={busy || !email.trim()}>
          {busy ? "Sending…" : "Send invitation"}
        </Button>
      </div>
    </Modal>
  );
}
