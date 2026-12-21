/**
 * The word bank: rare words you missed, scheduled for review.
 *
 * Plain spaced repetition treats each word alone. Here every word also has edges to the words
 * that crowd it out ("semantic interference"): when you say "camera" where "endoscope" was
 * available, the edge camera -> endoscope gets stronger. Strong interference:
 *  - pulls the missed word forward in the review queue,
 *  - shortens its next interval (interference makes forgetting faster),
 *  - and, once two words have been confused in review, puts them together in one
 *    contrast question instead of testing them apart.
 * Similarity starts at a default from the shared prompt; the AI layer refines it (0-1).
 * See wiki/decisions/interference-scheduling.md.
 */
import type { Answer, PromptData, Turn } from "./types";
import { worthLearning } from "./tiers";

export const DAY = 86_400_000;
const RELEARN_MS = 10 * 60_000;
/** similarity two answers to one prompt get before the AI rates them */
export const PROMPT_SIM = 0.5;
const MAX_TARGETS = 3;

export interface Card {
  k: string;
  w: string;
  d: string;
  pos: string;
  s: number;
  z: number;
  syn: string[];
  promptId: string;
  prompt: string;
  added: number;
  /** next review time (ms) */
  due: number;
  /** current interval in days (0 = relearning) */
  ivl: number;
  ease: number;
  reps: number;
  lapses: number;
  /** last review (ms), 0 = never */
  last: number;
}

/** a -> b: "a" crowds out "b" (a was said, or picked, where b was the answer). */
export interface Edge {
  a: string;
  b: string;
  /** word form of a, for display */
  aw: string;
  sim: number;
  source: "prompt" | "ai";
  /** times b was missed while a was said in a game */
  misses: number;
  /** times a was picked for b in review */
  confusions: number;
  at: number;
}

export interface Bank {
  v: 1;
  cards: Record<string, Card>;
  edges: Edge[];
  /** comfort words: low-scoring answers you keep giving, key -> count */
  habits: Record<string, { w: string; n: number }>;
}

export const emptyBank = (): Bank => ({ v: 1, cards: {}, edges: [], habits: {} });

function card(a: Answer, data: PromptData, now: number): Card {
  return {
    k: a.k, w: a.w, d: a.d, pos: a.pos, s: a.s, z: a.z, syn: a.syn,
    promptId: data.id, prompt: data.text, added: now, due: now,
    ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: 0,
  };
}

/** The rare words a turn should teach: the gem and the best learnable words above your score. */
export function targetsFor(turn: Turn, data: PromptData): Answer[] {
  const gem = data.gem ? data.answers.find((a) => a.k === data.gem) : undefined;
  const better = worthLearning(
    data.answers.filter((a) => a.s > turn.score && a.k !== turn.key && a.k !== gem?.k),
    MAX_TARGETS,
  );
  const out = gem && gem.k !== turn.key && gem.s > turn.score ? [gem, ...better] : better;
  return out.slice(0, MAX_TARGETS);
}

export function findEdge(bank: Bank, a: string, b: string): Edge | undefined {
  return bank.edges.find((e) => e.a === a && e.b === b);
}

function upsertEdge(bank: Bank, a: string, aw: string, b: string, now: number): Edge {
  let e = findEdge(bank, a, b);
  if (!e) {
    e = { a, b, aw, sim: PROMPT_SIM, source: "prompt", misses: 0, confusions: 0, at: now };
    bank.edges.push(e);
  }
  e.at = now;
  return e;
}

