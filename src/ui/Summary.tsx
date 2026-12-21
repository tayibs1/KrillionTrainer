import { useEffect, useState } from "react";
import type { DataIndex, PromptData, Run } from "../engine/types";
import { runTotal } from "../engine/storage";
import { MAX_PER_PROMPT, tierFor } from "../engine/tiers";
import { dayNumber } from "../engine/daily";
import { loadPrompt } from "../engine/data";
import DeepDive from "./DeepDive";
import { TierBadge } from "./WordCard";

/** For the copied result: a rising spectrum, one square per prompt. */
const SQUARE: Record<string, string> = {
  obvious: "⬜",
  common: "🟨",
  uncommon: "🟩",
  rare: "🟦",
  deep: "🟪",
  legend: "🟧",
};

export function shareText(run: Run, packName?: string): string {
  const total = runTotal(run);
  const max = run.turns.length * MAX_PER_PROMPT;
  const head =
    run.mode === "daily"
      ? `Long Tail · day #${dayNumber(run.ref)}`
      : run.mode === "pack"
        ? `Long Tail · ${packName ?? run.ref} pack`
        : `Long Tail · endless`;
  const squares = run.turns.map((t) => (t.key ? SQUARE[tierFor(t.score).id] : "⬛")).join("");
  return `${head}\n${total} / ${max}\n${squares}`;
}

function verdict(avg: number): string {
  if (avg >= 80) return "Deep in the tail. Superb range.";
  if (avg >= 60) return "Rare finds. You are reaching past the obvious.";
  if (avg >= 40) return "Solid. Now push one step rarer each time.";
  if (avg >= 20) return "Mostly common picks. Use the deep dives to stock up.";
  return "A warm-up. Read the words worth learning below.";
}

export default function Summary({
  run,
  index,
  onPlayAgain,
}: {
  run: Run;
  index: DataIndex;
  onPlayAgain?: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, PromptData>>({});
  const [copied, setCopied] = useState(false);
  const total = runTotal(run);
  const n = run.turns.length;
  const avg = n ? total / n : 0;
  const packName = index.packs.find((p) => p.id === run.ref)?.name;

  // gems and deep dives need each prompt's data
  useEffect(() => {
    for (const t of run.turns) {
      loadPrompt(t.promptId)
        .then((lp) => setData((d) => (d[t.promptId] ? d : { ...d, [t.promptId]: lp.data })))
        .catch(() => undefined);
    }
  }, [run.turns]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(run, packName));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (n === 0) {
    return (
      <section className="card center">
        <p>No prompts answered in this run.</p>
        <a className="btn" href="#/">
          Home
        </a>
      </section>
    );
  }

  return (
    <section className="summary">
      <div className="card center">
        <p className="prompt-pre">{run.mode === "daily" ? `Day #${dayNumber(run.ref)}` : run.mode === "pack" ? `${packName} pack` : "Endless run"}</p>
        <p className="big-total">
          {total}
          <span className="muted"> / {n * MAX_PER_PROMPT}</span>
        </p>
        <p className="squares" aria-hidden>
          {run.turns.map((t, i) => (
            <span key={i} className={`sq ${t.key ? `t-${tierFor(t.score).id}` : "none"}`} title={`${t.score}`} />
          ))}
        </p>
        <p>{verdict(avg)}</p>
        <div className="reveal-actions center">
          <button className="btn" onClick={copy}>
            {copied ? "Copied ✓" : "Copy result"}
          </button>
          {onPlayAgain && (
            <button className="btn primary" onClick={onPlayAgain}>
              Play again
            </button>
          )}
          <a className="btn ghost" href="#/">
            Home
          </a>
        </div>
      </div>

      <div className="card">
        <h3>Your answers</h3>
        <ol className="turns">
          {run.turns.map((t, i) => {
            const d = data[t.promptId];
            const gem = d?.gem ? d.answers.find((a) => a.k === d.gem) : undefined;
            const isOpen = open === `${i}`;
            return (
              <li key={i} className="turn">
                <div className="turn-row">
                  <span className="turn-prompt">{t.text}</span>
                  <span className="turn-word">{t.word ?? <span className="muted">—</span>}</span>
                  <span className="turn-score">
                    {t.score} {t.key && <TierBadge score={t.score} />}
                  </span>
                </div>
                {gem && gem.k !== t.key && (
                  <p className="muted small">
                    ◆ gem: <strong>{gem.w}</strong> ({gem.s}) — {gem.d}
                  </p>
                )}
                <button className="btn small" onClick={() => setOpen(isOpen ? null : `${i}`)} disabled={!d} aria-expanded={isOpen}>
                  {isOpen ? "Close deep dive" : "Deep dive"}
                </button>
                {isOpen && d && <DeepDive data={d} yourKey={t.key} />}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
