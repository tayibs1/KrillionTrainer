import { useMemo, useState } from "react";
import type { Answer, PromptData } from "../engine/types";
import { mapTask } from "../ai/tasks";
import { useAiStatus, useAiTask } from "../ai/useAi";
import { TierBadge } from "./WordCard";

/**
 * The words around a word you missed: what to think of next time, what it is easily confused
 * with, what is broader and narrower, and look-alikes that mean something else.
 * Without AI it shows the nearest answers from the word list.
 */
export default function SemanticMaps({ targets, data, said }: { targets: Answer[]; data: PromptData; said?: string }) {
  const [sel, setSel] = useState(0);
  const status = useAiStatus();
  const target = targets[Math.min(sel, targets.length - 1)];
  if (!target) return null;
  return (
    <div className="card smap-card">
      <h3>Build the path to these words</h3>
      <p className="muted small">
        You don't lack the words, you lack a quick route to them. Each map gives you a cue to think of next time, and the
        words that get in the way.
      </p>
      <div className="chips">
        {targets.map((t, i) => (
          <button key={t.k} className={`chip ${i === sel ? "on" : ""}`} onClick={() => setSel(i)}>
            {t.w}
          </button>
        ))}
      </div>
      <OneMap key={target.k} target={target} data={data} said={said} aiOn={!!status?.on} aiKnown={status !== null} />
    </div>
  );
}

function OneMap({
  target,
  data,
  said,
  aiOn,
  aiKnown,
}: {
  target: Answer;
  data: PromptData;
  said?: string;
  aiOn: boolean;
  aiKnown: boolean;
}) {
  const pool = useMemo(() => nearest(data.answers, target, 30).map((a) => a.w), [data, target]);
  const input = useMemo(
    () => ({ word: target.w, def: target.d, prompt: data.text, said, pool }),
    [target, data.text, said, pool],
  );
  const ai = useAiTask(mapTask, input, aiOn);
  const offline = useMemo(() => nearest(data.answers, target, 5), [data, target]);

  return (
    <div className="smap">
      <div className="smap-centre">
        <strong>{target.w}</strong> <TierBadge score={target.s} />
        <p className="small">{target.d}</p>
      </div>

      {ai.data ? (
        <>
          <p className="smap-cue">
            <span className="smap-k">next time</span> {ai.data.cue}
          </p>
          {ai.data.contrast && (
            <p className="smap-line">
              <span className="smap-k">vs. {said ?? "the obvious"}</span> {ai.data.contrast}
            </p>
          )}
          <div className="smap-grid">
            <Quad title="Easily confused with" items={ai.data.neighbors.map((n) => [n.w, n.why])} />
            <Quad title="Look-alikes (false friends)" items={ai.data.falseFriends.map((n) => [n.w, n.means])} />
            <Quad title="Broader" items={ai.data.broader.map((w) => [w, ""])} />
            <Quad title="Narrower" items={ai.data.narrower.map((w) => [w, ""])} />
          </div>
        </>
      ) : (
        <>
          {ai.loading && <p className="muted small">The AI is mapping “{target.w}”…</p>}
          {ai.error && <p className="error small">AI map failed: {ai.error}</p>}
          <div className="smap-grid">
            <Quad
              title="Nearest answers on the list"
              items={offline.map((a) => [a.w, `${a.s} pts · ${a.d.slice(0, 70)}${a.d.length > 70 ? "…" : ""}`])}
            />
            {target.syn.length > 0 && <Quad title="Same meaning" items={target.syn.map((w) => [w, ""])} />}
          </div>
          {aiKnown && !aiOn && (
            <p className="muted small">
              Connect AI for retrieval cues, confusable words and false friends: see <a href="#/coach">Coach &amp; AI</a>.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Quad({ title, items }: { title: string; items: string[][] }) {
  if (!items.length) return null;
  return (
    <div className="smap-quad">
      <p className="smap-k">{title}</p>
      <ul>
        {items.map(([w, t]) => (
          <li key={w}>
            <strong>{w}</strong>
            {t && <span className="muted"> · {t}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Answers to the same prompt with the closest scores: the words that compete in memory. */
export function nearest(answers: Answer[], target: Answer, n: number): Answer[] {
  return answers
    .filter((a) => a.k !== target.k)
    .sort((a, b) => Math.abs(a.s - target.s) - Math.abs(b.s - target.s) || a.k.localeCompare(b.k))
    .slice(0, n);
}