/** Add what a finished turn teaches. Returns a new bank and the cards it added. */
export function addTurn(prev: Bank, turn: Turn, data: PromptData, now: number): { bank: Bank; added: Card[] } {
  const bank: Bank = structuredClone(prev);
  const targets = targetsFor(turn, data);
  const added: Card[] = [];
  for (const t of targets) {
    const c = bank.cards[t.k];
    if (!c) {
      bank.cards[t.k] = card(t, data, now);
      added.push(bank.cards[t.k]);
    } else if (c.due > now + DAY) {
      // missed again in a game: bring it back sooner
      c.due = now + DAY;
    }
  }
  if (turn.key && turn.word) {
    if (turn.score < 40) {
      const h = bank.habits[turn.key] ?? { w: turn.word, n: 0 };
      bank.habits[turn.key] = { w: turn.word, n: h.n + 1 };
    }
    for (const t of targets) upsertEdge(bank, turn.key, turn.word, t.k, now).misses++;
  }
  return { bank, added };
}

/** How strongly other words crowd out this one, 0-1. */
export function interference(bank: Bank, k: string): number {
  let best = 0;
  for (const e of bank.edges) {
    if (e.b !== k && e.a !== k) continue;
    const pressure = Math.log2(1 + e.misses + 2 * e.confusions) / 3;
    best = Math.max(best, e.sim * Math.min(1, 0.4 + pressure));
  }
  return Math.min(1, best);
}

/** Review order: overdue words first, pushed forward by interference. 0 = not due. */
export function priority(bank: Bank, c: Card, now: number): number {
  if (c.due > now) return 0;
  const overdue = (now - c.due) / Math.max(DAY, c.ivl * DAY);
  return 1 + Math.min(overdue, 3) + 1.5 * interference(bank, c.k);
}

/** 0 = forgot, 1 = hard, 2 = good, 3 = easy */
export type Grade = 0 | 1 | 2 | 3;

export function grade(prev: Bank, k: string, g: Grade, now: number): Bank {
  const bank: Bank = structuredClone(prev);
  const c = bank.cards[k];
  if (!c) return bank;
  if (g === 0) {
    c.lapses++;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.ivl = 0;
    c.due = now + RELEARN_MS;
  } else {
    c.ease = Math.min(2.8, Math.max(1.3, c.ease + [0, -0.15, 0, 0.1][g]));
    const base = c.reps === 0 || c.ivl === 0 ? (g === 3 ? 3 : 1) : c.ivl * c.ease * (g === 1 ? 0.8 : g === 3 ? 1.3 : 1);
    // interference makes forgetting faster, so crowded words come back sooner
    const ivl = Math.max(1, Math.round(base * (1 - 0.35 * interference(bank, k))));
    c.ivl = ivl;
    c.due = now + ivl * DAY;
  }
  c.reps++;
  c.last = now;
  return bank;
}

/** In review, the player picked `picked` where `target` was right. */
export function recordConfusion(prev: Bank, picked: string, pickedWord: string, target: string, now: number): Bank {
  const bank: Bank = structuredClone(prev);
  const e = upsertEdge(bank, picked, pickedWord, target, now);
  e.confusions++;
  e.sim = Math.max(e.sim, 0.7);
  return bank;
}

/** Store similarities rated by the AI. */
export function setSims(prev: Bank, sims: { a: string; b: string; sim: number }[]): Bank {
  const bank: Bank = structuredClone(prev);
  for (const s of sims) {
    const e = findEdge(bank, s.a, s.b);
    if (e && Number.isFinite(s.sim)) {
      e.sim = Math.max(0, Math.min(1, s.sim));
      e.source = "ai";
    }
  }
  return bank;
}

/** How close multiple-choice distractors should be: 1 = clearly different ... 3 = near neighbours. */
export type Level = 1 | 2 | 3;
export const levelFor = (c: Card): Level => (c.reps === 0 ? 1 : c.reps < 3 ? 2 : 3);

export type Item =
  | { kind: "recall"; k: string }
  | { kind: "contrast"; k: string; foils: string[]; level: Level }
  | { kind: "teach"; k: string };

/** Similarity between two bank words (either direction), or 0. */
export function simBetween(bank: Bank, a: string, b: string): number {
  let s = 0;
  for (const e of bank.edges) if ((e.a === a && e.b === b) || (e.a === b && e.b === a)) s = Math.max(s, e.sim);
  return s;
}

