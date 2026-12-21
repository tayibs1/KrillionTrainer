import { describe, expect, it } from "vitest";
import { playerStats, allTurns } from "../src/engine/coach";
import { emptyBank } from "../src/engine/bank";
import type { DataIndex, Run, Turn } from "../src/engine/types";
import type { Saved } from "../src/engine/storage";

const t = (promptId: string, key: string | null, score: number): Turn => ({
  promptId, text: promptId, key, typed: key, word: key, score, misses: [], ms: 10000,
});
const run = (id: string, turns: Turn[]): Run => ({ id, mode: "pack", ref: "x", startedAt: 0, promptIds: turns.map((x) => x.promptId), turns, finished: true });
const index: DataIndex = {
  version: 1,
  packs: [{ id: "animals", name: "Animals", blurb: "", count: 1 }, { id: "parts", name: "Word parts", blurb: "", count: 1 }],
  prompts: [
    { id: "frog", text: "a frog", pack: "animals", kind: "category", n: 10 },
    { id: "bene", text: "bene-", pack: "parts", kind: "pattern", n: 10 },
  ],
};

describe("player stats", () => {
  it("summarises packs weakest first, blanks and low answers", () => {
    const r = run("r1", [t("frog", "toad", 10), t("bene", null, 0), t("frog", "natterjack", 80)]);
    const saved: Saved = { daily: {}, history: [r], bestEndless: null, recent: [], log: [...r.turns, ...r.turns] };
    const s = playerStats(saved, index, emptyBank());
    expect(allTurns(saved)).toHaveLength(6);
    expect(s.prompts).toBe(6);
    expect(s.packs[0]).toMatchObject({ pack: "parts", avg: 0, blanks: 2 });
    expect(s.packs[1]).toMatchObject({ pack: "animals", avg: 45 });
    expect(s.blankRate).toBe(33);
    expect(s.low[0]).toEqual({ prompt: "frog", said: "toad", score: 10 });
    expect(s.kinds.map((k) => k.kind).sort()).toEqual(["category", "pattern"]);
  });
  it("handles no history", () => {
    const s = playerStats({ daily: {}, history: [], bestEndless: null, recent: [], log: [] }, index, emptyBank());
    expect(s).toMatchObject({ prompts: 0, avg: 0, blankRate: 0, packs: [] });
  });
});

import { load, recordTurn } from "../src/engine/storage";
describe("turn log", () => {
  it("starts from old runs when a save has no log, and caps new entries", () => {
    const r = run("r1", [t("frog", "toad", 10)]);
    const kv = { getItem: () => JSON.stringify({ daily: {}, history: [r], recent: [] }), setItem: () => undefined };
    const s = load(kv);
    expect(s.log).toHaveLength(1);
    let x = s;
    for (let i = 0; i < 450; i++) x = recordTurn(x, t("frog", null, 0));
    expect(x.log).toHaveLength(400);
  });
});
