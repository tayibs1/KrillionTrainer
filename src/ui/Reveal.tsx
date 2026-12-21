import { useState } from "react";
import type { PromptData, Turn } from "../engine/types";
import { tierFor, worthLearning } from "../engine/tiers";
import { SECONDS_PER_PROMPT } from "../engine/daily";
import TailCurve, { type Marker } from "./TailCurve";
import WordCard from "./WordCard";
import DeepDive from "./DeepDive";
import SemanticMaps from "./SemanticMap";
import { targetsFor } from "../engine/bank";

/** The screen after each prompt: what you scored, what it means, and what you could have said. */
export default function Reveal({
  turn,
  data,
  onNext,
  nextLabel,
  onEnd,
}: {
  turn: Turn;
  data: PromptData;
  onNext: () => void;
  nextLabel: string;
  onEnd?: () => void;
}) {
  const [dive, setDive] = useState(false);
  const yours = turn.key ? data.answers.find((a) => a.k === turn.key) : undefined;
  const gem = data.gem ? data.answers.find((a) => a.k === data.gem) : undefined;
  // Usable words that would have beaten your score.
  const better = worthLearning(
    data.answers.filter((a) => a.s > turn.score && a.k !== gem?.k),
    3,
  );
  const tier = tierFor(turn.score);
  const targets = targetsFor(turn, data);

  const markers: Marker[] = [];
  if (gem && gem.k !== yours?.k) markers.push({ score: gem.s, label: `◆ ${gem.w}`, kind: "gem" });
  if (yours) markers.push({ score: yours.s, label: yours.w, kind: "you" });

  return (
    <section className="reveal">
      <div className="card result">
        <p className="prompt-pre">{data.text}</p>
        {yours ? (
          <h3>
            You said <span className={`t-text-${tier.id}`}>{yours.w}</span> · {turn.score} points
          </h3>
        ) : (
          <h3>{turn.ms >= SECONDS_PER_PROMPT * 1000 - 100 ? "Time ran out" : "You passed"}</h3>
        )}
        {yours && turn.typed && turn.typed.toLowerCase() !== yours.w.toLowerCase() && (
          <p className="muted small">
            You typed “{turn.typed}”, counted as <strong>{yours.w}</strong>.
          </p>
        )}
        {turn.misses.length > 0 && (
          <p className="muted small">Not on the list: {turn.misses.map((m) => `“${m}”`).join(", ")}</p>
        )}
        <TailCurve markers={markers} />
        {yours && <WordCard a={yours} tag="your answer" />}
      </div>

      {(gem || better.length > 0) && (
        <div className="card">
          <h3>{yours ? "Rarer words you could have said" : "Words you could have said"}</h3>
          <div className="dd-learn-grid">
            {gem && gem.k !== yours?.k && <WordCard a={gem} tag="gem" />}
            {better.map((a) => (
              <WordCard key={a.k} a={a} />
            ))}
          </div>
        </div>
      )}

      {targets.length > 0 && (
        <>
          <SemanticMaps targets={targets} data={data} said={yours?.w} />
          <p className="muted small bank-note">
            {targets.map((t) => t.w).join(", ")} {targets.length === 1 ? "is" : "are"} in your <a href="#/review">review bank</a>{" "}
            now. Words you crowd out with an easy answer come back first.
          </p>
        </>
      )}

      <div className="reveal-actions">
        <button className="btn" onClick={() => setDive((d) => !d)} aria-expanded={dive}>
          {dive ? "Close deep dive" : `Deep dive · all ${data.answers.length.toLocaleString()} answers`}
        </button>
        {onEnd && (
          <button className="btn ghost" onClick={onEnd}>
            End run
          </button>
        )}
        <button className="btn primary" onClick={onNext}>
          {nextLabel}
        </button>
      </div>

      {dive && (
        <div className="card">
          <DeepDive data={data} yourKey={turn.key} showLearn={false} />
        </div>
      )}
    </section>
  );
}
