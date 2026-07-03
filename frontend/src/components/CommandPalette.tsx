import { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import { Search, LayoutGrid, Plus, CreditCard, CornerDownLeft } from "lucide-react";
import { useStore } from "../store.ts";
import { roleAtLeast } from "../types.ts";
import { fuzzyScore } from "../lib/fuzzy.ts";
import { orderedColumns } from "../selectors.ts";

type Page = { kind: "root" } | { kind: "create"; columnId: string; columnName: string };

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<Page>({ kind: "root" });

  const data = useStore((s) => s.data);
  const boards = useStore((s) => s.boards);
  const activeBoardId = useStore((s) => s.activeBoardId);
  const openCard = useStore((s) => s.openCard);
  const selectBoard = useStore((s) => s.selectBoard);
  const createCard = useStore((s) => s.createCard);
  const canCreate = roleAtLeast(data?.board.role, "member");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("kanban:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("kanban:open-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setSearch("");
      setPage({ kind: "root" });
    }
  }, [open]);

  const cards = useMemo(() => {
    if (!data) return [];
    const q = search.trim();
    const list = Object.values(data.cards).map((c) => ({
      card: c,
      score: q ? fuzzyScore(q, c.title) : 0,
    }));
    return list
      .filter((x) => (q ? x.score >= 0 : true))
      .sort((a, b) => (q ? b.score - a.score : a.card.title.localeCompare(b.card.title)))
      .slice(0, 8)
      .map((x) => x.card);
  }, [data, search]);

  const columns = data ? orderedColumns(data) : [];
  const otherBoards = boards.filter((b) => b.id !== activeBoardId);

  function close() {
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/40 p-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <Command
        shouldFilter={false}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            if (page.kind === "create") setPage({ kind: "root" });
            else close();
          }
        }}
        className="w-full max-w-xl animate-scale-in overflow-hidden rounded-2xl border border-line bg-surface shadow-pop"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={17} className="text-ink-3" />
          <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={
              page.kind === "create"
                ? `New card in “${page.columnName}” — type a title…`
                : "Search cards, switch boards, create…"
            }
            className="h-12 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <kbd className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold text-ink-3">
            Esc
          </kbd>
        </div>

        <Command.List className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
          {page.kind === "create" ? (
            <Command.Item
              value="__create__"
              onSelect={() => {
                const t = search.trim();
                if (t) {
                  createCard(page.columnId, t);
                  close();
                }
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13.5px] text-ink data-[selected=true]:bg-brand-500/10"
            >
              <Plus size={16} className="text-brand-500" />
              {search.trim() ? (
                <>
                  Create card <span className="font-semibold">“{search.trim()}”</span>
                </>
              ) : (
                <span className="text-ink-3">Type a title, then press Enter</span>
              )}
              <CornerDownLeft size={14} className="ml-auto text-ink-3" />
            </Command.Item>
          ) : (
            <>
              <Command.Empty className="px-3 py-6 text-center text-[13px] text-ink-3">
                No results.
              </Command.Empty>

              {cards.length > 0 && (
                <Command.Group heading="Cards" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3">
                  {cards.map((c) => (
                    <Command.Item
                      key={c.id}
                      value={`card-${c.id}`}
                      onSelect={() => {
                        openCard(c.id);
                        close();
                      }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-2 data-[selected=true]:bg-surface-3 data-[selected=true]:text-ink"
                    >
                      <CreditCard size={15} className="shrink-0 text-ink-3" />
                      <span className="truncate">{c.title}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {otherBoards.length > 0 && (
                <Command.Group heading="Switch board" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3">
                  {otherBoards.map((b) => (
                    <Command.Item
                      key={b.id}
                      value={`board-${b.id}-${b.name}`}
                      onSelect={() => {
                        selectBoard(b.id);
                        close();
                      }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-2 data-[selected=true]:bg-surface-3 data-[selected=true]:text-ink"
                    >
                      <LayoutGrid size={15} className="shrink-0 text-ink-3" />
                      <span className="truncate">{b.name}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {canCreate && columns.length > 0 && (
                <Command.Group heading="Create card" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3">
                  {columns.map((col) => (
                    <Command.Item
                      key={col.id}
                      value={`create-${col.id}-${col.name}`}
                      onSelect={() =>
                        setPage({ kind: "create", columnId: col.id, columnName: col.name })
                      }
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-2 data-[selected=true]:bg-surface-3 data-[selected=true]:text-ink"
                    >
                      <Plus size={15} className="shrink-0 text-ink-3" />
                      New card in <span className="font-medium text-ink">{col.name}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </>
          )}
        </Command.List>
      </Command>
    </div>
  );
}
