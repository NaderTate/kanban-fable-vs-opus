import { useBoard } from "../store/board.ts";
import { Avatar } from "./Avatar.tsx";

export function PresenceBar() {
  const presence = useBoard((s) => s.presence);
  const members = useBoard((s) => s.members);
  const byId = new Map(members.map((m) => [m.userId, m]));
  const online = presence.map((id) => byId.get(id)).filter(Boolean).slice(0, 6);
  const extra = presence.length - online.length;

  if (online.length === 0) return null;

  return (
    <div className="flex items-center gap-2" title={`${presence.length} online now`}>
      <div className="flex -space-x-2">
        {online.map(
          (m) =>
            m && (
              <div key={m.userId} data-testid="presence-avatar" className="transition-transform hover:-translate-y-0.5">
                <Avatar id={m.userId} name={m.name} size={30} online ring title={`${m.name} · online`} />
              </div>
            ),
        )}
        {extra > 0 && (
          <span
            className="z-10 grid h-[30px] w-[30px] place-items-center rounded-full text-[11px] font-semibold"
            style={{
              background: "var(--color-surface-3)",
              color: "var(--color-muted)",
              boxShadow: "0 0 0 2px var(--color-surface)",
            }}
          >
            +{extra}
          </span>
        )}
      </div>
    </div>
  );
}
