/**
 * The falling stone. Pure and frame-rate independent, so it can be tested.
 *
 * 1. Fall: gravity with quadratic drag, so the stone speeds up to a terminal velocity.
 *    The terminal velocity scales with the distance, so a long drop and a short one both
 *    take one to three seconds.
 * 2. Brake: when the stopping distance at the braking rate reaches the distance left, it brakes.
 * 3. Settle: an under-damped spring makes it bob once and come to rest on the target.
 */

export type Phase = "fall" | "settle" | "rest";

export interface Body {
  /** depth in metres (positive = down) */
  y: number;
  /** velocity in metres per second */
  v: number;
  target: number;
  phase: Phase;
  /** terminal velocity for this drop */
  vt: number;
  /** gravity for this drop */
  g: number;
  /** seconds since the drop started */
  t: number;
}

const SETTLE_K = 70; // spring stiffness (1/s^2)
const SETTLE_ZETA = 0.42; // damping ratio: < 1 bobs once
const REST_EPS = 0.05;

export function startFall(from: number, to: number): Body {
  const dist = Math.max(0, to - from);
  const vt = Math.max(120, dist * 1.1);
  const g = Math.max(400, vt * 1.8);
  return { y: from, v: 0, target: to, phase: dist < 0.5 ? "rest" : "fall", vt, g, t: 0 };
}

/** Advance one step. dt is clamped so a background tab cannot make the stone jump. */
export function stepBody(b: Body, dtIn: number): Body {
  if (b.phase === "rest") return b;
  const dt = Math.min(Math.max(dtIn, 0), 1 / 20);
  let { y, v } = b;
  let phase: Phase = b.phase;
  const remaining = b.target - y;

  if (phase === "fall") {
    const brake = b.g * 1.4;
    let a = b.g * (1 - (v / b.vt) ** 2);
    if ((v * v) / (2 * brake) >= remaining) a = -brake;
    v += a * dt;
    y += v * dt;
    // Hand over to the spring near the target (or if braking stopped it a touch short).
    if (b.target - y <= Math.max(0.5, b.vt * 0.004) || v <= 0) {
      phase = "settle";
      v = Math.max(v, 0) * 0.35; // keep a little momentum for the bob
    }
  } else {
    const c = 2 * SETTLE_ZETA * Math.sqrt(SETTLE_K);
    const scale = Math.max(1, b.vt / 120); // bob is relative to the drop size
    const x = (y - b.target) / scale;
    const vs = v / scale;
    const a = -SETTLE_K * x - c * vs;
    const nv = (vs + a * dt) * scale;
    y += nv * dt;
    v = nv;
    if (Math.abs(y - b.target) / scale < REST_EPS && Math.abs(v) / scale < REST_EPS * 4) {
      y = b.target;
      v = 0;
      phase = "rest";
    }
  }
  return { ...b, y, v, phase, t: b.t + dt };
}

/** Run a drop to the end at a fixed step. For tests and for estimating durations. */
export function simulate(from: number, to: number, dt = 1 / 60, maxSeconds = 20) {
  let b = startFall(from, to);
  let maxY = b.y;
  let steps = 0;
  while (b.phase !== "rest" && b.t < maxSeconds) {
    b = stepBody(b, dt);
    maxY = Math.max(maxY, b.y);
    steps++;
  }
  return { body: b, seconds: b.t, overshoot: maxY - to, steps };
}
