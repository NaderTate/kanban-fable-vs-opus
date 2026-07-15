import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Frontend runs on 5174 so it can coexist with the sibling build (which uses
// Vite's default 5173). APP_URL in .env matches this port so invite/@mention
// deep links resolve correctly. Override with FRONTEND_PORT if needed.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.FRONTEND_PORT) || 5174,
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
