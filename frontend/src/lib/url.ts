import type { FilterState } from "../store.ts";
import { EMPTY_FILTER } from "../store.ts";

export interface ParsedUrl {
  inviteToken: string | null;
  board: string | null;
  card: string | null;
  filter: FilterState;
}

export function parseUrl(): ParsedUrl {
  const path = location.pathname;
  const inviteMatch = path.match(/^\/invite\/(.+)$/);
  const params = new URLSearchParams(location.search);

  const csv = (key: string): string[] => {
    const v = params.get(key);
    return v ? v.split(",").filter(Boolean) : [];
  };
  const dueRaw = params.get("due");
  const due: FilterState["due"] =
    dueRaw === "overdue" || dueRaw === "has" || dueRaw === "none" ? dueRaw : "any";

  return {
    inviteToken: inviteMatch ? decodeURIComponent(inviteMatch[1]!) : null,
    board: params.get("board"),
    card: params.get("card"),
    filter: {
      labelIds: csv("labels"),
      assignees: csv("assignees"),
      due,
      text: params.get("q") ?? "",
    },
  };
}

export function buildUrl(
  board: string | null,
  card: string | null,
  filter: FilterState
): string {
  const params = new URLSearchParams();
  if (board) params.set("board", board);
  if (card) params.set("card", card);
  if (filter.labelIds.length) params.set("labels", filter.labelIds.join(","));
  if (filter.assignees.length) params.set("assignees", filter.assignees.join(","));
  if (filter.due !== "any") params.set("due", filter.due);
  if (filter.text.trim()) params.set("q", filter.text.trim());
  const qs = params.toString();
  return `/${qs ? `?${qs}` : ""}`;
}

export function filtersEqual(a: FilterState, b: FilterState): boolean {
  return buildUrl(null, null, a) === buildUrl(null, null, b);
}

export { EMPTY_FILTER };
