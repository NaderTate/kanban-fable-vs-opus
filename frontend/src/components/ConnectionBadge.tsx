import { useBoard } from "../store/board.ts";

export function ConnectionBadge() {
  const status = useBoard((s) => s.status);
  const config = {
    online: { color: "var(--color-success)", label: "Live", pulse: true },
    connecting: { color: "var(--color-warning)", label: "Connecting", pulse: false },
    offline: { color: "var(--color-danger)", label: "Offline", pulse: false },
  }[status];

  return (
    <span
      data-testid="conn-status"
      data-status={status}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{
        background: "var(--color-surface-3)",
        color: status === "online" ? "var(--color-muted)" : config.color,
      }}
      title={`Realtime connection: ${config.label}`}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{
          background: config.color,
          animation: config.pulse ? "presence-pulse 2.4s ease-out infinite" : undefined,
        }}
      />
      <span className="hidden sm:inline">{config.label}</span>
    </span>
  );
}
