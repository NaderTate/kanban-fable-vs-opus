import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, UserPlus, ChevronDown, UserMinus, Crown } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { useAuth } from "../store/auth.ts";
import { canActOnMember, canAdmin } from "../lib/perms.ts";
import type { InviteRole, Member, Role } from "../lib/types.ts";
import { Modal, ModalHeader } from "./Modal.tsx";
import { Avatar } from "./Avatar.tsx";
import { RoleBadge } from "./RoleBadge.tsx";
import { Menu, MenuItem } from "./Menu.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

const INVITE_ROLES: InviteRole[] = ["admin", "member", "viewer"];

export function MembersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const members = useBoard((s) => s.members);
  const presence = useBoard((s) => s.presence);
  const myRole = useBoard((s) => s.role);
  const meId = useAuth((s) => s.user?.id);
  const invite = useBoard((s) => s.invite);
  const changeRole = useBoard((s) => s.changeRole);
  const removeMember = useBoard((s) => s.removeMember);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("member");
  const [busy, setBusy] = useState(false);
  const [kicking, setKicking] = useState<Member | null>(null);
  const admin = canAdmin(myRole);

  async function submitInvite(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const res = await invite(email.trim(), role);
      if (res.alreadyMember) toast.info("That person is already a member.");
      else if (res.emailSent === false)
        toast.warning("Invitation created, but the email couldn't be sent.");
      else toast.success(`Invitation sent to ${email.trim()}.`);
      setEmail("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send invite");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="md" labelledBy="members-title">
      <ModalHeader title="Members" id="members-title" onClose={onClose} />
      <div className="p-5">
        {admin && (
          <form onSubmit={submitInvite} className="mb-5">
            <label className="mb-1.5 block text-xs font-medium text-muted">Invite by email</label>
            <div className="flex flex-wrap gap-2">
              <input
                className="field min-w-[180px] flex-1"
                type="email"
                placeholder="teammate@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Menu
                align="right"
                width={160}
                trigger={
                  <button type="button" className="btn btn-secondary min-w-[110px] justify-between">
                    <span className="capitalize">{role}</span>
                    <ChevronDown size={15} />
                  </button>
                }
              >
                {(close) => (
                  <>
                    {INVITE_ROLES.map((r) => (
                      <MenuItem key={r} onClick={() => (setRole(r), close())}>
                        <span className="capitalize">{r}</span>
                      </MenuItem>
                    ))}
                  </>
                )}
              </Menu>
              <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                Invite
              </button>
            </div>
          </form>
        )}

        <div className="max-h-[50vh] space-y-1 overflow-y-auto">
          {members.map((m) => {
            const online = presence.includes(m.userId);
            const actionable = admin && m.userId !== meId && canActOnMember(myRole, m.role);
            return (
              <div key={m.userId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/50">
                <Avatar id={m.userId} name={m.name} size={34} online={online} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    <span className="truncate">{m.name}</span>
                    {m.userId === meId && <span className="text-xs text-faint">(you)</span>}
                    {m.role === "owner" && <Crown size={13} className="text-primary" />}
                  </div>
                  <div className="truncate text-xs text-faint">{m.email}</div>
                </div>

                {actionable ? (
                  <RoleControl current={m.role} onChange={(r) => changeRole(m.userId, r)} />
                ) : (
                  <RoleBadge role={m.role} />
                )}

                {actionable && (
                  <button
                    className="btn-icon h-8 w-8 text-faint hover:text-danger"
                    onClick={() => setKicking(m)}
                    aria-label={`Remove ${m.name}`}
                    title="Remove from board"
                  >
                    <UserMinus size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        open={!!kicking}
        title="Remove member?"
        danger
        confirmLabel="Remove"
        message={
          <>
            <strong className="text-text">{kicking?.name}</strong> will lose access to this board
            immediately.
          </>
        }
        onConfirm={async () => {
          if (kicking) await removeMember(kicking.userId);
        }}
        onClose={() => setKicking(null)}
      />
    </Modal>
  );
}

function RoleControl({ current, onChange }: { current: Role; onChange: (r: Role) => void }) {
  const roles: Role[] = ["admin", "member", "viewer"];
  return (
    <Menu
      align="right"
      width={150}
      trigger={
        <button className="btn btn-secondary h-8 gap-1 px-2.5 py-1 text-xs capitalize">
          {current} <ChevronDown size={13} />
        </button>
      }
    >
      {(close) => (
        <>
          {roles.map((r) => (
            <MenuItem key={r} onClick={() => (onChange(r), close())}>
              <span className="flex items-center justify-between capitalize">
                {r}
                {r === current && <span className="text-primary">•</span>}
              </span>
            </MenuItem>
          ))}
        </>
      )}
    </Menu>
  );
}
