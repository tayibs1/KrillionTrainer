import type { Saved } from "../engine/storage";
import { runTotal } from "../engine/storage";
import { FIRST_DAY, PROMPTS_PER_RUN, dayNumber, daysBetween, today } from "../engine/daily";
import { MAX_PER_PROMPT } from "../engine/tiers";

export default function Archive({ saved }: { saved: Saved }) {
  const days = daysBetween(FIRST_DAY, today());
  const max = PROMPTS_PER_RUN * MAX_PER_PROMPT;
  return (
    <main className="page">
      <header className="bar">
        <a href="#/" className="back">
          ← Long Tail
        </a>
        <span className="bar-title">Archive</span>
        <span />
      </header>
      <p className="muted">Every daily run so far. Play the ones you missed, or review your answers and deep dives.</p>
      <ul className="archive">
        {days.map((d) => {
          const run = saved.daily[d];
          const state = run?.finished ? `${runTotal(run)} / ${max}` : run ? `in progress (${run.turns.length}/${PROMPTS_PER_RUN})` : "not played";
          return (
            <li key={d}>
              <a href={`#/daily/${d}`} className={`arch ${run?.finished ? "played" : ""}`}>
                <span className="arch-num">#{dayNumber(d)}</span>
                <span className="arch-date">{d}</span>
                <span className="arch-state">{state}</span>
                <span className="arch-go">{run?.finished ? "review" : "play"} ▸</span>
              </a>
            </li>
          );
        })}
      </ul>
      {saved.history.length > 0 && (
        <>
          <h3>Recent practice runs</h3>
          <ul className="archive">
            {saved.history.slice(0, 15).map((r) => (
              <li key={r.id} className="arch">
                <span className="arch-num">{r.mode === "pack" ? r.ref : "endless"}</span>
                <span className="arch-date">{new Date(r.startedAt).toLocaleDateString()}</span>
                <span className="arch-state">
                  {runTotal(r)} / {r.turns.length * MAX_PER_PROMPT}
                </span>
                <span />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
