import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, ".", "");
  const backend = env.BACKEND_URL || "http://127.0.0.1:8000";
  return {
    plugins: [react(), tailwindcss()],
    // Django serves the built files under /static/. A separate static host sets VITE_BASE=/ instead.
    base: command === "build" ? env.VITE_BASE || "/static/" : "/",
    resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
    server: { port: 5173, proxy: { "/api": backend, "/media": backend } },
    build: { target: "es2022", chunkSizeWarningLimit: 600 },
  };
});
