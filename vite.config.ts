/// <reference types="vitest" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { aiProxy } from "./tools/ai-proxy";

export default defineConfig(({ mode }) => {
  // FREELLM_* settings come from .env.local; they stay on the server and never reach the browser.
  const env = { ...loadEnv(mode, process.cwd(), "FREELLM_"), ...pickEnv(process.env) };
  return {
    plugins: [react(), aiProxy(env)],
    base: "./",
    server: { port: 5183 },
    preview: { port: 5183 },
    test: { environment: "node", include: ["tests/**/*.test.ts"] },
  };
});

function pickEnv(e: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(e)) if (k.startsWith("FREELLM_") && v) out[k] = v;
  return out;
}
