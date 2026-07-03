import { Wifi, WifiOff, Loader2 } from "lucide-react";
import { useStore } from "../store.ts";

export function ConnectionBadge() {
  const conn = useStore((s) => s.conn);
  if (conn === "online") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[12px] font-semibold text-emerald-600"
        title="Connected — realtime sync active"
      >
        <Wifi size={13} strokeWidth={2.5} /> Live
      </span>
    );
  }
  if (conn === "connecting") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-[12px] font-semibold text-amber-600">
        <Loader2 size={13} strokeWidth={2.5} className="animate-spin" /> Connecting…
      </span>
    );
  }
  return (
    <span
      className="inline-flex animate-pulse items-center gap-1.5 rounded-full bg-red-500/12 px-2.5 py-1 text-[12px] font-semibold text-red-600"
      title="Offline — changes will sync when the connection returns"
    >
      <WifiOff size={13} strokeWidth={2.5} /> Offline
    </span>
  );
}
