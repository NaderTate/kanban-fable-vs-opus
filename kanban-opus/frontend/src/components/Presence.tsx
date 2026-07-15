import { useStore } from "../store.ts";
import { Avatar } from "./Avatar.tsx";

export function Presence() {
  const presence = useStore((s) => s.data?.presence ?? []);
  const me = useStore((s) => s.user);
  if (presence.length === 0) return null;

  // Show self first, then others.
  const ordered = [...presence].sort((a, b) =>
    a.id === me?.id ? -1 : b.id === me?.id ? 1 : 0
  );
  const shown = ordered.slice(0, 6);
  const extra = ordered.length - shown.length;

  return (
    <div className="flex items-center gap-2" title={`${presence.length} online now`}>
      <div className="flex -space-x-2">
        {shown.map((u) => (
          <div key={u.id} className="relative">
            <Avatar id={u.id} name={u.name} size={30} ring />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-500" />
          </div>
        ))}
        {extra > 0 && (
          <span className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-ink-2 ring-2 ring-surface">
            +{extra}
          </span>
        )}
      </div>
    </div>
  );
}
