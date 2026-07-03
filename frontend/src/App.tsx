import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { useStore } from "./store.ts";
import { initTheme, getTheme } from "./lib/theme.ts";
import { parseUrl, buildUrl } from "./lib/url.ts";
import { AuthScreen } from "./components/AuthScreen.tsx";
import { AcceptInvite } from "./components/AcceptInvite.tsx";
import { AppMain } from "./components/AppMain.tsx";
import { BrandMark } from "./components/BrandMark.tsx";

const TITLE = "Opus 4.8 · Kanban";

function useFixedTitle() {
  useEffect(() => {
    document.title = TITLE;
    const el = document.querySelector("title");
    if (!el) return;
    const obs = new MutationObserver(() => {
      if (document.title !== TITLE) document.title = TITLE;
    });
    obs.observe(el, { childList: true });
    return () => obs.disconnect();
  }, []);
}

export default function App() {
  useFixedTitle();
  const authReady = useStore((s) => s.authReady);
  const user = useStore((s) => s.user);
  const bootstrap = useStore((s) => s.bootstrap);
  const [route, setRoute] = useState(() => parseUrl());

  useEffect(() => {
    initTheme();
    bootstrap();
    const onPop = () => setRoute(parseUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [bootstrap]);

  // Invitation accept flow is a standalone public route.
  if (route.inviteToken) {
    return (
      <>
        <Toaster theme={getTheme()} position="bottom-right" richColors closeButton />
        <AcceptInvite token={route.inviteToken} />
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas">
        <div className="animate-pulse">
          <BrandMark size={44} />
        </div>
      </div>
    );
  }

  return (
    <>
      <Toaster theme={getTheme()} position="bottom-right" richColors closeButton />
      {user ? <AppMain initial={route} /> : <AuthScreen />}
    </>
  );
}

// Exposed so AppMain can write the URL without prop-drilling the builder.
export function writeUrl(board: string | null, card: string | null): void {
  const filter = useStore.getState().filter;
  const next = buildUrl(board, card, filter);
  if (next !== location.pathname + location.search) {
    history.replaceState(null, "", next);
  }
}
