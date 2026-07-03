import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check } from "lucide-react";
import { api, ApiError, setToken } from "../lib/api.ts";
import { useStore } from "../store.ts";
import type { Role } from "../types.ts";
import { Button, Input, Label } from "./ui.tsx";
import { BrandMark } from "./BrandMark.tsx";

interface InviteInfo {
  boardName: string;
  email: string;
  role: Role;
  inviterName: string;
}

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ok"; info: InviteInfo };

const ROLE_LABEL: Record<Role, string> = {
  owner: "owner",
  admin: "admin",
  member: "member",
  viewer: "viewer",
};

export function AcceptInvite({ token }: { token: string }) {
  const user = useStore((s) => s.user);
  const authReady = useStore((s) => s.authReady);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  // sign-up form
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signup" | "login">("signup");

  useEffect(() => {
    let cancelled = false;
    api
      .inviteInfo(token)
      .then((info) => {
        if (!cancelled) setState({ kind: "ok", info });
      })
      .catch((e) => {
        if (!cancelled)
          setState({
            kind: "error",
            message:
              e instanceof ApiError
                ? e.message
                : "This invitation link is invalid or has expired.",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  function goToBoard(boardId: string) {
    location.href = `/?board=${boardId}`;
  }

  async function joinAsCurrentUser() {
    setBusy(true);
    try {
      const { boardId } = await api.acceptInviteAuthed(token);
      goToBoard(boardId);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not accept invitation");
      setBusy(false);
    }
  }

  async function signupAndJoin() {
    setBusy(true);
    try {
      const { token: t, boardId } = await api.acceptInviteSignup(token, name, password);
      setToken(t);
      goToBoard(boardId);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not create account");
      setBusy(false);
    }
  }

  async function loginAndJoin(email: string) {
    setBusy(true);
    try {
      const { token: t } = await api.login(email, password);
      setToken(t);
      const { boardId } = await api.acceptInviteAuthed(token);
      goToBoard(boardId);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not sign in");
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60rem 40rem at 80% -10%, rgba(109,92,240,0.14), transparent 60%)",
        }}
      />
      <div className="relative w-full max-w-[420px] animate-slide-up">
        <div className="mb-6 flex justify-center">
          <BrandMark size={40} withWordmark />
        </div>

        {state.kind === "loading" && (
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-ink-2 shadow-card">
            Checking your invitation…
          </div>
        )}

        {state.kind === "error" && (
          <div className="rounded-2xl border border-line bg-surface p-7 text-center shadow-card">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
              <AlertTriangle size={26} />
            </div>
            <h1 className="font-display text-xl font-bold text-ink">Invitation unavailable</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink-2">{state.message}</p>
            <Button variant="secondary" className="mt-6" onClick={() => (location.href = "/")}>
              Go to Kanban
            </Button>
          </div>
        )}

        {state.kind === "ok" && (
          <div className="rounded-2xl border border-line bg-surface p-7 shadow-card">
            <div className="mb-5 text-center">
              <h1 className="font-display text-xl font-bold text-ink">
                Join {state.info.boardName}
              </h1>
              <p className="mt-1.5 text-sm text-ink-2">
                <span className="font-semibold text-ink">{state.info.inviterName}</span> invited{" "}
                <span className="font-semibold text-ink">{state.info.email}</span> as{" "}
                <span className="font-semibold text-ink">{ROLE_LABEL[state.info.role]}</span>.
              </p>
            </div>

            {!authReady ? (
              <p className="text-center text-sm text-ink-3">Loading…</p>
            ) : user ? (
              <div>
                {user.email.toLowerCase() !== state.info.email.toLowerCase() && (
                  <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-700">
                    You're signed in as {user.email}. Accepting will add this account to the board.
                  </p>
                )}
                <Button className="w-full" disabled={busy} onClick={joinAsCurrentUser}>
                  <Check size={17} /> {busy ? "Joining…" : `Join as ${user.name}`}
                </Button>
              </div>
            ) : mode === "signup" ? (
              <div>
                <div className="mb-4">
                  <Label>Your name</Label>
                  <Input
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                  />
                </div>
                <div className="mb-5">
                  <Label>Create a password</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    minLength={8}
                  />
                </div>
                <Button
                  className="w-full"
                  disabled={busy || name.trim().length < 1 || password.length < 8}
                  onClick={signupAndJoin}
                >
                  {busy ? "Creating account…" : "Create account & join"}
                </Button>
                <p className="mt-4 text-center text-[13px] text-ink-2">
                  Already have an account?{" "}
                  <button
                    className="font-semibold text-brand-500 hover:text-brand-600"
                    onClick={() => setMode("login")}
                  >
                    Sign in to accept
                  </button>
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-4">
                  <Label>Email</Label>
                  <Input value={state.info.email} disabled />
                </div>
                <div className="mb-5">
                  <Label>Password</Label>
                  <Input
                    type="password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button
                  className="w-full"
                  disabled={busy || password.length < 1}
                  onClick={() => loginAndJoin(state.info.email)}
                >
                  {busy ? "Signing in…" : "Sign in & join"}
                </Button>
                <p className="mt-4 text-center text-[13px] text-ink-2">
                  Need an account?{" "}
                  <button
                    className="font-semibold text-brand-500 hover:text-brand-600"
                    onClick={() => setMode("signup")}
                  >
                    Create one
                  </button>
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
