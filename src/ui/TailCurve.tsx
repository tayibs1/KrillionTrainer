import { tierFor } from "../engine/tiers";

export interface Marker {
  score: number;
  label: string;
  kind: "you" | "gem" | "other";
}

const W = 300;
const PAD = 6;

/** y of the long-tail curve at x in [0, 1]: tall on the left (obvious), flat on the right (rare). */
function curveY(x: number, h: number): number {
  const top = 8;
  const bottom = h - 14;
  return bottom - (bottom - top) * Math.exp(-x * 4.2);
}

/**
 * The long tail: the obvious words sit in the tall head on the left, rare words in the
 * flat tail on the right. Markers show where answers landed.
 */
export default function TailCurve({
  markers,
  height = 90,
  decorative = false,
}: {
  markers: Marker[];
  height?: number;
  decorative?: boolean;
}) {
  const h = height;
  const pts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = i / 60;
    pts.push(`${(PAD + x * (W - 2 * PAD)).toFixed(1)},${curveY(x, h).toFixed(1)}`);
  }
  const line = `M${pts.join(" L")}`;
  const area = `${line} L${W - PAD},${h - 14} L${PAD},${h - 14} Z`;
  const label = markers.length
    ? `Rarity curve. ${markers.map((m) => `${m.label}: ${m.score} points`).join(". ")}`
    : "A long-tail curve";

  return (
    <svg
      className="tail"
      viewBox={`0 0 ${W} ${h}`}
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
    >
      <defs>
        <linearGradient id="tailfill" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="var(--t-obvious)" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="var(--t-uncommon)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--t-legend)" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#tailfill)" />
      <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.5" />
      {!decorative && (
        <>
          <text x={PAD} y={h - 2} className="tail-axis">
            obvious
          </text>
          <text x={W - PAD} y={h - 2} className="tail-axis" textAnchor="end">
            legendary
          </text>
        </>
      )}
      {markers.map((m, i) => {
        const x = Math.min(Math.max(m.score, 0), 100) / 100;
        const cx = PAD + x * (W - 2 * PAD);
        const cy = curveY(x, h);
        const color = m.kind === "gem" ? "var(--gem)" : `var(--t-${tierFor(m.score).id})`;
        return (
          <g key={i}>
            <line x1={cx} x2={cx} y1={cy} y2={h - 14} stroke={color} strokeDasharray="2 2" />
            <circle cx={cx} cy={cy} r={m.kind === "you" ? 6 : 4.5} fill={color} stroke="var(--paper)" strokeWidth="2" />
            <text
              x={Math.min(Math.max(cx, 30), W - 30)}
              y={Math.max(cy - 10, 10)}
              className={`tail-label ${m.kind}`}
              textAnchor="middle"
            >
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
