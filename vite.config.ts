import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the application works under any subdirectory.
  base: "./",
  server: {
    // Optional local IPA Library backend bridge for live catalogue integration.
    proxy: {
      "/api": { target: process.env.VITE_PROXY_TARGET || "http://localhost:8000" },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    exclude: ["node_modules/**", "dist/**", "e2e/**", "release/**"],
  },
});
