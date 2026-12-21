import { describe, expect, it } from "vitest";
import { AnswerIndex, editDistance, normalizeKey, variants } from "../src/engine/match";
import { TIERS, groupByTier, percentile, tierFor, worthLearning } from "../src/engine/tiers";
import { dailyPrompts, dayNumber, daysBetween, packPrompts, pickMixed, today } from "../src/engine/daily";
import { load, recordRun, runTotal, save, type KV } from "../src/engine/storage";
import type { Answer, PromptMeta, Run } from "../src/engine/types";

const A = (w: string, s: number, z = 3): Answer => ({ w, k: normalizeKey(w), z, d: `def of ${w}`, ex: "", pos: "n", syn: [], s });

describe("normalizeKey", () => {
  it("lowercases and keeps only letters", () => {
    expect(normalizeKey("St. Bernard")).toBe("stbernard");
    expect(normalizeKey("  Jack-in-the-box ")).toBe("jackinthebox");
    expect(normalizeKey("Przewalski's horse")).toBe("przewalskishorse");
  });
  it("removes accents", () => {
    expect(normalizeKey("Crème brûlée")).toBe("cremebrulee");
    expect(normalizeKey("Pokémon")).toBe("pokemon");
  });
});

describe("variants", () => {
  it("covers plurals", () => {
    expect(variants("cherries")).toContain("cherry");
    expect(variants("wolves")).toContain("wolf");
    expect(variants("knives")).toContain("knife");
    expect(variants("boxes")).toContain("box");
    expect(variants("cats")).toContain("cat");
  });
  it("covers verb endings", () => {
    expect(variants("ambled")).toContain("amble");
    expect(variants("strolled")).toContain("stroll");
    expect(variants("sauntering")).toContain("saunter");
    expect(variants("ambling")).toContain("amble");
    expect(variants("stopped")).toContain("stop");
    expect(variants("tried")).toContain("try");
  });
  it("never yields the input or very short keys", () => {
    for (const v of variants("ies")) expect(v.length).toBeGreaterThanOrEqual(3);
    expect(variants("dogs")).not.toContain("dogs");
  });
});

describe("editDistance", () => {
  it("counts edits and transpositions", () => {
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("salmon", "salmno")).toBe(1);
    expect(editDistance("abc", "abc")).toBe(0);
    expect(editDistance("", "abc")).toBe(3);
  });
  it("stops early above max", () => {
    expect(editDistance("aaaaaaaa", "bbbbbbbb", 2)).toBe(3);
  });
});

describe("AnswerIndex.match", () => {
  const idx = new AnswerIndex([A("salmon", 20), A("barracuda", 64), A("cod", 10), A("wobbegong", 100), A("trout", 25), A("trousers", 50)]);

  it("matches exact keys regardless of case and spacing", () => {
    expect(idx.match("Salmon")?.answer.w).toBe("salmon");
    expect(idx.match(" COD ")?.kind).toBe("exact");
  });
  it("matches plurals as variants", () => {
    const r = idx.match("barracudas");
    expect(r?.answer.w).toBe("barracuda");
    expect(r?.kind).toBe("variant");
    expect(idx.match("trouser")?.answer.w).toBe("trousers");
  });
  it("suggests a unique close typo", () => {
    const r = idx.match("barracudda");
    expect(r?.kind).toBe("typo");
    expect(r?.answer.w).toBe("barracuda");
    expect(idx.match("wobegong")?.answer.w).toBe("wobbegong");
  });
  it("never fuzzes short words", () => {
    expect(idx.match("cad")).toBeNull();
    expect(idx.match("trot")).toBeNull();
  });
  it("refuses when two answers are equally close", () => {
    const two = new AnswerIndex([A("abcdef", 50), A("abcdeg", 50)]);
    expect(two.match("abcdex")).toBeNull();
  });
  it("rejects junk and empty input", () => {
    expect(idx.match("")).toBeNull();
    expect(idx.match("!!!")).toBeNull();
    expect(idx.match("elephant")).toBeNull();
  });
});

