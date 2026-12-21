import { describe, expect, it } from "vitest";
import { simulate, startFall, stepBody } from "../src/engine/physics";
import {
  LANDMARKS,
  METRES_PER_POINT,
  STRATA,
  crossed,
  deepestPassed,
  depthFor,
  formatDepth,
  strataGradient,
  stratumAt,
  tierLines,
} from "../src/engine/geology";

describe("physics", () => {
  it("lands exactly on the target for every drop size", () => {
    for (const pts of [1, 3, 10, 25, 50, 75, 100]) {
      const to = 500 + pts * METRES_PER_POINT;
      const r = simulate(500, to);
      expect(r.body.phase, `${pts} pts`).toBe("rest");
      expect(r.body.y).toBe(to);
    }
  });

  it("takes between 0.4 and 4 seconds, longer for longer drops", () => {
    const short = simulate(0, depthFor(5)).seconds;
    const long = simulate(0, depthFor(100)).seconds;
    expect(short).toBeGreaterThan(0.4);
    expect(long).toBeLessThan(4);
    expect(long).toBeGreaterThan(short);
  });

  it("only bobs a little past the target", () => {
    for (const pts of [5, 40, 100]) {
      const to = depthFor(pts);
      expect(simulate(0, to).overshoot).toBeLessThan(Math.max(8, to * 0.05));
    }
  });

  it("does not move for a zero-point answer", () => {
    const b = startFall(300, 300);
    expect(b.phase).toBe("rest");
    expect(stepBody(b, 1 / 60)).toBe(b);
  });

  it("gives the same landing at 30 and 144 frames per second", () => {
    expect(simulate(0, 1200, 1 / 30).body.y).toBe(1200);
    expect(simulate(0, 1200, 1 / 144).body.y).toBe(1200);
  });

  it("clamps huge frame gaps", () => {
    const b = stepBody(startFall(0, 2000), 5);
    expect(b.t).toBeCloseTo(1 / 20);
    expect(b.y).toBeLessThan(2000);
  });
});

describe("geology", () => {
  it("lists landmarks and strata in depth order", () => {
    for (let i = 1; i < LANDMARKS.length; i++) expect(LANDMARKS[i].depth).toBeGreaterThan(LANDMARKS[i - 1].depth);
    for (let i = 1; i < STRATA.length; i++) expect(STRATA[i].top).toBeGreaterThan(STRATA[i - 1].top);
  });
  it("a perfect daily run reaches the 14,000 m landmark", () => {
    expect(depthFor(700)).toBe(14000);
    expect(deepestPassed(14000)?.depth).toBe(14000);
  });
  it("finds the stratum at a depth", () => {
    expect(stratumAt(0).name).toBe("topsoil");
    expect(stratumAt(1000).name).toBe("shale");
    expect(stratumAt(50000).name).toBe("mantle");
  });
  it("reports landmarks crossed in one drop", () => {
    expect(crossed(0, 400).map((l) => l.depth)).toEqual([58, 330]);
    expect(crossed(330, 330)).toEqual([]);
  });
  it("draws tier lines below the start", () => {
    const lines = tierLines(1000);
    expect(lines[0]).toEqual({ depth: 1000 + 20 * METRES_PER_POINT, label: "COMMON · 20", tier: "common" });
    expect(lines[lines.length - 1].tier).toBe("legend");
  });
  it("builds a gradient with a band per stratum", () => {
    const g = strataGradient(14000, 0.5);
    expect(g.startsWith("linear-gradient(to bottom,")).toBe(true);
    expect(g.match(/#/g)!.length).toBe(2 * STRATA.filter((s) => s.top < 14000).length);
  });
  it("formats depths", () => {
    expect(formatDepth(12262.4)).toBe("12,262 m");
  });
});
