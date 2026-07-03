import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, ShieldAlert, ArrowRight, Check } from "lucide-react";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../store/auth.ts";
import { Brand } from "../components/Brand.tsx";
import type { User } from "../lib/types.ts";

interface InviteInfo {
  valid: boolean;
  reason?: string | null;
  boardName?: string;
  inviterName?: string;
  email?: string;
  emailHasAccount?: boolean;
}
interface AcceptResult {
  boardId: string;
  alreadyMember: boolean;
  user: User;
  token?: string;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden bg-ink px-4 py-12">
      <div className="aurora" aria-hidden />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex justify-center">
          <Brand size={30} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function InviteAcceptPage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuth((s) => s.user);
  const setSession = useAuth((s) => s.setSession);
  const refreshBoards = useAuth((s) => s.refreshBoards);

  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get<InviteInfo>(`/auth/invitations/${token}`)
      .then((res) => alive && setInfo(res))
      .catch(() => alive && setInfo({ valid: false, reason: "This invitation link is invalid." }));
    return () => {
      alive = false;
    };
  }, [token]);

  async function accept(withAccount: boolean, e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try {
      const payload = withAccount ? { name, password } : {};
      const res = await api.post<AcceptResult>(`/auth/invitations/${token}/accept`, payload);
      if (res.token) await setSession(res.token, res.user);
      else await refreshBoards();
      toast.success(res.alreadyMember ? "You're already a member — jumping in." : "Welcome to the board!");
      navigate(`/board/${res.boardId}`, { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't accept the invitation");
    } finally {
      setBusy(false);
    }
  }

  if (!info) {
    return (
      <Shell>
        <div className="panel flex items-center justify-center gap-3 p-10 text-muted">
          <Loader2 className="animate-spin" size={18} /> Checking your invitation…
        </div>
      </Shell>
    );
  }

  if (!info.valid) {
    return (
      <Shell>
        <div className="panel p-8 text-center" style={{ boxShadow: "var(--shadow-pop)" }}>
          <div
            className="mx-auto grid h-12 w-12 place-items-center rounded-full"
            style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
          >
            <ShieldAlert size={22} />
          </div>
          <h1 className="mt-4 text-xl font-semibold">Invitation unavailable</h1>
          <p className="mx-auto mt-2 max-w-[300px] text-sm text-muted">
            {info.reason ?? "This invitation can no longer be used."}
          </p>
          <Link to="/" className="btn btn-secondary mt-6">
            Go to Fable 5 · Kanban
          </Link>
        </div>
      </Shell>
    );
  }

  const needsAccount = !currentUser && !info.emailHasAccount;
  const needsLogin = !currentUser && info.emailHasAccount;

  return (
    <Shell>
      <div className="panel overflow-hidden" style={{ boxShadow: "var(--shadow-pop)" }}>
        <div className="border-b border-border bg-surface-2/40 px-6 py-5">
          <p className="text-xs font-medium uppercase tracking-wide text-faint">You're invited</p>
          <h1 className="font-display mt-1.5 text-xl font-bold tracking-tight">
            {info.boardName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {info.inviterName ? `${info.inviterName} invited ` : "Invitation for "}
            <span className="text-text">{info.email}</span>
          </p>
        </div>

        <div className="p-6">
          {currentUser && (
            <button className="btn btn-primary w-full py-2.5" onClick={() => accept(false)} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : (
                <>
                  Join board <ArrowRight size={16} />
                </>
              )}
            </button>
          )}

          {needsLogin && (
            <div className="space-y-3 text-center">
              <p className="text-sm text-muted">
                You already have an account for this email. Sign in to join.
              </p>
              <Link
                to="/login"
                state={{ from: `/invite/${token}` }}
                className="btn btn-primary w-full py-2.5"
              >
                Sign in to join <ArrowRight size={16} />
              </Link>
            </div>
          )}

          {needsAccount && (
            <form onSubmit={(e) => accept(true, e)} className="space-y-3.5">
              <p className="text-sm text-muted">Create your account to join the board.</p>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Email</span>
                <input className="field opacity-60" value={info.email} disabled />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Name</span>
                <input
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Password</span>
                <input
                  className="field"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                />
              </label>
              <button type="submit" className="btn btn-primary w-full py-2.5" disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : (
                  <>
                    <Check size={16} /> Create account & join
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}