describe("tiers", () => {
  it("are ordered and start at 0", () => {
    expect(TIERS[0].min).toBe(0);
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i].min).toBeGreaterThan(TIERS[i - 1].min);
  });
  it("map scores to the right tier", () => {
    expect(tierFor(0).id).toBe("obvious");
    expect(tierFor(19).id).toBe("obvious");
    expect(tierFor(20).id).toBe("common");
    expect(tierFor(79).id).toBe("rare");
    expect(tierFor(95).id).toBe("legend");
    expect(tierFor(100).id).toBe("legend");
  });
  it("group every answer exactly once", () => {
    const list = [0, 5, 20, 45, 61, 80, 94, 95, 100].map((s, i) => A(`w${String.fromCharCode(97 + i)}`, s));
    const groups = groupByTier(list);
    expect(groups.reduce((n, g) => n + g.answers.length, 0)).toBe(list.length);
    expect(groups.find((g) => g.tier.id === "legend")!.answers.map((a) => a.s)).toEqual([95, 100]);
  });
  it("pick usable rare words to learn", () => {
    const list = [A("common", 30, 4), A("gem", 70, 2.5), A("obscure", 99, 0), A("rarebit", 85, 1.8)];
    expect(worthLearning(list).map((a) => a.w)).toEqual(["rarebit", "gem"]);
  });
  it("percentile is 0 for the most obvious and 100 for the rarest", () => {
    const list = [A("alpha", 0), A("beta", 50), A("gamma", 100)];
    expect(percentile(list, "alpha")).toBe(0);
    expect(percentile(list, "beta")).toBe(50);
    expect(percentile(list, "gamma")).toBe(100);
    expect(percentile(list, "zeta")).toBe(0);
  });
});

const meta = (id: string, pack: string): PromptMeta => ({ id, text: id, pack, kind: "category", n: 50 });
const PROMPTS: PromptMeta[] = [];
for (const pack of ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9"]) {
  for (let i = 0; i < 10; i++) PROMPTS.push(meta(`${pack}-${i}`, pack));
}

describe("daily selection", () => {
  it("is deterministic per day", () => {
    expect(dailyPrompts(PROMPTS, "2026-12-21")).toEqual(dailyPrompts(PROMPTS, "2026-12-21"));
  });
  it("differs between days", () => {
    expect(dailyPrompts(PROMPTS, "2026-12-21")).not.toEqual(dailyPrompts(PROMPTS, "2026-12-22"));
  });
  it("gives 7 distinct prompts from 7 distinct packs when it can", () => {
    const ids = dailyPrompts(PROMPTS, "2026-12-21");
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
    expect(new Set(ids.map((id) => id.split("-")[0])).size).toBe(7);
  });
  it("still fills the run when there are few packs", () => {
    const few = PROMPTS.filter((p) => p.pack === "p1" || p.pack === "p2");
    const ids = pickMixed(few, 7, "x");
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
  });
  it("avoids recent prompts when possible", () => {
    const avoid = new Set(PROMPTS.slice(0, 80).map((p) => p.id));
    const ids = pickMixed(PROMPTS, 7, "y", avoid);
    expect(ids.every((id) => !avoid.has(id))).toBe(true);
  });
  it("pack runs stay inside the pack", () => {
    const ids = packPrompts(PROMPTS, "p3", 7, "s");
    expect(ids).toHaveLength(7);
    expect(ids.every((id) => id.startsWith("p3-"))).toBe(true);
  });
});

describe("dates", () => {
  it("formats local dates", () => {
    expect(today(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
  it("lists days newest first, inclusive, across month ends", () => {
    expect(daysBetween("2026-11-29", "2026-12-02")).toEqual(["2026-12-02", "2026-12-01", "2026-11-30", "2026-11-29"]);
  });
  it("numbers days from the first day", () => {
    expect(dayNumber("2026-12-01")).toBe(1);
    expect(dayNumber("2026-12-21")).toBe(21);
    expect(dayNumber("2027-03-01")).toBe(91);
  });
});

describe("storage", () => {
  const mem = (): KV & { data: Record<string, string> } => {
    const data: Record<string, string> = {};
    return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
  };
  const run = (mode: Run["mode"], ref: string, scores: number[]): Run => ({
    id: `${mode}-${ref}-${scores.join(".")}`,
    mode,
    ref,
    startedAt: 0,
    promptIds: scores.map((_, i) => `q${i}`),
    turns: scores.map((s, i) => ({ promptId: `q${i}`, text: "", key: null, typed: null, word: null, score: s, misses: [], ms: 0 })),
    finished: true,
  });

  it("round-trips and survives bad JSON", () => {
    const kv = mem();
    const s = recordRun(load(kv), run("daily", "2026-12-21", [10, 20]));
    save(s, kv);
    expect(load(kv).daily["2026-12-21"].turns).toHaveLength(2);
    kv.setItem("longtail:v1", "{not json");
    expect(load(kv).daily).toEqual({});
  });
  it("works with no storage at all", () => {
    expect(load(null).history).toEqual([]);
    expect(() => save(load(null), null)).not.toThrow();
  });
  it("tracks the best endless run", () => {
    let s = load(null);
    s = recordRun(s, run("endless", "", [50, 50]));
    s = recordRun(s, run("endless", "", [10]));
    expect(s.bestEndless).toEqual({ total: 100, count: 2 });
    expect(s.history).toHaveLength(2);
  });
  it("sums a run", () => {
    expect(runTotal(run("pack", "p1", [1, 2, 3]))).toBe(6);
  });
});
