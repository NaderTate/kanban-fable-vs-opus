import { formatDistanceToNowStrict, format, isPast, isToday, isTomorrow } from "date-fns";

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 45000) return "just now";
  return `${formatDistanceToNowStrict(ts)} ago`;
}

export function fullTime(ts: number): string {
  return format(ts, "MMM d, yyyy 'at' h:mm a");
}

export function dueLabel(ts: number): string {
  if (isToday(ts)) return `Today, ${format(ts, "h:mm a")}`;
  if (isTomorrow(ts)) return `Tomorrow, ${format(ts, "h:mm a")}`;
  return format(ts, "MMM d, yyyy");
}

export function isOverdue(ts: number | null): boolean {
  return ts != null && isPast(ts) && !isToday(ts);
}

/** For <input type="datetime-local"> value binding. */
export function toDatetimeLocal(ts: number): string {
  const d = new Date(ts);
  const off = d.getTimezoneOffset();
  const local = new Date(ts - off * 60000);
  return local.toISOString().slice(0, 16);
}
