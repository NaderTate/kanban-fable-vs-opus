import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { Card } from "../lib/types.ts";

export type DueFilter = "" | "overdue" | "has" | "none";

export interface Filters {
  labels: string[];
  assignees: string[];
  due: DueFilter;
  q: string;
}

function parseList(v: string | null): string[] {
  return v ? v.split(",").filter(Boolean) : [];
}

/**
 * Filters live in the URL so copying it into another window reproduces the
 * exact filtered view (R18). AND across categories, OR within a category.
 */
export function useFilters() {
  const [params, setParams] = useSearchParams();

  const filters: Filters = useMemo(
    () => ({
      labels: parseList(params.get("labels")),
      assignees: parseList(params.get("assignees")),
      due: (params.get("due") as DueFilter) || "",
      q: params.get("q") ?? "",
    }),
    [params],
  );

  const setFilters = useCallback(
    (next: Partial<Filters>) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          const apply = (key: string, val: string[] | string) => {
            const str = Array.isArray(val) ? val.join(",") : val;
            if (str) p.set(key, str);
            else p.delete(key);
          };
          if (next.labels !== undefined) apply("labels", next.labels);
          if (next.assignees !== undefined) apply("assignees", next.assignees);
          if (next.due !== undefined) apply("due", next.due);
          if (next.q !== undefined) apply("q", next.q);
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const clear = useCallback(() => {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        ["labels", "assignees", "due", "q"].forEach((k) => p.delete(k));
        return p;
      },
      { replace: true },
    );
  }, [setParams]);

  const active =
    filters.labels.length > 0 ||
    filters.assignees.length > 0 ||
    filters.due !== "" ||
    filters.q.trim() !== "";

  const matches = useCallback(
    (card: Card): boolean => {
      if (filters.labels.length && !filters.labels.some((l) => card.labels.includes(l)))
        return false;
      if (filters.assignees.length && !filters.assignees.some((a) => card.assignees.includes(a)))
        return false;
      if (filters.due === "overdue" && !(card.dueDate != null && card.dueDate < Date.now()))
        return false;
      if (filters.due === "has" && card.dueDate == null) return false;
      if (filters.due === "none" && card.dueDate != null) return false;
      const q = filters.q.trim().toLowerCase();
      if (q && !(card.title.toLowerCase().includes(q) || card.description.toLowerCase().includes(q)))
        return false;
      return true;
    },
    [filters],
  );

  return { filters, setFilters, clear, active, matches };
}
