import { useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { useStore } from "../store.ts";
import { writeUrl } from "../App.tsx";
import type { ParsedUrl } from "../lib/url.ts";
import { TopBar } from "./TopBar.tsx";
import { BoardView } from "./BoardView.tsx";
import { CardModal } from "./CardModal.tsx";
import { FilterBar } from "./FilterBar.tsx";
import { CommandPalette } from "./CommandPalette.tsx";
import { LabelManager, LabelsButton } from "./LabelManager.tsx";
import { InviteButton } from "./InviteButton.tsx";
import { MembersButton } from "./MembersButton.tsx";
import { ActivityButton } from "./ActivityDrawer.tsx";
import { LoadingBoard, LockedOutState, NoBoardsState } from "./EmptyStates.tsx";

function isEditableTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || node.isContentEditable;
}

function SearchButton() {
  return (
    <button
      onClick={() => window.dispatchEvent(new CustomEvent("kanban:open-palette"))}
      className="hidden h-8 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-2 focus-ring sm:inline-flex"
      title="Command palette"
    >
      <Search size={15} />
      <span className="hidden md:inline">Search…</span>
      <kbd className="rounded bg-surface-3 px-1 text-[10.5px] font-semibold">⌘K</kbd>
    </button>
  );
}

function BoardActions() {
  return (
    <div className="flex items-center gap-1.5">
      <SearchButton />
      <LabelsButton />
      <ActivityButton />
      <MembersButton />
      <InviteButton />
    </div>
  );
}

export function AppMain({ initial }: { initial: ParsedUrl }) {
  const boards = useStore((s) => s.boards);
  const boardsReady = useStore((s) => s.boardsReady);
  const activeBoardId = useStore((s) => s.activeBoardId);
  const data = useStore((s) => s.data);
  const boardLoading = useStore((s) => s.boardLoading);
  const lockedOut = useStore((s) => s.lockedOut);
  const openCardId = useStore((s) => s.openCardId);
  const filter = useStore((s) => s.filter);

  const selectBoard = useStore((s) => s.selectBoard);
  const setFilter = useStore((s) => s.setFilter);
  const openCard = useStore((s) => s.openCard);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);

  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current || !boardsReady) return;
    initRef.current = true;
    setFilter(initial.filter);
    const last = localStorage.getItem("kanban.lastBoard");
    const target =
      initial.board && boards.some((b) => b.id === initial.board)
        ? initial.board
        : last && boards.some((b) => b.id === last)
          ? last
          : boards[0]?.id;
    if (target) {
      void selectBoard(target).then(() => {
        if (initial.card) openCard(initial.card);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardsReady]);

  useEffect(() => {
    writeUrl(activeBoardId, openCardId);
  }, [activeBoardId, openCardId, filter]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (isEditableTarget(e.target)) return;
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        void undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        void redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  let body: React.ReactNode;
  if (lockedOut) body = <LockedOutState />;
  else if (!boardsReady) body = <LoadingBoard />;
  else if (!activeBoardId) body = <NoBoardsState />;
  else if (boardLoading || !data) body = <LoadingBoard />;
  else body = <BoardView />;

  const showChrome = !!data && !lockedOut;

  return (
    <div className="flex h-full flex-col bg-canvas">
      <TopBar right={showChrome ? <BoardActions /> : undefined} />
      {showChrome && <FilterBar />}
      <main className="min-h-0 flex-1">{body}</main>
      <CardModal />
      <CommandPalette />
      <LabelManager />
    </div>
  );
}
