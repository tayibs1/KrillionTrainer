import type { DataIndex } from "../engine/types";
import type { Saved } from "../engine/storage";
import { runTotal } from "../engine/storage";
import { PROMPTS_PER_RUN, SECONDS_PER_PROMPT, dayNumber, today } from "../engine/daily";
import { MAX_PER_PROMPT } from "../engine/tiers";
import TailCurve from "./TailCurve";
import { dueCount, type Bank } from "../engine/bank";
import { depthFor, formatDepth } from "../engine/geology";
import { useAiStatus } from "../ai/useAi";

export default function Home({ index, saved, bank }: { index: DataIndex; saved: Saved; bank: Bank }) {
  const ai = useAiStatus();
  const due = dueCount(bank, Date.now());
  const words = Object.keys(bank.cards).length;
  const day = today();
  const run = saved.daily[day];
  const done = run?.finished;
  const total = run ? runTotal(run) : 0;
  const answers = index.prompts.reduce((n, p) => n + p.n, 0);
  const daysPlayed = Object.values(saved.daily).filter((r) => r.finished).length;

  return (
    <main className="page home">
      <header className="hero">
        <TailCurve markers={[]} height={70} decorative />
        <h1 className="logo">Long Tail</h1>
        <p className="tagline">name the word nobody else reaches for</p>
      </header>

      <section className="card how">
        <h2>How to play</h2>
        <ol>
          <li>
            {PROMPTS_PER_RUN} prompts a day, the same for everyone on this app.
          </li>
          <li>{SECONDS_PER_PROMPT} seconds to name one thing that fits.</li>
          <li>
            Obvious answers score little. Rare ones score up to {MAX_PER_PROMPT}, and every point digs your stone 20 m
            deeper.
          </li>
          <li>Not on the list? Keep trying until the clock runs out.</li>
          <li>After each answer, dive into every word you could have said, with its meaning.</li>
          <li>The rare words you missed go into your review bank, scheduled by what crowds them out.</li>
          <li>One daily run per day. Endless and packs are for practice.</li>
        </ol>
      </section>

      <div className="actions">
        <a className="btn primary big" href="#/daily">
          {done
            ? `Today's dig: ${formatDepth(depthFor(total))} · review`
            : run
              ? "Continue today's dig"
              : "Start today's dig"}
        </a>
        <span className="muted small">Day #{dayNumber(day)}</span>
      </div>

      <nav className="modes">
        <a className="mode" href="#/endless">
          <strong>Endless ∞</strong>
          <span>Prompt after prompt, until you stop.</span>
          {saved.bestEndless && (
            <span className="muted small">
              Best: {saved.bestEndless.total} in {saved.bestEndless.count}
            </span>
          )}
        </a>
        <a className="mode" href="#/packs">
          <strong>Themed packs</strong>
          <span>Drill one area: animals, synonyms, word parts…</span>
        </a>
        <a className="mode" href="#/review">
          <strong>Review{due > 0 ? ` · ${due} due` : ""}</strong>
          <span>Your missed rare words, most crowded-out first.</span>
          <span className="muted small">{words} saved</span>
        </a>
        <a className="mode" href="#/coach">
          <strong>Coach &amp; AI</strong>
          <span>Where you go blank, and which easy words block the rare ones.</span>
          <span className="muted small">AI: {ai === null ? "…" : ai.on ? (ai.mode === "mock" ? "mock" : "on") : "off"}</span>
        </a>
        <a className="mode" href="#/archive">
          <strong>Archive ⟲</strong>
          <span>Play or review any past day.</span>
          {daysPlayed > 0 && <span className="muted small">{daysPlayed} played</span>}
        </a>
      </nav>

      <footer className="foot muted small">
        {index.prompts.length} prompts · {answers.toLocaleString()} answers with meanings · rarity from wordfreq, meanings from
        WordNet 3.0. Progress is saved in this browser only.
      </footer>
    </main>
  );
}
