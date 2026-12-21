import type { Answer } from "./types";

/**
 * Matching key: lowercase, accents removed, only a-z kept.
 * Must equal key() in tools/build_data.py (tests/data.test.ts checks every answer).
 */
export function normalizeKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
}

/** Other forms to try when the exact key is not on the list: plurals and verb endings. */
export function variants(k: string): string[] {
  const out: string[] = [];
  const add = (v: string) => {
    if (v.length >= 3 && v !== k && !out.includes(v)) out.push(v);
  };
  if (k.endsWith("ies")) add(k.slice(0, -3) + "y");
  if (k.endsWith("ves")) {
    add(k.slice(0, -3) + "f");
    add(k.slice(0, -3) + "fe");
  }
  if (k.endsWith("es")) add(k.slice(0, -2));
  if (k.endsWith("s")) add(k.slice(0, -1));
  if (k.endsWith("ied")) add(k.slice(0, -3) + "y");
  if (k.endsWith("ed")) {
    add(k.slice(0, -2));
    add(k.slice(0, -1));
    // doubled consonant: "stopped" -> "stop"
    if (k.length > 5 && k[k.length - 3] === k[k.length - 4]) add(k.slice(0, -3));
  }
  if (k.endsWith("ing")) {
    add(k.slice(0, -3));
    add(k.slice(0, -3) + "e");
    if (k.length > 6 && k[k.length - 4] === k[k.length - 5]) add(k.slice(0, -4));
  }
  // the list may hold a plural form ("trousers") that the player typed in the singular
  add(k + "s");
  return out;
}

/** Damerau-Levenshtein (optimal string alignment) distance, stopping early above max. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1);
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
}

/** How many typos we forgive for a key of this length. */
export function typoAllowance(len: number): number {
  if (len >= 9) return 2;
  if (len >= 5) return 1;
  return 0;
}

export type MatchKind = "exact" | "variant" | "typo";

export interface MatchResult {
  answer: Answer;
  kind: MatchKind;
}

export class AnswerIndex {
  private byKey = new Map<string, Answer>();
  private keys: string[];

  constructor(answers: Answer[]) {
    for (const a of answers) if (!this.byKey.has(a.k)) this.byKey.set(a.k, a);
    this.keys = [...this.byKey.keys()];
  }

  get size(): number {
    return this.byKey.size;
  }

  get(key: string): Answer | undefined {
    return this.byKey.get(key);
  }

  /**
   * Find the answer a player meant. Order: exact key, then plural/verb variants,
   * then one unique closest typo match. Returns null when nothing fits or two
   * different answers are equally close (we never guess between two words).
   */
  match(input: string): MatchResult | null {
    const k = normalizeKey(input);
    if (k.length < 2) return null;
    const exact = this.byKey.get(k);
    if (exact) return { answer: exact, kind: "exact" };
    for (const v of variants(k)) {
      const a = this.byKey.get(v);
      if (a) return { answer: a, kind: "variant" };
    }
    const allow = typoAllowance(k.length);
    if (allow === 0) return null;
    let best: Answer | null = null;
    let bestD = allow + 1;
    let tie = false;
    for (const key of this.keys) {
      if (Math.abs(key.length - k.length) > allow) continue;
      if (typoAllowance(key.length) === 0) continue; // short answers need an exact match
      const d = editDistance(k, key, allow);
      if (d < bestD) {
        bestD = d;
        best = this.byKey.get(key)!;
        tie = false;
      } else if (d === bestD && best) {
        tie = true;
      }
    }
    if (best && bestD <= allow && !tie) return { answer: best, kind: "typo" };
    return null;
  }
}
