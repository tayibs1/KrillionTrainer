/**
 * A tiny server-side bridge from the app to a local freellmapi router
 * (https://github.com/tashfeenahmed/freellmapi), mounted inside the Vite dev and preview servers.
 * The unified key stays on this machine: it is read from .env.local and never sent to the browser.
 *
 *   GET  /ai/status  -> { on, mode, reason? }
 *   POST /ai/chat    -> { content, via }   body: { tier, messages, task, input, maxTokens }
 *
 * FREELLM_MOCK=1 answers from tools/ai-mock.ts instead (for tests and demos without keys).
 */
import type { Connect, Plugin } from "vite";
import type { ServerResponse } from "node:http";
import { mockReply } from "./ai-mock";

type Tier = "fast" | "smart" | "deep";

export function aiProxy(env: Record<string, string>): Plugin {
  const base = (env.FREELLM_URL || "http://localhost:3001").replace(/\/+$/, "");
  const key = env.FREELLM_API_KEY || "";
  const mock = env.FREELLM_MOCK === "1";
  const model: Record<Tier, string> = {
    fast: env.FREELLM_MODEL_FAST || "auto:fast",
    smart: env.FREELLM_MODEL_SMART || "auto:smart",
    deep: env.FREELLM_MODEL_DEEP || "fusion",
  };

  const send = (res: ServerResponse, code: number, body: unknown) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };

  const call = async (tier: Tier, messages: unknown, maxTokens: number) => {
    const r = await fetch(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: model[tier], messages, temperature: 0.4, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(tier === "deep" ? 120_000 : 45_000),
    });
    if (!r.ok) throw new Error(`freellmapi ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return { content: j.choices?.[0]?.message?.content ?? "", via: r.headers.get("x-routed-via") ?? model[tier] };
  };

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (!req.url?.startsWith("/ai/")) return next();
    try {
      if (req.method === "GET" && req.url.startsWith("/ai/status")) {
        if (mock) return send(res, 200, { on: true, mode: "mock" });
        if (!key) return send(res, 200, { on: false, mode: "off", reason: "no-key" });
        try {
          const r = await fetch(`${base}/v1/models`, {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(4000),
          });
          if (r.status === 401 || r.status === 403) return send(res, 200, { on: false, mode: "off", reason: "bad-key" });
          return send(res, 200, r.ok ? { on: true, mode: "freellmapi" } : { on: false, mode: "off", reason: `http-${r.status}` });
        } catch {
          return send(res, 200, { on: false, mode: "off", reason: "unreachable" });
        }
      }
      if (req.method === "POST" && req.url.startsWith("/ai/chat")) {
        const raw = await readBody(req, 64_000);
        const body = JSON.parse(raw) as { tier?: Tier; messages?: unknown; task?: string; input?: unknown; maxTokens?: number };
        const tier: Tier = body.tier === "fast" || body.tier === "deep" ? body.tier : "smart";
        const maxTokens = Math.min(Math.max(body.maxTokens ?? 700, 50), 2000);
        if (mock) return send(res, 200, { content: mockReply(body.task ?? "", body.input), via: "mock" });
        if (!key) return send(res, 503, { error: "No FREELLM_API_KEY in .env.local" });
        try {
          return send(res, 200, await call(tier, body.messages, maxTokens));
        } catch (e) {
          // fusion is not always available: fall back to a single smart model
          if (tier !== "deep") throw e;
          return send(res, 200, await call("smart", body.messages, maxTokens));
        }
      }
      return send(res, 404, { error: "unknown AI route" });
    } catch (e) {
      return send(res, 502, { error: (e as Error).message });
    }
  };

  return {
    name: "longtail-ai-proxy",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

function readBody(req: Connect.IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("request too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
