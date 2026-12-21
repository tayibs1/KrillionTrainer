import type { Run, Turn } from "./types";

const KEY = "longtail:v1";

export interface Saved {
  /** finished or in-progress daily runs, by date */
  daily: Record<string, Run>;
  /** finished endless and pack runs, newest first (capped) */
  history: Run[];
  /** best endless total and its prompt count */
  bestEndless: { total: number; count: number } | null;
  /** prompt ids seen recently in endless/pack play, to avoid quick repeats */
  recent: string[];
  /** every answered prompt, newest last (capped): the coach reads this */
  log: Turn[];
}

const EMPTY: Saved = { daily: {}, history: [], bestEndless: null, recent: [], log: [] };
const LOG_CAP = 400;
const HISTORY_CAP = 50;
const RECENT_CAP = 120;

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function store(): KV | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null; // storage disabled (private mode, sandboxed frame)
  }
}

export function load(kv: KV | null = store()): Saved {
  if (!kv) return structuredClone(EMPTY);
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return structuredClone(EMPTY);
    const v = JSON.parse(raw) as Partial<Saved>;
    const daily = v.daily && typeof v.daily === "object" ? v.daily : {};
    const history = Array.isArray(v.history) ? v.history : [];
    return {
      daily,
      history,
      bestEndless: v.bestEndless ?? null,
      recent: Array.isArray(v.recent) ? v.recent : [],
      // saves from before the log existed: start it from the runs
      log: Array.isArray(v.log) ? v.log : [...Object.values(daily), ...history].flatMap((r) => r.turns).slice(-LOG_CAP),
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

export function save(s: Saved, kv: KV | null = store()): void {
  if (!kv) return;
  try {
    kv.setItem(KEY, JSON.stringify(s));
  } catch {
    /* quota or disabled: progress is kept for this session only */
  }
}

export function runTotal(run: Run): number {
  return run.turns.reduce((t, x) => t + x.score, 0);
}

/** Record a run (daily or not). Returns the new saved state. */
export function recordRun(s: Saved, run: Run): Saved {
  const next: Saved = { ...s, daily: { ...s.daily }, history: s.history.slice(), recent: s.recent.slice() };
  if (run.mode === "daily") {
    next.daily[run.ref] = run;
  } else if (run.finished) {
    next.history = [run, ...next.history.filter((r) => r.id !== run.id)].slice(0, HISTORY_CAP);
    if (run.mode === "endless") {
      const total = runTotal(run);
      if (!next.bestEndless || total > next.bestEndless.total) {
        next.bestEndless = { total, count: run.turns.length };
      }
    }
  }
  const seen = run.turns.map((t) => t.promptId);
  next.recent = [...seen, ...next.recent.filter((id) => !seen.includes(id))].slice(0, RECENT_CAP);
  return next;
}

/** Add one answered prompt to the log. */
export function recordTurn(s: Saved, turn: Turn): Saved {
  return { ...s, log: [...s.log, turn].slice(-LOG_CAP) };
}
