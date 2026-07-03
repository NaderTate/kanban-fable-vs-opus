import { Search, Tag, Users, CalendarClock, X, Check, ChevronDown } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { useFilters, type DueFilter } from "../hooks/useFilters.ts";
import { Menu } from "./Menu.tsx";
import { Avatar } from "./Avatar.tsx";

const DUE_OPTIONS: { value: DueFilter; label: string }[] = [
  { value: "", label: "Any" },
  { value: "overdue", label: "Overdue" },
  { value: "has", label: "Has due date" },
  { value: "none", label: "No due date" },
];

export function FilterBar() {
  const labels = useBoard((s) => s.labels);
  const members = useBoard((s) => s.members);
  const { filters, setFilters, clear, active } = useFilters();

  function toggle(key: "labels" | "assignees", id: string) {
    const cur = filters[key];
    setFilters({ [key]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-ink/60 px-5 py-2.5">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <input
          className="field h-9 w-52 py-1.5 pl-8 text-sm"
          placeholder="Search cards…"
          value={filters.q}
          onChange={(e) => setFilters({ q: e.target.value })}
        />
        {filters.q && (
          <button
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-faint hover:text-text"
            onClick={() => setFilters({ q: "" })}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Labels */}
      <Menu
        align="left"
        width={220}
        trigger={<FilterChip icon={<Tag size={14} />} label="Labels" count={filters.labels.length} />}
      >
        {() => (
          <div className="max-h-72 overflow-y-auto">
            {labels.length === 0 && <p className="px-2 py-1.5 text-xs text-faint">No labels yet.</p>}
            {labels.map((l) => {
              const on = filters.labels.includes(l.id);
              return (
                <button
                  key={l.id}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-3"
                  onClick={() => toggle("labels", l.id)}
                >
                  <span className="h-3.5 w-3.5 rounded" style={{ background: l.color }} />
                  <span className="flex-1 truncate">{l.name}</span>
                  {on && <Check size={14} className="text-primary" />}
                </button>
              );
            })}
          </div>
        )}
      </Menu>

      {/* Assignees */}
      <Menu
        align="left"
        width={230}
        trigger={<FilterChip icon={<Users size={14} />} label="Assignees" count={filters.assignees.length} />}
      >
        {() => (
          <div className="max-h-72 overflow-y-auto">
            {members.map((m) => {
              const on = filters.assignees.includes(m.userId);
              return (
                <button
                  key={m.userId}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-3"
                  onClick={() => toggle("assignees", m.userId)}
                >
                  <Avatar id={m.userId} name={m.name} size={22} />
                  <span className="flex-1 truncate">{m.name}</span>
                  {on && <Check size={14} className="text-primary" />}
                </button>
              );
            })}
          </div>
        )}
      </Menu>

      {/* Due */}
      <Menu
        align="left"
        width={180}
        trigger={
          <FilterChip
            icon={<CalendarClock size={14} />}
            label={DUE_OPTIONS.find((o) => o.value === filters.due)?.label ?? "Due"}
            highlighted={filters.due !== ""}
          />
        }
      >
        {(close) => (
          <>
            {DUE_OPTIONS.map((o) => (
              <button
                key={o.value}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-surface-3"
                onClick={() => (setFilters({ due: o.value }), close())}
              >
                {o.label}
                {filters.due === o.value && <Check size={14} className="text-primary" />}
              </button>
            ))}
          </>
        )}
      </Menu>

      {active && (
        <button
          className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-faint transition-colors hover:bg-surface-3 hover:text-text"
          onClick={clear}
        >
          <X size={13} /> Clear filters
        </button>
      )}
    </div>
  );
}

function FilterChip({
  icon,
  label,
  count,
  highlighted,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  highlighted?: boolean;
}) {
  const on = (count ?? 0) > 0 || highlighted;
  return (
    <button
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors"
      style={{
        background: on ? "var(--color-primary-soft)" : "var(--color-ink-2)",
        borderColor: on ? "color-mix(in srgb, var(--color-primary) 45%, transparent)" : "var(--color-border)",
        color: on ? "#c3b8fd" : "var(--color-muted)",
      }}
    >
      {icon}
      {label}
      {count ? <span className="font-mono text-xs">{count}</span> : null}
      <ChevronDown size={13} className="opacity-60" />
    </button>
  );
}
