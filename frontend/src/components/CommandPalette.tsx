import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import { Search, CreditCard, LayoutGrid, Plus, CornerDownLeft } from "lucide-react";
import { useBoard } from "../store/board.ts";
import { useAuth } from "../store/auth.ts";
import { canMutate } from "../lib/perms.ts";
import { sortByPos } from "../lib/order.ts";

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenCard: (id: string) => void;
}

export function CommandPalette({ open, onClose, onOpenCard }: Props) {
  const cards = useBoard((s) => s.cards);
  const columns = useBoard((s) => s.columns);
  const role = useBoard((s) => s.role);
  const boardId = useBoard((s) => s.boardId);
  const createCard = useBoard((s) => s.createCard);
  const boards = useAuth((s) => s.boards);
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [createCol, setCreateCol] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setCreateCol(null);
    }
  }, [open]);

  if (!open) return null;
  const editable = canMutate(role);
  const sortedCols = sortByPos(columns);

  async function doCreate() {
    if (!createCol || !search.trim()) return;
    const id = await createCard(createCol.id, search.trim());
    onClose();
    if (id) onOpenCard(id);
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]">
      <div className="animate-fade-in absolute inset-0 bg-ink-2/70 backdrop-blur-sm" onClick={onClose} />
      <Command
        shouldFilter={!createCol}
        loop
        className="panel animate-pop-in relative z-10 w-full max-w-xl overflow-hidden"
        style={{ boxShadow: "var(--shadow-pop)", background: "var(--color-surface-2)" }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            if (createCol) setCreateCol(null);
            else onClose();
          }
          if (e.key === "Enter" && createCol) {
            e.preventDefault();
            void doCreate();
          }
        }}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          {createCol ? <Plus size={17} className="text-primary" /> : <Search size={17} className="text-faint" />}
          <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={createCol ? `New card title in "${createCol.name}"…` : "Search cards, switch board, create…"}
            className="w-full bg-transparent py-3.5 text-sm text-text outline-none placeholder:text-faint"
          />
          {createCol && (
            <span className="flex items-center gap-1 font-mono text-[10px] text-faint">
              <CornerDownLeft size={12} /> create
            </span>
          )}
        </div>

        <Command.List className="max-h-[54vh] overflow-y-auto p-2">
          {!createCol && (
            <>
              <Command.Empty className="py-8 text-center text-sm text-faint">
                No matches found.
              </Command.Empty>

              <Command.Group heading="Cards" className="cmdk-group">
                {cards.map((c) => {
                  const col = columns.find((x) => x.id === c.columnId);
                  return (
                    <Command.Item
                      key={c.id}
                      value={`card ${c.title} ${col?.name ?? ""}`}
                      onSelect={() => {
                        onOpenCard(c.id);
                        onClose();
                      }}
                      className="cmdk-item"
                    >
                      <CreditCard size={15} className="text-faint" />
                      <span className="flex-1 truncate">{c.title}</span>
                      <span className="text-xs text-faint">{col?.name}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>

              {boards.filter((b) => b.id !== boardId).length > 0 && (
                <Command.Group heading="Switch board" className="cmdk-group">
                  {boards
                    .filter((b) => b.id !== boardId)
                    .map((b) => (
                      <Command.Item
                        key={b.id}
                        value={`board ${b.name}`}
                        onSelect={() => {
                          navigate(`/board/${b.id}`);
                          onClose();
                        }}
                        className="cmdk-item"
                      >
                        <LayoutGrid size={15} className="text-faint" />
                        <span className="flex-1 truncate">{b.name}</span>
                      </Command.Item>
                    ))}
                </Command.Group>
              )}

              {editable && sortedCols.length > 0 && (
                <Command.Group heading="Create a card" className="cmdk-group">
                  {sortedCols.map((col) => (
                    <Command.Item
                      key={col.id}
                      value={`create card ${col.name}`}
                      onSelect={() => {
                        setCreateCol({ id: col.id, name: col.name });
                        setSearch("");
                      }}
                      className="cmdk-item"
                    >
                      <Plus size={15} className="text-faint" />
                      <span className="flex-1 truncate">
                        New card in <span className="text-text">{col.name}</span>
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </>
          )}

          {createCol && (
            <div className="px-2 py-3 text-sm text-faint">
              Press <span className="kbd">↵</span> to create, <span className="kbd">Esc</span> to go back.
            </div>
          )}
        </Command.List>
      </Command>
    </div>,
    document.body,
  );
}
