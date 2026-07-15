import { useEffect, useState } from "react";
import { Activity, X } from "lucide-react";
import { useStore } from "../store.ts";
import { activityText } from "../lib/activityText.ts";
import { relativeTime, fullTime } from "../lib/time.ts";
import { Avatar } from "./Avatar.tsx";
import { Badge, IconButton } from "./ui.tsx";

export function ActivityButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Activity feed" onClick={() => setOpen(true)} className="border border-line bg-surface">
        <Activity size={16} />
      </IconButton>
      <ActivityDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function ActivityDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const activity = useStore((s) => s.data?.activity ?? []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-ink/30 backdrop-blur-sm transition-opacity ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-[380px] max-w-[90vw] flex-col border-l border-line bg-surface shadow-pop transition-transform duration-200 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!open}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="font-display text-lg font-bold text-ink">Activity</h3>
          <IconButton label="Close" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">
          {activity.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-3">No activity yet.</p>
          ) : (
            <ol className="space-y-3.5">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <Avatar id={a.actorId} name={a.actorName} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-snug text-ink">
                      <span className="font-semibold">{a.actorName}</span>{" "}
                      <span className="text-ink-2">{activityText(a)}</span>
                      {a.kind !== "normal" && (
                        <Badge className="ml-1.5 bg-brand-500/12 text-brand-600">{a.kind}</Badge>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-ink-3" title={fullTime(a.createdAt)}>
                      {relativeTime(a.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </>
  );
}
