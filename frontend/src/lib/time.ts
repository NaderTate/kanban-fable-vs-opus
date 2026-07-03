import { formatDistanceToNowStrict, format, isToday, isTomorrow, isYesterday } from "date-fns";

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 45_000) return "just now";
  return formatDistanceToNowStrict(ts, { addSuffix: true });
}

export function dueLabel(ts: number): string {
  if (isToday(ts)) return "Today";
  if (isTomorrow(ts)) return "Tomorrow";
  if (isYesterday(ts)) return "Yesterday";
  return format(ts, "MMM d");
}

export function isOverdue(ts: number | null): boolean {
  return ts != null && ts < Date.now();
}

/** For <input type="date"> value (local date). */
export function toDateInput(ts: number | null): string {
  if (ts == null) return "";
  const d = new Date(ts);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(ts - off).toISOString().slice(0, 10);
}

/** Parse a date input (yyyy-mm-dd) into an end-of-day local timestamp. */
export function fromDateInput(value: string): number | null {
  if (!value) return null;
  const d = new Date(`${value}T23:59:59`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
