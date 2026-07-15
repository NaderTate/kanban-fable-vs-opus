import { Link } from "react-router-dom";
import {
  Undo2,
  Redo2,
  Users,
  Activity as ActivityIcon,
  Search,
  MoreHorizontal,
  Tag,
  Pencil,
  Trash2,
} from "lucide-react";
import { useBoard } from "../store/board.ts";
import { canAdmin, canManageBoard } from "../lib/perms.ts";
import { Brand } from "./Brand.tsx";
import { BoardSwitcher } from "./BoardSwitcher.tsx";
import { PresenceBar } from "./PresenceBar.tsx";
import { ConnectionBadge } from "./ConnectionBadge.tsx";
import { UserMenu } from "./UserMenu.tsx";
import { Menu, MenuItem } from "./Menu.tsx";

interface TopBarProps {
  onOpenMembers: () => void;
  onOpenLabels: () => void;
  onToggleActivity: () => void;
  onOpenPalette: () => void;
  onRenameBoard: () => void;
  onDeleteBoard: () => void;
}

export function TopBar(props: TopBarProps) {
  const role = useBoard((s) => s.role);
  const members = useBoard((s) => s.members);
  const undo = useBoard((s) => s.undo);
  const redo = useBoard((s) => s.redo);
  const canUndo = useBoard((s) => s.undoStack.length > 0);
  const canRedo = useBoard((s) => s.redoStack.length > 0);

  const admin = canAdmin(role);
  const owner = canManageBoard(role);
  const isMac = navigator.platform.includes("Mac");

  return (
    <header className="flex h-14 items-center gap-2 border-b border-border bg-ink/80 px-3 backdrop-blur-md sm:px-4">
      <Link to="/" className="hidden shrink-0 sm:block" aria-label="All boards">
        <Brand showText={false} size={28} />
      </Link>
      <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
      <BoardSwitcher />

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <div className="hidden md:block">
          <PresenceBar />
        </div>
        <ConnectionBadge />

        <div className="mx-0.5 hidden h-6 w-px bg-border sm:block" />

        <div className="flex items-center">
          <button
            className="btn-icon"
            data-testid="undo-btn"
            onClick={() => void undo()}
            disabled={!canUndo}
            title={`Undo (${isMac ? "⌘" : "Ctrl"}+Z)`}
            aria-label="Undo"
          >
            <Undo2 size={17} />
          </button>
          <button
            className="btn-icon"
            data-testid="redo-btn"
            onClick={() => void redo()}
            disabled={!canRedo}
            title={`Redo (${isMac ? "⌘" : "Ctrl"}+Shift+Z)`}
            aria-label="Redo"
          >
            <Redo2 size={17} />
          </button>
        </div>

        <button
          className="btn-icon"
          onClick={props.onOpenPalette}
          title={`Command palette (${isMac ? "⌘" : "Ctrl"}+K)`}
          aria-label="Command palette"
        >
          <Search size={17} />
        </button>

        <button
          className="relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-muted transition-colors hover:bg-surface-3 hover:text-text"
          onClick={props.onOpenMembers}
          title="Members"
        >
          <Users size={17} />
          <span className="font-mono text-xs">{members.length}</span>
        </button>

        <button className="btn-icon" data-testid="activity-btn" onClick={props.onToggleActivity} title="Activity feed" aria-label="Activity feed">
          <ActivityIcon size={17} />
        </button>

        {(admin || owner) && (
          <Menu
            align="right"
            width={200}
            trigger={
              <button className="btn-icon" aria-label="Board settings">
                <MoreHorizontal size={18} />
              </button>
            }
          >
            {(close) => (
              <>
                {admin && (
                  <MenuItem icon={<Tag size={15} />} onClick={() => (close(), props.onOpenLabels())}>
                    Manage labels
                  </MenuItem>
                )}
                {owner && (
                  <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), props.onRenameBoard())}>
                    Rename board
                  </MenuItem>
                )}
                {owner && (
                  <MenuItem icon={<Trash2 size={15} />} danger onClick={() => (close(), props.onDeleteBoard())}>
                    Delete board
                  </MenuItem>
                )}
              </>
            )}
          </Menu>
        )}

        <div className="mx-0.5 hidden h-6 w-px bg-border sm:block" />
        <UserMenu />
      </div>
    </header>
  );
}
