/**
 * Checks the generated data in public/data against the rules the game relies on.
 * Run `npm run data` first if public/data is missing.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { normalizeKey, AnswerIndex } from "../src/engine/match";
import { dailyPrompts, daysBetween } from "../src/engine/daily";
import type { DataIndex, PromptData } from "../src/engine/types";

const dir = join(__dirname, "..", "public", "data");
const hasData = existsSync(join(dir, "index.json"));

describe.skipIf(!hasData)("generated data", () => {
  const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf-8")) as DataIndex;
  const files = readdirSync(join(dir, "p")).filter((f) => f.endsWith(".json"));
  const prompts = new Map<string, PromptData>(
    files.map((f) => [f.replace(/\.json$/, ""), JSON.parse(readFileSync(join(dir, "p", f), "utf-8")) as PromptData]),
  );

  it("has one file per index entry and no strays", () => {
    expect(index.prompts.length).toBeGreaterThan(100);
    expect(new Set(index.prompts.map((p) => p.id)).size).toBe(index.prompts.length);
    expect([...prompts.keys()].sort()).toEqual(index.prompts.map((p) => p.id).sort());
  });

  it("every pack has prompts and every prompt has a known pack", () => {
    const packIds = new Set(index.packs.map((p) => p.id));
    for (const p of index.prompts) expect(packIds.has(p.pack)).toBe(true);
    for (const pack of index.packs) {
      expect(pack.count).toBe(index.prompts.filter((p) => p.pack === pack.id).length);
      expect(pack.count).toBeGreaterThanOrEqual(7);
    }
  });

  it("every answer is well formed, unique, sorted, and keyed like the game keys it", () => {
    for (const meta of index.prompts) {
      const p = prompts.get(meta.id)!;
      expect(p.id).toBe(meta.id);
      expect(p.answers.length).toBe(meta.n);
      expect(p.answers.length).toBeGreaterThanOrEqual(10);
      const keys = new Set<string>();
      let last = -1;
      for (const a of p.answers) {
        expect(a.k, `${p.id}: ${a.w}`).toBe(normalizeKey(a.w));
        expect(a.k.length).toBeGreaterThanOrEqual(3);
        expect(keys.has(a.k), `${p.id}: duplicate ${a.k}`).toBe(false);
        keys.add(a.k);
        expect(Number.isInteger(a.s) && a.s >= 0 && a.s <= 100).toBe(true);
        expect(a.s).toBeGreaterThanOrEqual(last);
        last = a.s;
        expect(a.d.length).toBeGreaterThan(0);
        expect(Array.isArray(a.syn)).toBe(true);
      }
      if (p.gem !== null) expect(keys.has(p.gem), `${p.id}: gem ${p.gem}`).toBe(true);
    }
  });

  it("the prompt's own head word is never an answer", () => {
    const heads: Record<string, string> = { fish: "fish", bird: "bird", "way-walk": "walk", happy: "happy", tree: "tree" };
    for (const [id, head] of Object.entries(heads)) {
      const p = prompts.get(id);
      if (p) expect(p.answers.some((a) => a.k === head), id).toBe(false);
    }
  });

  it("known answers are accepted and score sensibly", () => {
    const check = (id: string, word: string) => {
      const p = prompts.get(id)!;
      const m = new AnswerIndex(p.answers).match(word);
      expect(m, `${id}: ${word}`).not.toBeNull();
      return m!.answer.s;
    };
    expect(check("fish", "salmon")).toBeLessThan(check("fish", "barracuda"));
    expect(check("way-walk", "stroll")).toBeLessThan(check("way-walk", "perambulate"));
    expect(check("happy", "glad")).toBeLessThan(check("happy", "blithe"));
    check("dog-breed", "beagle");
    check("dog-breed", "beagles");
    check("wp-ology", "etymology");
  });

  it("accepts every answer players expect (tools/expected.py)", () => {
    const expected = JSON.parse(readFileSync(join(__dirname, "fixtures", "expected.json"), "utf-8")) as Record<string, string[]>;
    const missing: string[] = [];
    for (const [id, words] of Object.entries(expected)) {
      const p = prompts.get(id);
      expect(p, `expected.py names unknown prompt ${id}`).toBeDefined();
      const idx = new AnswerIndex(p!.answers);
      for (const w of words) {
        const m = idx.match(w);
        if (!m || m.kind === "typo") missing.push(`${id}: ${w}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("every day in the next year gets 7 distinct prompts", () => {
    for (const day of daysBetween("2026-12-01", "2027-12-31")) {
      const ids = dailyPrompts(index.prompts, day);
      expect(new Set(ids).size).toBe(7);
      for (const id of ids) expect(prompts.has(id)).toBe(true);
    }
  });
});
