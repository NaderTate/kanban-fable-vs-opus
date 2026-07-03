import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronsUpDown, Plus, Check, LayoutGrid } from "lucide-react";
import { useAuth } from "../store/auth.ts";
import { useBoard } from "../store/board.ts";
import { Menu, MenuItem } from "./Menu.tsx";
import { CreateBoardDialog } from "./CreateBoardDialog.tsx";
import { RoleBadge } from "./RoleBadge.tsx";

export function BoardSwitcher() {
  const boards = useAuth((s) => s.boards);
  const board = useBoard((s) => s.board);
  const role = useBoard((s) => s.role);
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  return (
    <>
      <Menu
        align="left"
        width={280}
        trigger={
          <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-3">
            <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: "var(--color-surface-3)" }}>
              <LayoutGrid size={15} className="text-primary" />
            </span>
            <span className="max-w-[180px] truncate text-sm font-semibold">{board?.name ?? "Board"}</span>
            <ChevronsUpDown size={15} className="text-faint" />
          </button>
        }
      >
        {(close) => (
          <>
            <div className="px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-faint">
              Your boards
            </div>
            <div className="max-h-72 overflow-y-auto">
              {boards.map((b) => (
                <MenuItem
                  key={b.id}
                  onClick={() => {
                    close();
                    if (b.id !== board?.id) navigate(`/board/${b.id}`);
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span className="flex-1 truncate">{b.name}</span>
                    {b.id === board?.id ? (
                      <Check size={15} className="text-primary" />
                    ) : (
                      <RoleBadge role={b.role} />
                    )}
                  </span>
                </MenuItem>
              ))}
            </div>
            <div className="my-1 h-px bg-border" />
            <MenuItem icon={<Plus size={15} />} onClick={() => (close(), setCreating(true))}>
              Create a board
            </MenuItem>
          </>
        )}
      </Menu>
      {board && <RoleBadge role={role} />}
      <CreateBoardDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
