/**
 * The dig: every point drops your stone METRES_PER_POINT metres. A full daily run (700 points)
 * reaches 14,000 m, just past the deepest hole people have drilled. Landmark depths are real,
 * rounded (general knowledge; see wiki/decisions/dig-theme.md).
 */
import { TIERS } from "./tiers";

export const METRES_PER_POINT = 20;

export interface Landmark {
  depth: number;
  text: string;
}

export const LANDMARKS: Landmark[] = [
  { depth: 58, text: "deepest London Underground station · 58 m" },
  { depth: 330, text: "as deep as the Eiffel Tower is tall · 330 m" },
  { depth: 828, text: "as deep as the Burj Khalifa is tall · 828 m" },
  { depth: 1400, text: "Boulby, Britain's deepest mine · ~1,400 m" },
  { depth: 1800, text: "the Grand Canyon at its deepest · ~1,800 m" },
  { depth: 2200, text: "Veryovkina, the deepest known cave · ~2,200 m" },
  { depth: 2300, text: "rock above the Gotthard Base Tunnel · 2,300 m" },
  { depth: 4000, text: "Mponeng, the deepest gold mine · ~4,000 m" },
  { depth: 8849, text: "as deep as Everest is tall · 8,849 m" },
  { depth: 10935, text: "as deep as the Mariana Trench · ~10,900 m" },
  { depth: 12262, text: "Kola Superdeep Borehole, the deepest hole ever dug · 12,262 m" },
  { depth: 14000, text: "a perfect run ends here · 14,000 m" },
  { depth: 35000, text: "the Moho: crust meets mantle (typical) · ~35 km" },
  { depth: 100000, text: "the tectonic plates end · ~100 km" },
];

export interface Stratum {
  top: number;
  name: string;
  color: string;
}

/** Bands of rock from the surface down. Colours are stylised. */
export const STRATA: Stratum[] = [
  { top: 0, name: "topsoil", color: "#4a3224" },
  { top: 3, name: "subsoil", color: "#6b4a32" },
  { top: 25, name: "clay", color: "#80603f" },
  { top: 150, name: "sandstone", color: "#9a7b52" },
  { top: 700, name: "shale", color: "#6d655a" },
  { top: 1600, name: "limestone", color: "#827b6c" },
  { top: 3200, name: "granite", color: "#5c534f" },
  { top: 7500, name: "deep crust", color: "#433533" },
  { top: 14000, name: "lower crust", color: "#33221f" },
  { top: 35000, name: "mantle", color: "#4a1a10" },
];

export function stratumAt(depth: number): Stratum {
  let s = STRATA[0];
  for (const x of STRATA) if (depth >= x.top) s = x;
  return s;
}

/** CSS gradient with hard stops, one band per stratum, for a world `maxDepth` metres tall. */
export function strataGradient(maxDepth: number, pxPerM: number): string {
  const stops: string[] = [];
  STRATA.filter((s) => s.top < maxDepth).forEach((s, i, arr) => {
    const from = s.top * pxPerM;
    const to = (arr[i + 1]?.top ?? maxDepth) * pxPerM;
    stops.push(`${s.color} ${from.toFixed(0)}px`, `${s.color} ${to.toFixed(0)}px`);
  });
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

export function depthFor(points: number): number {
  return points * METRES_PER_POINT;
}

/** Tier lines drawn below the stone while it falls: the depth each tier starts at. */
export function tierLines(start: number): { depth: number; label: string; tier: string }[] {
  return TIERS.filter((t) => t.min > 0).map((t) => ({
    depth: start + depthFor(t.min),
    label: `${t.name.toUpperCase()} · ${t.min}`,
    tier: t.id,
  }));
}

/** The deepest landmark at or above `depth`, if any. */
export function deepestPassed(depth: number): Landmark | undefined {
  let found: Landmark | undefined;
  for (const l of LANDMARKS) if (l.depth <= depth) found = l;
  return found;
}

/** Landmarks crossed when falling from `from` to `to` (both in metres). */
export function crossed(from: number, to: number): Landmark[] {
  return LANDMARKS.filter((l) => l.depth > from && l.depth <= to);
}

export function formatDepth(m: number): string {
  return `${Math.round(m).toLocaleString("en-GB")} m`;
}
