import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { useAuth } from "./store/auth.ts";
import { Brand } from "./components/Brand.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { BoardsHome } from "./pages/BoardsHome.tsx";
import { BoardPage } from "./pages/BoardPage.tsx";
import { InviteAcceptPage } from "./pages/InviteAcceptPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";

function Splash() {
  return (
    <div className="flex h-full items-center justify-center bg-ink">
      <div className="animate-pulse opacity-60">
        <Brand size={34} />
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const user = useAuth((s) => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

export function App() {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const bootstrap = useAuth((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <>
      <Toaster
        position="bottom-right"
        theme="dark"
        gap={10}
        toastOptions={{
          style: {
            background: "var(--color-surface-2)",
            border: "1px solid var(--color-border-strong)",
            color: "var(--color-text)",
            borderRadius: "12px",
            fontFamily: "var(--font-sans)",
          },
        }}
      />
      {status === "loading" ? (
        <Splash />
      ) : (
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
          <Route path="/invite/:token" element={<InviteAcceptPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <BoardsHome />
              </RequireAuth>
            }
          />
          <Route
            path="/board/:boardId"
            element={
              <RequireAuth>
                <BoardPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      )}
    </>
  );
}
