import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Frontend runs on Vite's default port 5173 (matches APP_URL). API and WebSocket
// calls are proxied to the backend on :3001 so relative URLs work in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4319",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:4319",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
