/**
 * Browser side of the AI layer. It talks only to this app's own /ai routes (tools/ai-proxy.ts),
 * which forward to a local freellmapi router. Every feature works without AI; AI makes it better.
 */
export type Tier = "fast" | "smart" | "deep";

export interface AiStatus {
  on: boolean;
  mode: "freellmapi" | "mock" | "off";
  reason?: string;
}

let statusCache: { at: number; p: Promise<AiStatus> } | null = null;

export function aiStatus(force = false): Promise<AiStatus> {
  if (!force && statusCache && Date.now() - statusCache.at < 60_000) return statusCache.p;
  const p = fetch("ai/status")
    .then((r) => (r.ok ? (r.json() as Promise<AiStatus>) : { on: false, mode: "off" as const, reason: `http-${r.status}` }))
    .catch(() => ({ on: false, mode: "off" as const, reason: "no-server" }));
  statusCache = { at: Date.now(), p };
  return p;
}

/** Pull the first JSON object out of a model reply (models like to add fences and chatter). */
export function parseJSON(text: string): unknown {
  const t = text.replace(/```(?:json)?/gi, "");
  const start = t.indexOf("{");
  if (start < 0) throw new Error("no JSON in reply");
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error("unfinished JSON in reply");
}

export interface Task<I, O> {
  name: string;
  tier: Tier;
  maxTokens: number;
  system: string;
  user: (input: I) => string;
  /** returns a clean result, or null if the reply is unusable */
  check: (raw: unknown, input: I) => O | null;
  /** cache key; omit to never cache */
  cacheKey?: (input: I) => string;
}

// ---- cache (localStorage, newest 400 entries) ----
const CACHE_KEY = "longtail:ai:v1";
type CacheMap = Record<string, { t: number; v: unknown }>;
function readCache(): CacheMap {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as CacheMap;
  } catch {
    return {};
  }
}
function writeCache(k: string, v: unknown) {
  try {
    const m = readCache();
    m[k] = { t: Date.now(), v };
    const keys = Object.keys(m);
    if (keys.length > 400) keys.sort((a, b) => m[a].t - m[b].t).slice(0, keys.length - 400).forEach((x) => delete m[x]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(m));
  } catch {
    /* storage full or off */
  }
}

export function cached<I, O>(task: Task<I, O>, input: I): O | null {
  if (!task.cacheKey) return null;
  const hit = readCache()[`${task.name}:${task.cacheKey(input)}`];
  return hit ? (hit.v as O) : null;
}

export class AiError extends Error {}

/** Run one task: ask, parse, check; one retry on an unusable reply. */
export async function runTask<I, O>(task: Task<I, O>, input: I, signal?: AbortSignal): Promise<O> {
  const hit = cached(task, input);
  if (hit) return hit;
  const messages = [
    { role: "system", content: `${task.system}\nReply with one JSON object only. No prose, no code fences.` },
    { role: "user", content: task.user(input) },
  ];
  let lastErr = "no reply";
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch("ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: task.tier, messages, task: task.name, input, maxTokens: task.maxTokens }),
      signal,
    });
    const j = (await r.json().catch(() => ({}))) as { content?: string; error?: string };
    if (!r.ok) throw new AiError(j.error ?? `AI request failed (${r.status})`);
    try {
      const out = task.check(parseJSON(j.content ?? ""), input);
      if (out) {
        if (task.cacheKey) writeCache(`${task.name}:${task.cacheKey(input)}`, out);
        return out;
      }
      lastErr = "reply did not match the expected shape";
    } catch (e) {
      lastErr = (e as Error).message;
    }
  }
  throw new AiError(`The AI reply was unusable (${lastErr}).`);
}
