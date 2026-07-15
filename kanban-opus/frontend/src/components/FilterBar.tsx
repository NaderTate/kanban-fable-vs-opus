import { Search, Tag, Users, CalendarClock, X, Check } from "lucide-react";
import { useStore, EMPTY_FILTER, type FilterState } from "../store.ts";
import { filterActive } from "../selectors.ts";
import { Menu, MenuItem, MenuLabel } from "./Menu.tsx";
import { Avatar } from "./Avatar.tsx";

const DUE_OPTIONS: { value: FilterState["due"]; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "overdue", label: "Overdue" },
  { value: "has", label: "Has due date" },
  { value: "none", label: "No due date" },
];

export function FilterBar() {
  const filter = useStore((s) => s.filter);
  const setFilter = useStore((s) => s.setFilter);
  // Select the stable maps; derive arrays in render to avoid new refs per call.
  const labelsMap = useStore((s) => s.data?.labels);
  const membersMap = useStore((s) => s.data?.members);
  const labels = Object.values(labelsMap ?? {});
  const members = Object.values(membersMap ?? {});
  const active = filterActive(filter);

  function toggleLabel(id: string) {
    setFilter({
      labelIds: filter.labelIds.includes(id)
        ? filter.labelIds.filter((x) => x !== id)
        : [...filter.labelIds, id],
    });
  }
  function toggleAssignee(id: string) {
    setFilter({
      assignees: filter.assignees.includes(id)
        ? filter.assignees.filter((x) => x !== id)
        : [...filter.assignees, id],
    });
  }

  return (
    <div className="z-20 flex flex-wrap items-center gap-2 border-b border-line bg-surface/60 px-3 py-2 backdrop-blur sm:px-6">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          value={filter.text}
          onChange={(e) => setFilter({ text: e.target.value })}
          placeholder="Search cards…"
          className="h-8 w-52 rounded-lg border border-line-strong bg-surface pl-8 pr-3 text-[13px] text-ink placeholder:text-ink-3 focus:border-brand-400 focus-ring"
        />
      </div>

      <FilterChip
        icon={<Tag size={14} />}
        label="Labels"
        count={filter.labelIds.length}
      >
        <MenuLabel>Filter by label</MenuLabel>
        {labels.length === 0 && (
          <div className="px-2.5 py-1.5 text-[12.5px] text-ink-3">No labels yet</div>
        )}
        {labels.map((l) => (
          <MenuItem
            key={l.id}
            closeOnClick={false}
            onClick={() => toggleLabel(l.id)}
            icon={<span className="h-3 w-3 rounded-full" style={{ background: l.color }} />}
          >
            <span className="flex items-center justify-between">
              {l.name}
              {filter.labelIds.includes(l.id) && <Check size={14} className="text-brand-500" />}
            </span>
          </MenuItem>
        ))}
      </FilterChip>

      <FilterChip icon={<Users size={14} />} label="Assignees" count={filter.assignees.length}>
        <MenuLabel>Filter by assignee</MenuLabel>
        {members.map((m) => (
          <MenuItem
            key={m.userId}
            closeOnClick={false}
            onClick={() => toggleAssignee(m.userId)}
            icon={<Avatar id={m.userId} name={m.name} size={20} />}
          >
            <span className="flex items-center justify-between">
              {m.name}
              {filter.assignees.includes(m.userId) && (
                <Check size={14} className="text-brand-500" />
              )}
            </span>
          </MenuItem>
        ))}
      </FilterChip>

      <FilterChip
        icon={<CalendarClock size={14} />}
        label="Due"
        count={filter.due !== "any" ? 1 : 0}
      >
        <MenuLabel>Filter by due date</MenuLabel>
        {DUE_OPTIONS.map((o) => (
          <MenuItem
            key={o.value}
            closeOnClick={false}
            onClick={() => setFilter({ due: o.value })}
            icon={
              filter.due === o.value ? (
                <Check size={14} className="text-brand-500" />
              ) : (
                <span className="w-3.5" />
              )
            }
          >
            {o.label}
          </MenuItem>
        ))}
      </FilterChip>

      {active && (
        <button
          onClick={() => setFilter({ ...EMPTY_FILTER })}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] font-medium text-ink-3 hover:text-red-500 focus-ring"
        >
          <X size={14} /> Clear
        </button>
      )}
    </div>
  );
}

function FilterChip({
  icon,
  label,
  count,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <Menu
      align="left"
      width={220}
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors focus-ring ${
            count > 0 || open
              ? "border-brand-400 bg-brand-500/8 text-ink"
              : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2"
          }`}
        >
          {icon}
          {label}
          {count > 0 && (
            <span className="rounded-full bg-brand-500 px-1.5 text-[10.5px] font-bold text-white">
              {count}
            </span>
          )}
        </button>
      )}
    >
      {children}
    </Menu>
  );
}
