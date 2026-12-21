import { describe, expect, it } from "vitest";
import type { Answer, PromptData, Turn } from "../src/engine/types";
import {
  DAY,
  PROMPT_SIM,
  addTurn,
  buildSession,
  dueCount,
  emptyBank,
  findEdge,
  grade,
  interference,
  loadBank,
  priority,
  recordConfusion,
  saveBank,
  setSims,
  spread,
  targetsFor,
  topInterference,
} from "../src/engine/bank";

const A = (w: string, s: number, z: number): Answer => ({ w, k: w, z, d: `meaning of ${w}`, ex: "", pos: "n", syn: [], s });
const lens: PromptData = {
  id: "lens",
  text: "something with a lens",
  pack: "things",
  kind: "category",
  gem: "endoscope",
  answers: [A("camera", 5, 5), A("telescope", 30, 3.8), A("microscope", 45, 3.4), A("periscope", 70, 2.6), A("arthroscope", 85, 1.6), A("endoscope", 80, 2.4)],
};
const turn = (key: string | null, score: number): Turn => ({
  promptId: "lens", text: lens.text, key, typed: key, word: key, score, misses: [], ms: 5000,
});
const T0 = 1_000_000_000_000;

describe("word bank", () => {
  it("teaches the gem and better learnable words, never your own answer", () => {
    const t = targetsFor(turn("camera", 5), lens).map((a) => a.k);
    expect(t[0]).toBe("endoscope");
    expect(t).toContain("arthroscope");
    expect(t).not.toContain("camera");
    expect(t.length).toBeLessThanOrEqual(3);
    expect(targetsFor(turn("endoscope", 80), lens).map((a) => a.k)).toEqual(["arthroscope"]);
  });

  it("records interference from the word you said to the words you missed", () => {
    const { bank, added } = addTurn(emptyBank(), turn("camera", 5), lens, T0);
    expect(added.map((c) => c.k)).toContain("endoscope");
    const e = findEdge(bank, "camera", "endoscope")!;
    expect(e).toMatchObject({ misses: 1, sim: PROMPT_SIM, source: "prompt" });
    expect(bank.habits.camera.n).toBe(1);
    const again = addTurn(bank, turn("camera", 5), lens, T0 + 1).bank;
    expect(findEdge(again, "camera", "endoscope")!.misses).toBe(2);
    expect(Object.keys(again.cards).length).toBe(Object.keys(bank.cards).length);
    expect(interference(again, "endoscope")).toBeGreaterThan(interference(bank, "endoscope"));
  });

  it("does not change the bank it was given", () => {
    const b0 = emptyBank();
    addTurn(b0, turn("camera", 5), lens, T0);
    expect(b0.cards).toEqual({});
  });

  it("a blank turn still adds words but no edges", () => {
    const { bank } = addTurn(emptyBank(), turn(null, 0), lens, T0);
    expect(Object.keys(bank.cards).length).toBeGreaterThan(0);
    expect(bank.edges).toEqual([]);
  });

  it("puts interfered words first and gives them shorter intervals", () => {
    let { bank } = addTurn(emptyBank(), turn("camera", 5), lens, T0);
    bank = setSims(bank, [{ a: "camera", b: "endoscope", sim: 0.9 }, { a: "camera", b: "arthroscope", sim: 0.2 }]);
    expect(priority(bank, bank.cards.endoscope, T0)).toBeGreaterThan(priority(bank, bank.cards.arthroscope, T0));
    const three = (k: string) => grade(grade(grade(bank, k, 2, T0), k, 2, T0 + DAY), k, 2, T0 + 3 * DAY);
    const after = three("endoscope");
    const plain = three("arthroscope");
    expect(after.cards.endoscope.ivl).toBeLessThan(plain.cards.arthroscope.ivl);
  });

  it("schedules with spaced repetition and relearns forgotten words", () => {
    let { bank } = addTurn(emptyBank(), turn(null, 0), lens, T0);
    bank = grade(bank, "endoscope", 2, T0);
    expect(bank.cards.endoscope.due).toBe(T0 + DAY);
    expect(dueCount(bank, T0)).toBe(Object.keys(bank.cards).length - 1);
    bank = grade(bank, "endoscope", 0, T0 + DAY);
    expect(bank.cards.endoscope.ivl).toBe(0);
    expect(bank.cards.endoscope.lapses).toBe(1);
    expect(bank.cards.endoscope.due - (T0 + DAY)).toBeLessThan(DAY);
  });

  it("confused words come back together as one contrast question", () => {
    let { bank } = addTurn(emptyBank(), turn(null, 0), lens, T0);
    bank = recordConfusion(bank, "arthroscope", "arthroscope", "endoscope", T0);
    const items = buildSession(bank, T0 + 1);
    expect(items.find((i) => i.kind === "contrast")).toEqual({ kind: "contrast", k: "endoscope", foils: ["arthroscope"], level: 2 });
    expect(items.filter((i) => i.k === "arthroscope")).toEqual([]);
  });

  it("picks the question type from mastery", () => {
    let { bank } = addTurn(emptyBank(), turn(null, 0), lens, T0);
    const first = buildSession(bank, T0 + 1);
    expect(first.every((i) => i.kind === "contrast" && i.level === 1)).toBe(true);
    bank = grade(bank, "endoscope", 0, T0); // forgotten: due again soon, now seen once
    const again = buildSession(bank, T0 + DAY).find((i) => i.k === "endoscope")!;
    expect(["recall", "teach"]).toContain(again.kind);
  });

  it("keeps similar words apart when the order allows", () => {
    const { bank } = addTurn(emptyBank(), turn("camera", 5), lens, T0);
    bank.edges.push({ a: "endoscope", b: "arthroscope", aw: "endoscope", sim: 0.9, source: "ai", misses: 0, confusions: 0, at: T0 });
    const out = spread(bank, [
      { kind: "recall", k: "endoscope" },
      { kind: "recall", k: "arthroscope" },
      { kind: "recall", k: "periscope" },
      { kind: "recall", k: "x" },
    ]);
    expect(out.map((i) => i.k)).toEqual(["endoscope", "periscope", "x", "arthroscope"]);
  });

  it("lists the strongest interference pairs", () => {
    const { bank } = addTurn(emptyBank(), turn("camera", 5), lens, T0);
    const top = topInterference(bank, 2);
    expect(top[0]).toMatchObject({ a: "camera", aw: "camera" });
    expect(top[0].bw).toBeTruthy();
  });

  it("saves and loads, and ignores broken data", () => {
    const m = new Map<string, string>();
    const kv = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const { bank } = addTurn(emptyBank(), turn("camera", 5), lens, T0);
    saveBank(bank, kv);
    expect(loadBank(kv)).toEqual(bank);
    m.set("longtail:bank:v1", "{oops");
    expect(loadBank(kv)).toEqual(emptyBank());
  });
});
