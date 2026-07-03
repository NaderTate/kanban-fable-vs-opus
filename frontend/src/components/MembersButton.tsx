import { useState } from "react";
import { Users, ChevronDown, UserMinus } from "lucide-react";
import { useStore } from "../store.ts";
import { roleAtLeast, type Role, type MemberDTO } from "../types.ts";
import { Modal, IconButton } from "./ui.tsx";
import { Avatar } from "./Avatar.tsx";
import { Menu, MenuItem } from "./Menu.tsx";

const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};
const ASSIGNABLE: Role[] = ["admin", "member", "viewer"];

export function MembersButton() {
  const [open, setOpen] = useState(false);
  const count = useStore((s) => Object.keys(s.data?.members ?? {}).length);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink focus-ring"
        title="Members"
      >
        <Users size={15} /> {count}
      </button>
      {open && <MembersModal onClose={() => setOpen(false)} />}
    </>
  );
}

function MembersModal({ onClose }: { onClose: () => void }) {
  const membersMap = useStore((s) => s.data?.members ?? {});
  const myRole = useStore((s) => s.data?.board.role);
  const me = useStore((s) => s.user);
  const changeRole = useStore((s) => s.changeRole);
  const kickMember = useStore((s) => s.kickMember);
  const canManage = roleAtLeast(myRole, "admin");
  const members = Object.values(membersMap).sort((a, b) => a.createdAt - b.createdAt);

  return (
    <Modal open onClose={onClose} className="max-w-lg p-0">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h3 className="font-display text-lg font-bold text-ink">
          Members <span className="text-ink-3">· {members.length}</span>
        </h3>
        <IconButton label="Close" onClick={onClose}>
          <span className="text-lg">✕</span>
        </IconButton>
      </div>
      <div className="max-h-[60vh] divide-y divide-line overflow-y-auto scroll-thin">
        {members.map((m) => (
          <MemberRow
            key={m.userId}
            member={m}
            isSelf={m.userId === me?.id}
            canManage={canManage}
            onRole={(r) => changeRole(m.userId, r)}
            onKick={() => kickMember(m.userId)}
          />
        ))}
      </div>
    </Modal>
  );
}

function MemberRow({
  member,
  isSelf,
  canManage,
  onRole,
  onKick,
}: {
  member: MemberDTO;
  isSelf: boolean;
  canManage: boolean;
  onRole: (r: Role) => void;
  onKick: () => void;
}) {
  const isOwner = member.role === "owner";
  // Owner is fixed; only non-owners can be managed by admins.
  const manageable = canManage && !isOwner;
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <Avatar id={member.userId} name={member.name} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[14px] font-semibold text-ink">{member.name}</span>
          {isSelf && <span className="text-[11px] font-medium text-ink-3">(you)</span>}
        </div>
        <div className="truncate text-[12.5px] text-ink-3">{member.email}</div>
      </div>

      {manageable ? (
        <Menu
          width={160}
          trigger={({ toggle }) => (
            <button
              onClick={toggle}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] font-semibold text-ink-2 hover:bg-surface-2 focus-ring"
            >
              {ROLE_LABEL[member.role]} <ChevronDown size={13} />
            </button>
          )}
        >
          {ASSIGNABLE.map((r) => (
            <MenuItem key={r} onClick={() => onRole(r)}>
              {ROLE_LABEL[r]}
            </MenuItem>
          ))}
        </Menu>
      ) : (
        <span
          className={`rounded-lg px-2.5 py-1 text-[12px] font-semibold ${
            isOwner ? "bg-brand-500/12 text-brand-600" : "bg-surface-3 text-ink-2"
          }`}
        >
          {ROLE_LABEL[member.role]}
        </span>
      )}

      {manageable && !isSelf && (
        <IconButton label={`Remove ${member.name}`} onClick={onKick}>
          <UserMinus size={16} className="text-ink-3 hover:text-red-500" />
        </IconButton>
      )}
    </div>
  );
}
