/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { port: 5183 },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
