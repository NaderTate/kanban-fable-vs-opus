import { Activity as ActivityIcon, X, Undo2, Redo2 } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { useAuth } from "../store/auth.ts";
import { Avatar } from "./Avatar.tsx";
import { relativeTime } from "../lib/time.ts";

export function ActivityFeed({ open, onClose }: { open: boolean; onClose: () => void }) {
  const activities = useBoard((s) => s.activities);
  const meName = useAuth((s) => s.user?.name);
  const ordered = [...activities].sort((a, b) => b.seq - a.seq);

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-ink-2/50 transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={onClose}
      />
      <aside
        className="fixed right-0 top-0 z-30 flex h-full w-[320px] flex-col border-l border-border bg-surface transition-transform duration-300"
        style={{ transform: open ? "translateX(0)" : "translateX(100%)" }}
        aria-hidden={!open}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ActivityIcon size={16} className="text-primary" /> Activity
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close activity">
            <X size={17} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {ordered.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-faint">No activity yet.</p>
          ) : (
            <ol className="space-y-0.5">
              {ordered.map((a) => (
                <li key={a.id} className="flex gap-2.5 rounded-lg px-2 py-2 hover:bg-surface-2/50">
                  <Avatar id={a.actorId} name={a.actorName} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-snug text-muted">
                      {a.kind !== "normal" && (
                        <span
                          className="mr-1 inline-flex items-center gap-0.5 rounded px-1 font-mono text-[9px] uppercase"
                          style={{ background: "var(--color-primary-soft)", color: "#b9aefc" }}
                        >
                          {a.kind === "undo" ? <Undo2 size={9} /> : <Redo2 size={9} />}
                          {a.kind}
                        </span>
                      )}
                      {a.summary}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-faint">
                      {relativeTime(a.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        {meName && (
          <div className="border-t border-border px-4 py-2.5 text-center font-mono text-[10px] text-faint">
            live · updates as your team works
          </div>
        )}
      </aside>
    </>
  );
}
