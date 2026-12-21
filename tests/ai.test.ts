import { describe, expect, it } from "vitest";
import { parseJSON } from "../src/ai/client";
import { claimTask, diagnoseTask, distractTask, gradeTask, mapTask, simsTask } from "../src/ai/tasks";
import { mockReply } from "../tools/ai-mock";

describe("parseJSON", () => {
  it("reads JSON wrapped in fences and chatter", () => {
    expect(parseJSON('Sure!\n```json\n{"a": {"b": "x}"}, "c": 1}\n```\nHope it helps')).toEqual({ a: { b: "x}" }, c: 1 });
  });
  it("fails on replies without JSON", () => {
    expect(() => parseJSON("no idea")).toThrow();
    expect(() => parseJSON('{"a": 1')).toThrow();
  });
});

describe("task checks", () => {
  it("rejects replies with the wrong shape", () => {
    expect(mapTask.check({ neighbors: [] }, { word: "x", def: "", prompt: "", pool: [] })).toBeNull();
    expect(gradeTask.check({ score: 5, feedback: "x" }, { word: "", def: "", claim: "", answer: "" })).toBeNull();
    expect(distractTask.check({ options: [{ w: "endoscope", def: "same word" }] }, { word: "endoscope", def: "", level: 1, pool: [] })).toBeNull();
  });
  it("cleans replies: clamps similarity, drops unknown pairs, trims lists", () => {
    const out = simsTask.check(
      { pairs: [{ a: "Camera", b: "endoscope", sim: 1.7 }, { a: "x", b: "y", sim: 0.2 }] },
      { prompt: "p", pairs: [{ a: "camera", b: "endoscope" }] },
    );
    expect(out).toEqual([{ a: "camera", b: "endoscope", sim: 1 }]);
    const m = mapTask.check(
      { cue: "c", neighbors: [{ w: "a", why: "b" }, { w: "", why: "z" }], broader: ["x", "y", "z", "w"], falseFriends: "bad" },
      { word: "x", def: "", prompt: "", pool: [] },
    )!;
    expect(m.neighbors).toEqual([{ w: "a", why: "b" }]);
    expect(m.broader).toHaveLength(3);
    expect(m.falseFriends).toEqual([]);
  });
  it("prompts mention the inputs", () => {
    const u = mapTask.user({ word: "endoscope", def: "a medical tube", prompt: "something with a lens", said: "camera", pool: ["camera"] });
    expect(u).toContain("endoscope");
    expect(u).toContain('said "camera"');
  });
});

describe("mock replies pass the real checks", () => {
  const cases = [
    [mapTask, { word: "endoscope", def: "d", prompt: "p", said: "camera", pool: ["camera", "periscope"] }],
    [simsTask, { prompt: "p", pairs: [{ a: "camera", b: "endoscope" }] }],
    [distractTask, { word: "endoscope", def: "d", level: 2, pool: ["camera", "periscope", "endoscope", "lens"] }],
    [claimTask, { word: "endoscope", def: "d", neighbors: ["periscope"] }],
    [gradeTask, { word: "endoscope", def: "a medical viewing tube", claim: "c", answer: "a tube doctors use for viewing" }],
    [diagnoseTask, { stats: {} }],
  ] as const;
  for (const [task, input] of cases) {
    it(task.name, () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((task.check as any)(parseJSON(mockReply(task.name, input)), input)).not.toBeNull();
    });
  }
});