/**
 * A review session: the most urgent due words. Words you confused go into one contrast
 * question; other similar words are kept at least two questions apart. The question type
 * follows mastery: new words get easy multiple choice, then free recall, then teach-back
 * and near-miss multiple choice.
 */
export function buildSession(bank: Bank, now: number, size = 10): Item[] {
  const due = Object.values(bank.cards)
    .filter((c) => c.due <= now)
    .sort((x, y) => priority(bank, y, now) - priority(bank, x, now) || x.k.localeCompare(y.k));
  const used = new Set<string>();
  const items: Item[] = [];
  for (const c of due) {
    if (items.length >= size) break;
    if (used.has(c.k)) continue;
    // a word you picked by mistake is tested inside its target's contrast question
    const asFoil = bank.edges.find((e) => e.a === c.k && e.confusions > 0 && bank.cards[e.b] && !used.has(e.b));
    const target = asFoil ? bank.cards[asFoil.b] : c;
    used.add(target.k);
    const confused = bank.edges
      .filter((e) => e.b === target.k && e.confusions > 0)
      .sort((x, y) => y.confusions - x.confusions)
      .map((e) => e.a);
    if (confused.length) {
      items.push({ kind: "contrast", k: target.k, foils: confused.slice(0, 3), level: Math.max(2, levelFor(target)) as Level });
      for (const f of confused) used.add(f);
      continue;
    }
    // new word: easy multiple choice; then recall; every third seen word: teach-back;
    // well-known words also get near-miss multiple choice to sharpen the boundaries
    if (c.reps === 0) items.push({ kind: "contrast", k: c.k, foils: [], level: 1 });
    else if (items.length % 3 === 2) items.push({ kind: "teach", k: c.k });
    else if (c.reps >= 3 && c.reps % 2 === 1) items.push({ kind: "contrast", k: c.k, foils: [], level: 3 });
    else items.push({ kind: "recall", k: c.k });
  }
  return spread(bank, items);
}

/** Keep similar words (sim >= 0.6) at least two questions apart, where the order allows it. */
export function spread(bank: Bank, items: Item[]): Item[] {
  const out: Item[] = [];
  const rest = items.slice();
  while (rest.length) {
    const recent = out.slice(-2).map((i) => i.k);
    const i = rest.findIndex((it) => recent.every((r) => simBetween(bank, r, it.k) < 0.6));
    out.push(...rest.splice(i < 0 ? 0 : i, 1));
  }
  return out;
}

export function dueCount(bank: Bank, now: number): number {
  return Object.values(bank.cards).filter((c) => c.due <= now).length;
}

/** Interference pairs worth showing to the player, strongest first. */
export function topInterference(bank: Bank, n = 8): (Edge & { bw: string })[] {
  return bank.edges
    .filter((e) => bank.cards[e.b])
    .map((e) => ({ ...e, bw: bank.cards[e.b].w, rank: e.sim * Math.log2(2 + e.misses + 2 * e.confusions) }))
    .sort((x, y) => y.rank - x.rank)
    .slice(0, n);
}

const KEY = "longtail:bank:v1";

export function loadBank(kv: Pick<Storage, "getItem"> | null = safeStore()): Bank {
  try {
    const raw = kv?.getItem(KEY);
    if (!raw) return emptyBank();
    const b = JSON.parse(raw) as Bank;
    if (b.v !== 1 || typeof b.cards !== "object" || !Array.isArray(b.edges)) return emptyBank();
    return { v: 1, cards: b.cards, edges: b.edges, habits: b.habits ?? {} };
  } catch {
    return emptyBank();
  }
}

export function saveBank(b: Bank, kv: Pick<Storage, "setItem"> | null = safeStore()) {
  try {
    kv?.setItem(KEY, JSON.stringify(b));
  } catch {
    /* quota: kept for this session */
  }
}

function safeStore(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}
