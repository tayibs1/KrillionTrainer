import type { PromptMeta } from "./types";

export const PROMPTS_PER_RUN = 7;
export const SECONDS_PER_PROMPT = 25;
/** The first daily run. The archive lists every day from here to today. */
export const FIRST_DAY = "2026-12-01";

/** mulberry32: small, fast, deterministic PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a hash of a string, for seeding. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick n prompts with as many different packs as possible, in shuffled order.
 * Pure: the same prompts and seed always give the same result.
 */
export function pickMixed(prompts: PromptMeta[], n: number, seed: string, avoid: Set<string> = new Set()): string[] {
  const rand = rng(hash(seed));
  const pool = shuffle(
    prompts.filter((p) => !avoid.has(p.id)),
    rand,
  );
  const source = pool.length >= n ? pool : shuffle(prompts, rand);
  const chosen: PromptMeta[] = [];
  const usedPacks = new Set<string>();
  for (const p of source) {
    if (chosen.length >= n) break;
    if (!usedPacks.has(p.pack)) {
      chosen.push(p);
      usedPacks.add(p.pack);
    }
  }
  for (const p of source) {
    if (chosen.length >= n) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen.map((p) => p.id);
}

/** The 7 prompts for a calendar day. Same for everyone who has the same data. */
export function dailyPrompts(prompts: PromptMeta[], day: string): string[] {
  return pickMixed(prompts, PROMPTS_PER_RUN, `daily:${day}`);
}

/** n prompts from one pack, preferring ones not in `avoid` (recently played). */
export function packPrompts(
  prompts: PromptMeta[],
  pack: string,
  n: number,
  seed: string,
  avoid: Set<string> = new Set(),
): string[] {
  const shuffled = shuffle(
    prompts.filter((p) => p.pack === pack),
    rng(hash(seed)),
  );
  const fresh = shuffled.filter((p) => !avoid.has(p.id));
  const stale = shuffled.filter((p) => avoid.has(p.id));
  return [...fresh, ...stale].slice(0, n).map((p) => p.id);
}

/** Local calendar date as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Every day from `from` to `to` inclusive, newest first. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const start = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ty, tm - 1, td);
  for (let t = end; t >= start; t -= 86400000) {
    const d = new Date(t);
    out.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
    );
  }
  return out;
}

/** "dive number": 1 on FIRST_DAY. */
export function dayNumber(day: string): number {
  const [fy, fm, fd] = FIRST_DAY.split("-").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
}
