import { useEffect, useRef, type ReactNode } from "react";
import { startFall, stepBody, type Body } from "../engine/physics";
import { LANDMARKS, STRATA, crossed, formatDepth, tierLines, type Landmark } from "../engine/geology";

/** One answer falling: from the depth before the answer to the depth after it. */
export interface Drop {
  id: number;
  from: number;
  to: number;
  word: string;
  tier: string;
}

/** An earlier answer, left in the rock where it landed. */
export interface Fossil {
  depth: number;
  word: string;
  tier: string;
}

export const TIER_COLOR: Record<string, string> = {
  obvious: "#c9c1b2",
  common: "#9fd06f",
  uncommon: "#55d0c3",
  rare: "#7fb0ff",
  deep: "#c39bff",
  legend: "#ff9356",
};

const MONO = "ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace";
/** How much of the world is on screen: 800 m per screen height. */
const SCREENS_PER_KM = 1.25;

interface Particle {
  x: number; // px
  y: number; // m
  vx: number; // px/s
  vy: number; // m/s
  life: number; // s left
  size: number;
  color: string;
}

function hash2(a: number, b: number): number {
  let x = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amt * 255)));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function DigScene({
  restDepth,
  drop,
  fossils,
  anchor,
  stoneTier,
  onLanded,
  onCross,
  hud,
  children,
}: {
  /** where the stone rests when nothing is falling (metres) */
  restDepth: number;
  drop: Drop | null;
  fossils: Fossil[];
  /** where the stone sits on screen at rest, 0 = top, 1 = bottom */
  anchor: number;
  /** tier colour of the resting stone, or null for plain rock */
  stoneTier: string | null;
  onLanded: (id: number) => void;
  onCross?: (l: Landmark) => void;
  hud: { score: number; squares: (string | null)[] | null; label: string; muted: boolean; onMute: () => void };
  children?: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const depthRef = useRef<HTMLSpanElement>(null);
  const props = useRef({ restDepth, drop, fossils, anchor, stoneTier, onLanded, onCross });
  props.current = { restDepth, drop, fossils, anchor, stoneTier, onLanded, onCross };

  const st = useRef({
    body: null as Body | null,
    dropId: -1,
    y: restDepth,
    cam: Number.NaN,
    particles: [] as Particle[],
    lastT: 0,
    w: 0,
    h: 0,
    dpr: 1,
    shown: -1,
    flash: 0,
    time: 0,
  });

  // A new drop starts the fall.
  useEffect(() => {
    const s = st.current;
    if (!drop || drop.id === s.dropId) return;
    s.dropId = drop.id;
    if (drop.to <= drop.from || reducedMotion()) {
      s.body = null;
      s.y = drop.to;
      s.flash = drop.to > drop.from ? 0.6 : 0;
      const id = drop.id;
      queueMicrotask(() => props.current.onLanded(id));
      return;
    }
    s.y = drop.from;
    s.body = startFall(drop.from, drop.to);
  }, [drop]);

  // Size the canvas to its box.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      const s = st.current;
      s.w = r.width;
      s.h = r.height;
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(r.width * s.dpr);
      canvas.height = Math.round(r.height * s.dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // The animation loop: physics, camera, particles, drawing.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;

    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const s = st.current;
      const P = props.current;
      // real time since the last frame, capped so a tab coming back does not jump
      const dt = s.lastT ? Math.min((t - s.lastT) / 1000, 0.25) : 0;
      s.lastT = t;
      s.time += dt;
      if (!s.w || !s.h) return;
      const pxPerM = (s.h * SCREENS_PER_KM) / 1000;
      const hM = s.h / pxPerM;
      const cx = Math.round(s.w * 0.5);

      // physics
      if (s.body) {
        const prev = s.y;
        // fixed small steps, so the fall keeps real time even at a low frame rate
        for (let left = dt; left > 1e-6 && s.body.phase !== "rest"; left -= 1 / 120) {
          s.body = stepBody(s.body, Math.min(left, 1 / 120));
        }
        s.y = s.body.y;
        for (const l of crossed(prev, s.y)) P.onCross?.(l);
        if (s.body.phase === "fall" && s.body.v > 20) {
          const n = Math.min(4, 1 + Math.floor(s.body.v / 600));
          for (let i = 0; i < n; i++) {
            s.particles.push({
              x: cx + (Math.random() - 0.5) * 14,
              y: s.y - 4 / pxPerM,
              vx: (Math.random() - 0.5) * 140,
              vy: -(Math.random() * 90 + 30) / pxPerM,
              life: 0.6 + Math.random() * 0.5,
              size: Math.random() < 0.3 ? 3 : 2,
              color: shade(stratum(s.y).color, 0.12 + Math.random() * 0.15),
            });
          }
        }
        if (s.body.phase === "rest") {
          const id = s.dropId;
          s.body = null;
          s.flash = 0.6;
          for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI;
            const sp = 60 + Math.random() * 160;
            s.particles.push({
              x: cx,
              y: s.y,
              vx: Math.cos(a) * sp,
              vy: (-Math.sin(a) * sp) / pxPerM,
              life: 0.5 + Math.random() * 0.6,
              size: 2 + Math.round(Math.random() * 2),
              color: shade(stratum(s.y).color, 0.2),
            });
          }
          P.onLanded(id);
        }
      } else {
        s.y = P.restDepth;
      }

      // camera: follow the stone down while it falls, ease to the anchor at rest
      const target = s.body ? Math.max(s.cam, s.y - 0.5 * hM) : s.y - P.anchor * hM;
      if (Number.isNaN(s.cam)) s.cam = target;
      else if (s.body) s.cam = target;
      else s.cam += (target - s.cam) * (1 - Math.exp(-dt * 4));

      // particles
      const gm = 700 / pxPerM;
      s.particles = s.particles.filter((p) => (p.life -= dt) > 0).slice(-400);
      for (const p of s.particles) {
        p.vy += gm * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      s.flash = Math.max(0, s.flash - dt);

      // HUD depth (only touch the DOM when the number changes)
      const shown = Math.round(s.y);
      if (shown !== s.shown && depthRef.current) {
        s.shown = shown;
        depthRef.current.textContent = formatDepth(shown);
      }

      draw(ctx, s, P, pxPerM, hM, cx);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="dig" ref={wrapRef}>
      <canvas ref={canvasRef} className="dig-canvas" aria-hidden="true" />
      <div className="dig-hud">
        <a className="dig-btn" href="#/" aria-label="Back to home" title="Home">
          ☰
        </a>
        <div className="dig-box">
          <span className="dig-k">depth</span>
          <span className="dig-v" ref={depthRef}>
            {formatDepth(restDepth)}
          </span>
        </div>
        <div className="dig-prog">
          {hud.squares && (
            <span className="dig-squares">
              {hud.squares.map((t, i) => (
                <span key={i} className={`dsq ${t ?? ""}`} />
              ))}
            </span>
          )}
          <span className="dig-k">{hud.label}</span>
        </div>
        <div className="dig-box right">
          <span className="dig-k">score</span>
          <span className="dig-v score">{hud.score}</span>
        </div>
        <button
          className="dig-btn"
          type="button"
          onClick={hud.onMute}
          aria-label={hud.muted ? "Turn sound on" : "Turn sound off"}
          title={hud.muted ? "Sound off" : "Sound on"}
        >
          {hud.muted ? "♪̸" : "♪"}
        </button>
      </div>
      {children}
    </div>
  );
}

function stratum(depth: number) {
  let x = STRATA[0];
  for (const s of STRATA) if (depth >= s.top) x = s;
  return x;
}

type State = {
  y: number;
  cam: number;
  w: number;
  h: number;
  dpr: number;
  body: Body | null;
  particles: Particle[];
  flash: number;
  time: number;
};
type Props = {
  drop: Drop | null;
  fossils: Fossil[];
  stoneTier: string | null;
};

function draw(ctx: CanvasRenderingContext2D, s: State, P: Props, pxPerM: number, hM: number, cx: number) {
  const { w, h } = s;
  ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  const Y = (m: number) => Math.round((m - s.cam) * pxPerM);
  const top = s.cam;
  const bottom = s.cam + hM;

  // sky
  if (top < 0) {
    const g = ctx.createLinearGradient(0, 0, 0, Y(0));
    g.addColorStop(0, "#d9c7a7");
    g.addColorStop(1, "#f1e4c8");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, Y(0));
    // sun and far hills
    ctx.fillStyle = "#f6d58a";
    ctx.beginPath();
    ctx.arc(w * 0.8, Y(0) - 70, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c3ab86";
    ctx.beginPath();
    ctx.moveTo(0, Y(0));
    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, Y(0) - 18 - 14 * Math.sin(x / 90) - 8 * Math.sin(x / 37));
    ctx.lineTo(w, Y(0));
    ctx.fill();
  }

  // strata
  for (let i = 0; i < STRATA.length; i++) {
    const a = Math.max(top, STRATA[i].top, 0);
    const b = Math.min(bottom, STRATA[i + 1]?.top ?? Infinity);
    if (b <= a) continue;
    ctx.fillStyle = STRATA[i].color;
    ctx.fillRect(0, Y(a), w, Y(b) - Y(a) + 1);
    // a darker seam on each boundary
    if (STRATA[i].top > 0 && STRATA[i].top >= top) {
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, Y(STRATA[i].top), w, 3);
    }
  }

  // rock texture, anchored to the world so it scrolls with the camera
  const cell = 26 / pxPerM;
  const r0 = Math.floor(Math.max(0, top) / cell);
  const r1 = Math.ceil(bottom / cell);
  for (let r = r0; r <= r1; r++) {
    const ym = r * cell;
    const col = stratum(ym).color;
    for (let c = 0; c * 26 < w; c++) {
      const v = hash2(r, c);
      if (v > 0.22) continue;
      ctx.fillStyle = shade(col, v < 0.11 ? 0.07 : -0.07);
      const sx = c * 26 + Math.floor(hash2(c, r) * 20);
      ctx.fillRect(sx, Y(ym) + Math.floor(v * 80) % 20, v < 0.05 ? 6 : 3, v < 0.05 ? 3 : 3);
    }
  }

  // fossils and pebbles: ambient life in the rock
  const band = 260;
  for (let r = Math.floor(Math.max(0, top) / band); r <= Math.ceil(bottom / band); r++) {
    const v = hash2(r, 991);
    if (v > 0.55 || r === 0) continue;
    const fx = 30 + hash2(r, 17) * (w - 110);
    if (Math.abs(fx - cx) < 60) continue;
    const fy = Y(r * band + hash2(r, 5) * band);
    const depth = r * band;
    ctx.strokeStyle = "rgba(255,240,220,0.13)";
    ctx.fillStyle = "rgba(255,240,220,0.10)";
    ctx.lineWidth = 2;
    if (depth > 600 && depth < 7500 && v < 0.3) ammonite(ctx, fx, fy, 7 + v * 20);
    else if (depth < 200) roots(ctx, fx, fy);
    else pebble(ctx, fx, fy, 4 + v * 10);
  }

  // darkness grows with depth
  const dark = (m: number) => Math.min(0.55, Math.max(0, m) / 26000);
  const dg = ctx.createLinearGradient(0, Math.max(0, Y(0)), 0, h);
  dg.addColorStop(0, `rgba(10,6,4,${dark(Math.max(0, top))})`);
  dg.addColorStop(1, `rgba(10,6,4,${dark(bottom)})`);
  ctx.fillStyle = dg;
  ctx.fillRect(0, Math.max(0, Y(0)), w, h);

  // the borehole
  const holeTop = Math.max(Y(0), -10);
  const holeBot = Y(s.y);
  if (holeBot > holeTop) {
    ctx.fillStyle = "#140e0a";
    ctx.fillRect(cx - 9, holeTop, 18, holeBot - holeTop);
    ctx.fillStyle = "rgba(255,230,200,0.07)";
    ctx.fillRect(cx - 9, holeTop, 2, holeBot - holeTop);
    ctx.fillRect(cx + 7, holeTop, 2, holeBot - holeTop);
  }

  // surface: grass and the drilling rig
  if (top < 30) {
    const g0 = Y(0);
    ctx.fillStyle = "#6f8a3f";
    ctx.fillRect(0, g0 - 3, w, 5);
    rig(ctx, cx, g0, s.time);
  }

  // landmarks: left side
  ctx.font = `12px ${MONO}`;
  ctx.textBaseline = "middle";
  for (const l of LANDMARKS) {
    if (l.depth < top - 20 || l.depth > bottom + 20) continue;
    const y = Y(l.depth);
    const passed = s.y >= l.depth;
    ctx.fillStyle = passed ? "rgba(255,236,205,0.85)" : "rgba(255,236,205,0.5)";
    ctx.fillRect(14, y, 22, 1);
    const maxW = cx - 70;
    ctx.fillText(fit(ctx, l.text, maxW), 42, y);
  }

  // earlier answers, left in the rock
  ctx.font = `bold 12px ${MONO}`;
  for (const f of P.fossils) {
    if (f.depth < top - 20 || f.depth > bottom + 20) continue;
    const y = Y(f.depth);
    const label = f.word.toUpperCase();
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(20,14,10,0.7)";
    ctx.fillRect(cx + 16, y - 10, tw + 14, 20);
    ctx.fillStyle = TIER_COLOR[f.tier] ?? "#ddd";
    ctx.fillRect(cx + 16, y - 10, 3, 20);
    ctx.fillText(label, cx + 25, y);
    ctx.fillStyle = TIER_COLOR[f.tier] ?? "#ddd";
    ctx.fillRect(cx - 5, y - 2, 10, 4);
  }

  // tier lines for the current drop
  if (P.drop && P.drop.to >= P.drop.from) {
    ctx.font = `bold 12px ${MONO}`;
    ctx.textBaseline = "bottom";
    for (const line of tierLines(P.drop.from)) {
      if (line.depth < top - 20 || line.depth > bottom + 20) continue;
      const y = Y(line.depth);
      const passed = s.y >= line.depth;
      const col = TIER_COLOR[line.tier];
      ctx.globalAlpha = passed ? 1 : 0.45;
      ctx.fillStyle = col;
      for (let x = Math.round(w * 0.1); x < w * 0.86; x += 12) ctx.fillRect(x, y, 7, passed ? 2 : 1);
      ctx.textAlign = "right";
      ctx.fillText(line.label, Math.round(w * 0.86), y - 4);
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }
    ctx.textBaseline = "middle";
  }

  // depth ruler: right side
  const rx = w - 30;
  ctx.fillStyle = "rgba(255,236,205,0.35)";
  ctx.fillRect(rx, Math.max(0, Y(0)), 1, h);
  const major = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((m) => m * pxPerM >= 70) ?? 50000;
  const minor = major / 5;
  ctx.font = `11px ${MONO}`;
  ctx.textAlign = "right";
  for (let m = Math.max(0, Math.floor(top / minor) * minor); m <= bottom; m += minor) {
    const y = Y(m);
    const isMajor = m % major === 0;
    ctx.fillRect(rx - (isMajor ? 10 : 5), y, isMajor ? 10 : 5, 1);
    if (isMajor && Math.abs(y - Y(s.y)) > 22) ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, rx - 14, y);
  }
  // "you" marker on the ruler
  const yy = Y(s.y);
  ctx.fillStyle = "#ff6f7d";
  ctx.beginPath();
  ctx.moveTo(rx + 1, yy);
  ctx.lineTo(rx + 9, yy - 6);
  ctx.lineTo(rx + 9, yy + 6);
  ctx.fill();
  ctx.font = `bold 11px ${MONO}`;
  ctx.fillText("YOU", rx - 14, yy - 12);
  ctx.textAlign = "left";

  // particles
  for (const p of s.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Y(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // landing flash
  if (s.flash > 0) {
    const k = 1 - s.flash / 0.6;
    ctx.strokeStyle = `rgba(255,240,210,${0.6 * (1 - k)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, yy, 10 + k * 70, 0, Math.PI * 2);
    ctx.stroke();
  }

  // the stone
  const falling = !!s.body;
  const tier = falling || P.drop ? P.drop?.tier ?? P.stoneTier : P.stoneTier;
  const col = tier ? TIER_COLOR[tier] : "#d8cfc0";
  nugget(ctx, cx, yy, col, falling || s.flash > 0 ? 22 : 10, s.time);
  if (P.drop && P.drop.word && (falling || s.flash > 0 || P.drop.to === s.y)) {
    const label = `“${P.drop.word.toUpperCase()}”`;
    ctx.font = `bold 15px ${MONO}`;
    const tw = ctx.measureText(label).width;
    const bx = Math.min(cx + 24, w - 50 - tw);
    ctx.fillStyle = "rgba(20,14,10,0.85)";
    ctx.fillRect(bx, yy - 15, tw + 20, 30);
    ctx.fillStyle = col;
    ctx.fillRect(bx, yy + 13, tw + 20, 2);
    ctx.fillText(label, bx + 10, yy);
  }
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (maxW < 40) return "";
  if (ctx.measureText(text).width <= maxW) return text;
  // drop the figure after the dot first, then truncate
  const short = text.split(" · ")[0];
  if (ctx.measureText(short).width <= maxW) return short;
  let t = short;
  while (t.length > 4 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

function nugget(ctx: CanvasRenderingContext2D, x: number, y: number, col: string, glow: number, time: number) {
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = glow + Math.sin(time * 3) * 3;
  ctx.fillStyle = col;
  // a chunky 7-sided pixel stone
  ctx.beginPath();
  const pts = [
    [-8, -3], [-4, -9], [4, -9], [9, -4], [8, 5], [2, 9], [-6, 8],
  ];
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py)));
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(x - 4, y - 6, 4, 3);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + 1, y + 3, 6, 3);
  ctx.restore();
}

function rig(ctx: CanvasRenderingContext2D, cx: number, g: number, time: number) {
  ctx.save();
  ctx.fillStyle = "#2b211b";
  ctx.strokeStyle = "#2b211b";
  ctx.lineWidth = 3;
  // derrick legs and braces
  ctx.beginPath();
  ctx.moveTo(cx - 26, g);
  ctx.lineTo(cx - 6, g - 86);
  ctx.moveTo(cx + 26, g);
  ctx.lineTo(cx + 6, g - 86);
  for (const k of [0.25, 0.5, 0.75]) {
    const y = g - 86 * k;
    const half = 26 - 20 * k;
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half - 3, y - 18);
  }
  ctx.stroke();
  // crown, cable and platform
  ctx.fillRect(cx - 10, g - 92, 20, 7);
  ctx.fillRect(cx - 1, g - 85, 2, 80);
  ctx.fillRect(cx - 34, g - 10, 68, 6);
  // hut
  ctx.fillRect(cx + 40, g - 26, 34, 26);
  ctx.fillStyle = "#e7d3a8";
  ctx.fillRect(cx + 47, g - 19, 8, 7);
  // pennant
  const flap = Math.sin(time * 4) * 2;
  ctx.fillStyle = "#d9603b";
  ctx.beginPath();
  ctx.moveTo(cx + 2, g - 108);
  ctx.lineTo(cx + 24, g - 102 + flap);
  ctx.lineTo(cx + 2, g - 96);
  ctx.fill();
  ctx.fillStyle = "#2b211b";
  ctx.fillRect(cx, g - 110, 2, 20);
  ctx.restore();
}

function ammonite(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 6; a += 0.3) {
    const rr = (r * a) / (Math.PI * 6);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function pebble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roots(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - 20);
  ctx.quadraticCurveTo(x + 6, y - 6, x - 2, y + 10);
  ctx.moveTo(x + 2, y - 4);
  ctx.quadraticCurveTo(x + 10, y + 2, x + 14, y + 12);
  ctx.stroke();
}
