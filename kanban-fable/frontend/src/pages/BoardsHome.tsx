import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Users, LayoutGrid } from "lucide-react";
import { useAuth } from "../store/auth.ts";
import { Brand } from "../components/Brand.tsx";
import { UserMenu } from "../components/UserMenu.tsx";
import { RoleBadge } from "../components/RoleBadge.tsx";
import { CreateBoardDialog } from "../components/CreateBoardDialog.tsx";

export function BoardsHome() {
  const boards = useAuth((s) => s.boards);
  const user = useAuth((s) => s.user);
  const [creating, setCreating] = useState(false);

  return (
    <div className="min-h-full bg-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-ink/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Brand />
          <UserMenu />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-faint">
              {user ? `Hi ${user.name.split(" ")[0]}` : "Welcome"}
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight">Your boards</h1>
          </div>
          <button className="btn btn-primary" data-testid="new-board" onClick={() => setCreating(true)}>
            <Plus size={17} /> New board
          </button>
        </div>

        {boards.length === 0 ? (
          <EmptyBoards onCreate={() => setCreating(true)} />
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b) => (
              <Link
                key={b.id}
                to={`/board/${b.id}`}
                className="panel group relative overflow-hidden p-5 transition-all hover:-translate-y-0.5"
                style={{ transitionDuration: "150ms" }}
                onMouseEnter={(e) => (e.currentTarget.style.boxShadow = "var(--shadow-lift)")}
                onMouseLeave={(e) => (e.currentTarget.style.boxShadow = "")}
              >
                <div
                  className="absolute inset-x-0 top-0 h-1 opacity-70"
                  style={{ background: "linear-gradient(90deg, var(--color-primary), var(--color-primary-bright))" }}
                />
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="grid h-10 w-10 place-items-center rounded-xl"
                    style={{ background: "var(--color-surface-3)" }}
                  >
                    <LayoutGrid size={18} className="text-primary" />
                  </div>
                  <RoleBadge role={b.role} />
                </div>
                <h2 className="mt-4 truncate text-base font-semibold group-hover:text-primary">
                  {b.name}
                </h2>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-faint">
                  <Users size={13} />
                  {b.memberCount} {b.memberCount === 1 ? "member" : "members"}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <CreateBoardDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function EmptyBoards({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="panel mt-8 flex flex-col items-center justify-center px-6 py-16 text-center">
      <div
        className="grid h-16 w-16 place-items-center rounded-2xl"
        style={{ background: "var(--color-surface-3)" }}
      >
        <LayoutGrid size={28} className="text-primary" />
      </div>
      <h2 className="font-display mt-5 text-xl font-bold tracking-tight">
        Your first board starts here
      </h2>
      <p className="mt-2 max-w-sm text-sm text-muted">
        Create a board, add columns and cards, then invite your team to plan and move work
        together — live.
      </p>
      <button className="btn btn-primary mt-6" data-testid="new-board" onClick={onCreate}>
        <Plus size={17} /> Create a board
      </button>
    </div>
  );
}
