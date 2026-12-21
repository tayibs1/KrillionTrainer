import type { Answer } from "../engine/types";
import { tierFor } from "../engine/tiers";

const POS: Record<string, string> = { n: "noun", v: "verb", a: "adjective", r: "adverb" };

/** How familiar a word is, from its zipf frequency, in words a player understands. */
export function familiarity(z: number): string {
  if (z >= 5) return "everyday word";
  if (z >= 4) return "very familiar";
  if (z >= 3) return "familiar";
  if (z >= 2) return "known to keen readers";
  if (z >= 1) return "rare in everyday text";
  return "almost never written";
}

export function TierBadge({ score }: { score: number }) {
  const t = tierFor(score);
  return <span className={`badge t-${t.id}`}>{t.name}</span>;
}

/** Full detail for one word: meaning, example, other words, rarity. */
export default function WordCard({ a, tag }: { a: Answer; tag?: string }) {
  return (
    <div className={`wordcard t-border-${tierFor(a.s).id}`}>
      <div className="wc-head">
        <span className="wc-word">{a.w}</span>
        <span className="wc-pos">{POS[a.pos] ?? ""}</span>
        {tag && <span className={`badge ${tag === "gem" ? "gem" : "you"}`}>{tag === "gem" ? "◆ gem" : tag}</span>}
        <span className="wc-score">
          {a.s} <TierBadge score={a.s} />
        </span>
      </div>
      <p className="wc-def">{a.d}</p>
      {a.ex && <p className="wc-ex">“{a.ex}”</p>}
      <p className="wc-meta">
        {familiarity(a.z)}
        {a.syn.length > 0 && <> · also: {a.syn.join(", ")}</>}
      </p>
    </div>
  );
}
