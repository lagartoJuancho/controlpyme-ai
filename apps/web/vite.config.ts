import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { apiDevProxy } from "./src/dev-proxy.js";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: apiDevProxy(),
  },
  build: {
    outDir: "dist",
    sourcemap: true,
  },
});
