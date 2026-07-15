import { useEffect, useState } from "react";
import { useStore } from "../store.ts";
import { api } from "../lib/api.ts";
import type { ActivityDTO } from "../types.ts";
import { activityText } from "../lib/activityText.ts";
import { relativeTime, fullTime } from "../lib/time.ts";
import { Avatar } from "./Avatar.tsx";
import { Badge } from "./ui.tsx";

export function CardHistory({ cardId }: { cardId: string }) {
  const boardId = useStore((s) => s.activeBoardId);
  const liveActivity = useStore((s) => s.data?.activity ?? []);
  const [fetched, setFetched] = useState<ActivityDTO[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (boardId) {
      api
        .cardActivity(boardId, cardId)
        .then((r) => {
          if (!cancelled) setFetched(r.activity);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [boardId, cardId]);

  // Merge fetched history with any live board-activity entries for this card.
  const byId = new Map<number, ActivityDTO>();
  for (const a of fetched) byId.set(a.id, a);
  for (const a of liveActivity) if (a.cardId === cardId) byId.set(a.id, a);
  const entries = Array.from(byId.values()).sort((a, b) => b.id - a.id);

  if (entries.length === 0) {
    return <p className="py-6 text-center text-[13px] text-ink-3">No history yet for this card.</p>;
  }

  return (
    <ol className="space-y-3">
      {entries.map((a) => (
        <li key={a.id} className="flex gap-3">
          <Avatar id={a.actorId} name={a.actorName} size={26} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-snug text-ink">
              <span className="font-semibold">{a.actorName}</span>{" "}
              <span className="text-ink-2">{activityText(a)}</span>
              {a.kind !== "normal" && (
                <Badge className="ml-1.5 bg-brand-500/12 text-brand-600">{a.kind}</Badge>
              )}
            </p>
            <p className="text-[11.5px] text-ink-3" title={fullTime(a.createdAt)}>
              {relativeTime(a.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
