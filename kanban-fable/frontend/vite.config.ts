import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Frontend runs on Vite's default port 5173 so APP_URL works as-is.
// /api and /ws are proxied to the backend (default :3001) — same-origin, no CORS.
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: BACKEND,
        changeOrigin: true,
        configure: (proxy) => {
          // Don't let a transient upstream error take down the dev server.
          proxy.on("error", (err) => console.warn("[proxy:/api]", err.message));
        },
      },
      "/ws": {
        target: BACKEND.replace(/^http/, "ws"),
        ws: true,
        configure: (proxy) => {
          // Swallow transient socket errors (e.g. a browser closing mid-connection)
          // so an abrupt WebSocket drop can never take down the dev server.
          proxy.on("error", (err) => console.warn("[proxy:/ws]", err.message));
          proxy.on("proxyReqWs", (_proxyReq, _req, socket) => {
            socket.on("error", (err: NodeJS.ErrnoException) =>
              console.warn("[proxy:/ws socket]", err.message),
            );
          });
          proxy.on("open", (proxySocket) => {
            proxySocket.on("error", (err: NodeJS.ErrnoException) =>
              console.warn("[proxy:/ws upstream]", err.message),
            );
          });
        },
      },
    },
  },
});
