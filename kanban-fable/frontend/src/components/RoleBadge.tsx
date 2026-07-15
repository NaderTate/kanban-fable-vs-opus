import type { Role } from "../lib/types.ts";

const STYLES: Record<Role, { bg: string; color: string; label: string }> = {
  owner: { bg: "color-mix(in srgb, var(--color-primary) 18%, transparent)", color: "#b9aefc", label: "Owner" },
  admin: { bg: "color-mix(in srgb, #3B82F6 16%, transparent)", color: "#93c5fd", label: "Admin" },
  member: { bg: "var(--color-surface-3)", color: "var(--color-muted)", label: "Member" },
  viewer: { bg: "var(--color-surface-3)", color: "var(--color-faint)", label: "Viewer" },
};

export function RoleBadge({ role }: { role: Role }) {
  const s = STYLES[role];
  return (
    <span
      className="chip font-mono text-[10px] uppercase tracking-wide"
      style={{ background: s.bg, color: s.color }}
    >
      {s.label}
    </span>
  );
}
