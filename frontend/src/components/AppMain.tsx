import { useEffect, useRef } from "react";
import { useStore } from "../store.ts";
import { writeUrl } from "../App.tsx";
import type { ParsedUrl } from "../lib/url.ts";
import { TopBar } from "./TopBar.tsx";
import { BoardView } from "./BoardView.tsx";
import { CardModal } from "./CardModal.tsx";
import { LoadingBoard, LockedOutState, NoBoardsState } from "./EmptyStates.tsx";

function isEditableTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || node.isContentEditable;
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

  // Apply the initial URL state once boards are known.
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

  // Keep the URL in sync with the active board, open card, and filters.
  useEffect(() => {
    writeUrl(activeBoardId, openCardId);
  }, [activeBoardId, openCardId, filter]);

  // Global keyboard: undo / redo (skipped while typing in a field).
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

  return (
    <div className="flex h-full flex-col bg-canvas">
      <TopBar />
      <main className="min-h-0 flex-1">{body}</main>
      <CardModal />
    </div>
  );
}
