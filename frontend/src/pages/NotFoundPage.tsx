import { Link } from "react-router-dom";
import { Brand } from "../components/Brand.tsx";

export function NotFoundPage() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-ink px-4 text-center">
      <Brand size={34} />
      <div>
        <div className="font-display text-6xl font-bold tracking-tight text-surface-3">404</div>
        <h1 className="mt-2 text-xl font-semibold">This page wandered off</h1>
        <p className="mt-1 text-sm text-muted">
          The link may be broken or the board no longer exists.
        </p>
      </div>
      <Link to="/" className="btn btn-primary">
        Back to your boards
      </Link>
    </div>
  );
}
