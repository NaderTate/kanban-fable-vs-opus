import { useState } from "react";
import { Undo2, Redo2, LogOut, Sun, Moon, ChevronDown } from "lucide-react";
import { useStore } from "../store.ts";
import { roleAtLeast } from "../types.ts";
import { BrandMark } from "./BrandMark.tsx";
import { BoardSwitcher } from "./BoardSwitcher.tsx";
import { Presence } from "./Presence.tsx";
import { ConnectionBadge } from "./ConnectionBadge.tsx";
import { Avatar } from "./Avatar.tsx";
import { IconButton } from "./ui.tsx";
import { Menu, MenuItem, MenuSep } from "./Menu.tsx";
import { applyTheme, getTheme, type Theme } from "../lib/theme.ts";

function UndoRedo() {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.undoStack.length > 0);
  const canRedo = useStore((s) => s.redoStack.length > 0);
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
      <IconButton label="Undo (Ctrl+Z)" onClick={() => undo()} disabled={!canUndo} className="h-7 w-7">
        <Undo2 size={16} />
      </IconButton>
      <IconButton
        label="Redo (Ctrl+Shift+Z)"
        onClick={() => redo()}
        disabled={!canRedo}
        className="h-7 w-7"
      >
        <Redo2 size={16} />
      </IconButton>
    </div>
  );
}

function UserMenu() {
  const user = useStore((s) => s.user)!;
  const logout = useStore((s) => s.logout);
  const [theme, setTheme] = useState<Theme>(getTheme());
  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  }
  return (
    <Menu
      width={220}
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className="flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-1.5 transition-colors hover:bg-surface-3 focus-ring"
        >
          <Avatar id={user.id} name={user.name} size={30} />
          <ChevronDown size={15} className="text-ink-3" />
        </button>
      )}
    >
      <div className="px-2.5 py-1.5">
        <div className="truncate text-[13px] font-semibold text-ink">{user.name}</div>
        <div className="truncate text-[12px] text-ink-3">{user.email}</div>
      </div>
      <MenuSep />
      <MenuItem
        icon={theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        onClick={toggleTheme}
        closeOnClick={false}
      >
        {theme === "dark" ? "Light theme" : "Dark theme"}
      </MenuItem>
      <MenuSep />
      <MenuItem icon={<LogOut size={15} />} onClick={() => logout()}>
        Sign out
      </MenuItem>
    </Menu>
  );
}

interface TopBarProps {
  right?: React.ReactNode;
}

export function TopBar({ right }: TopBarProps) {
  const role = useStore((s) => s.data?.board.role);
  const hasBoard = useStore((s) => !!s.data);
  const canEdit = roleAtLeast(role, "member");

  return (
    <header className="z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-3 backdrop-blur sm:px-4">
      <div className="flex items-center gap-1">
        <BrandMark size={30} />
        <div className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <BoardSwitcher />
      </div>

      <div className="flex flex-1 items-center justify-end gap-2.5">
        {hasBoard && right}
        {hasBoard && <Presence />}
        <ConnectionBadge />
        {hasBoard && canEdit && <UndoRedo />}
        <UserMenu />
      </div>
    </header>
  );
}
