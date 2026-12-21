import type { DataIndex } from "../engine/types";
import type { Saved } from "../engine/storage";
import { runTotal } from "../engine/storage";
import { PROMPTS_PER_RUN, SECONDS_PER_PROMPT, dayNumber, today } from "../engine/daily";
import { MAX_PER_PROMPT } from "../engine/tiers";
import TailCurve from "./TailCurve";

export default function Home({ index, saved }: { index: DataIndex; saved: Saved }) {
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
          <li>Obvious answers score little. Rare ones score up to {MAX_PER_PROMPT}.</li>
          <li>Not on the list? Keep trying until the clock runs out.</li>
          <li>After each answer, dive into every word you could have said, with its meaning.</li>
          <li>One daily run per day. Endless and packs are for practice.</li>
        </ol>
      </section>

      <div className="actions">
        <a className="btn primary big" href="#/daily">
          {done ? `Today's run: ${total} / ${PROMPTS_PER_RUN * MAX_PER_PROMPT} · review` : run ? "Continue today's run" : "Start today's run"}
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
