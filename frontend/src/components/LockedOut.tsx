import { Link } from "react-router-dom";
import { Lock, Ban, Trash2, SearchX } from "lucide-react";
import { Brand } from "./Brand.tsx";

type Reason = "kicked" | "denied" | "deleted" | "notfound";

const CONTENT: Record<Reason, { icon: React.ReactNode; title: string; body: string }> = {
  kicked: {
    icon: <Lock size={24} />,
    title: "You've been removed from this board",
    body: "An admin removed your access. Anything you had open here is now locked.",
  },
  denied: {
    icon: <Ban size={24} />,
    title: "You don't have access to this board",
    body: "You're not a member of this board. Ask an admin to invite you.",
  },
  deleted: {
    icon: <Trash2 size={24} />,
    title: "This board was deleted",
    body: "The owner deleted this board. It and its cards are gone.",
  },
  notfound: {
    icon: <SearchX size={24} />,
    title: "Board not found",
    body: "This board doesn't exist, or the link is incorrect.",
  },
};

export function LockedOut({ reason }: { reason: Reason }) {
  const c = CONTENT[reason];
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-ink px-4 text-center">
      <Brand size={30} />
      <div className="panel max-w-md px-8 py-10" style={{ boxShadow: "var(--shadow-pop)" }}>
        <div
          className="mx-auto grid h-14 w-14 place-items-center rounded-2xl"
          style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
        >
          {c.icon}
        </div>
        <h1 className="font-display mt-5 text-xl font-bold tracking-tight">{c.title}</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm text-muted">{c.body}</p>
        <Link to="/" className="btn btn-primary mt-6">
          Back to your boards
        </Link>
      </div>
    </div>
  );
}
