import type { Answer } from "./types";

export interface Tier {
  id: string;
  name: string;
  min: number;
  /** one-line meaning shown in the deep dive */
  note: string;
}

/** Ordered from most obvious to rarest. min is inclusive. */
export const TIERS: Tier[] = [
  { id: "obvious", name: "Obvious", min: 0, note: "Everyone thinks of these first." },
  { id: "common", name: "Common", min: 20, note: "Familiar words most players reach for." },
  { id: "uncommon", name: "Uncommon", min: 40, note: "Known words that fewer people pick." },
  { id: "rare", name: "Rare", min: 60, note: "Words a strong reader knows." },
  { id: "deep", name: "Deep cut", min: 80, note: "Specialist or literary words." },
  { id: "legend", name: "Legendary", min: 95, note: "Almost nobody will name these." },
];

export function tierFor(score: number): Tier {
  let t = TIERS[0];
  for (const x of TIERS) if (score >= x.min) t = x;
  return t;
}

export const MAX_PER_PROMPT = 100;

/**
 * Words worth learning: rare enough to score well, common enough that you can
 * use them in real life (wordfreq zipf 1.5-3.5, roughly "seen in books and news").
 * Sorted by score, best first.
 */
export function worthLearning(answers: Answer[], limit = 8): Answer[] {
  const picks = answers.filter(
    (a) => a.s >= 55 && a.z >= 1.5 && a.z <= 3.5 && a.w.split(" ").length <= 2 && a.d.length > 0,
  );
  picks.sort((a, b) => b.s - a.s || b.z - a.z);
  return picks.slice(0, limit);
}

/** Group answers by tier, keeping the incoming order (obvious first). */
export function groupByTier(answers: Answer[]): { tier: Tier; answers: Answer[] }[] {
  return TIERS.map((tier, i) => {
    const next = TIERS[i + 1]?.min ?? Infinity;
    return { tier, answers: answers.filter((a) => a.s >= tier.min && a.s < next) };
  });
}

/** Where an answer ranks: share of the list that is more obvious than it, 0-100. */
export function percentile(answers: Answer[], key: string): number {
  const i = answers.findIndex((a) => a.k === key);
  if (i < 0 || answers.length < 2) return 0;
  return Math.round((i / (answers.length - 1)) * 100);
}
