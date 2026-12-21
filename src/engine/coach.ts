/**
 * Weakness tracking from your own history, with no AI: where you go blank, where you score low,
 * and which easy words you keep reaching for. The AI coach reads this summary and finds the
 * semantic patterns behind it.
 */
import type { DataIndex, Turn } from "./types";
import type { Saved } from "./storage";
import { topInterference, type Bank } from "./bank";

export interface PackStat {
  pack: string;
  name: string;
  prompts: number;
  avg: number;
  blanks: number;
}

export interface PlayerStats {
  prompts: number;
  avg: number;
  blankRate: number;
  avgSeconds: number;
  packs: PackStat[];
  kinds: { kind: string; prompts: number; avg: number; blanks: number }[];
  comfort: { w: string; n: number }[];
  blanks: string[];
  low: { prompt: string; said: string; score: number }[];
  interference: { said: string; missed: string; times: number; sim: number }[];
}

export function allTurns(saved: Saved): Turn[] {
  return saved.log;
}

export function playerStats(saved: Saved, index: DataIndex, bank: Bank): PlayerStats {
  const turns = allTurns(saved);
  const meta = new Map(index.prompts.map((p) => [p.id, p]));
  const n = turns.length;
  const sum = (xs: Turn[]) => xs.reduce((t, x) => t + x.score, 0);
  const group = (key: (t: Turn) => string | undefined) => {
    const m = new Map<string, Turn[]>();
    for (const t of turns) {
      const k = key(t);
      if (k) m.set(k, [...(m.get(k) ?? []), t]);
    }
    return m;
  };
  const packs = [...group((t) => meta.get(t.promptId)?.pack)].map(([pack, ts]) => ({
    pack,
    name: index.packs.find((p) => p.id === pack)?.name ?? pack,
    prompts: ts.length,
    avg: Math.round(sum(ts) / ts.length),
    blanks: ts.filter((t) => !t.key).length,
  }));
  packs.sort((a, b) => a.avg - b.avg || b.blanks - a.blanks);
  const kinds = [...group((t) => meta.get(t.promptId)?.kind)].map(([kind, ts]) => ({
    kind,
    prompts: ts.length,
    avg: Math.round(sum(ts) / ts.length),
    blanks: ts.filter((t) => !t.key).length,
  }));
  return {
    prompts: n,
    avg: n ? Math.round(sum(turns) / n) : 0,
    blankRate: n ? Math.round((turns.filter((t) => !t.key).length / n) * 100) : 0,
    avgSeconds: n ? Math.round(turns.reduce((t, x) => t + x.ms, 0) / n / 100) / 10 : 0,
    packs,
    kinds,
    comfort: Object.values(bank.habits)
      .sort((a, b) => b.n - a.n)
      .slice(0, 10),
    blanks: turns.filter((t) => !t.key).map((t) => t.text).slice(-15),
    low: turns
      .filter((t) => t.key && t.score < 30)
      .slice(-15)
      .map((t) => ({ prompt: t.text, said: t.word ?? "", score: t.score })),
    interference: topInterference(bank, 10).map((e) => ({
      said: e.aw,
      missed: e.bw,
      times: e.misses + e.confusions,
      sim: Math.round(e.sim * 100) / 100,
    })),
  };
}
