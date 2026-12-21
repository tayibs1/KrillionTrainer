import type { DataIndex } from "../engine/types";
import { PROMPTS_PER_RUN } from "../engine/daily";

export default function Packs({ index }: { index: DataIndex }) {
  return (
    <main className="page">
      <header className="bar">
        <a href="#/" className="back">
          ← Long Tail
        </a>
        <span className="bar-title">Themed packs</span>
        <span />
      </header>
      <p className="muted">
        Each pack run is {PROMPTS_PER_RUN} prompts from one theme. Play as often as you like; prompts you saw recently come
        last.
      </p>
      <div className="packs">
        {index.packs.map((p) => (
          <a key={p.id} className="mode" href={`#/pack/${p.id}`}>
            <strong>{p.name}</strong>
            <span>{p.blurb}</span>
            <span className="muted small">{p.count} prompts</span>
          </a>
        ))}
      </div>
    </main>
  );
}
