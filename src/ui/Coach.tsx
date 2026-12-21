import { useMemo, useState } from "react";
import type { DataIndex } from "../engine/types";
import type { Saved } from "../engine/storage";
import { playerStats } from "../engine/coach";
import { dueCount, type Bank } from "../engine/bank";
import { diagnoseTask, type Diagnosis } from "../ai/tasks";
import { aiStatus, runTask } from "../ai/client";
import { useAiStatus } from "../ai/useAi";

const KIND: Record<string, string> = { category: "categories", shades: "shades of meaning", ways: "ways to do", pattern: "word parts" };

export default function Coach({ saved, index, bank }: { saved: Saved; index: DataIndex; bank: Bank }) {
  const stats = useMemo(() => playerStats(saved, index, bank), [saved, index, bank]);
  const status = useAiStatus();
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [recheck, setRecheck] = useState(0);

  const diagnose = async () => {
    setBusy(true);
    setErr(null);
    try {
      setDiag(await runTask(diagnoseTask, { stats }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <header className="bar">
        <a href="#/" className="back">
          ← Long Tail
        </a>
        <span className="bar-title">Coach &amp; AI</span>
        <span />
      </header>

      <AiPanel key={recheck} onRecheck={() => void aiStatus(true).then(() => setRecheck((x) => x + 1))} />

      <section className="card">
        <h3>Where you go blank</h3>
        {stats.prompts === 0 ? (
          <p className="muted">Play a few prompts and your patterns show up here.</p>
        ) : (
          <>
            <p>
              {stats.prompts} prompt{stats.prompts === 1 ? "" : "s"} · average <strong>{stats.avg}</strong> points · blank on {stats.blankRate}% · answer
              after {stats.avgSeconds} s on average
            </p>
            <table className="stats">
              <thead>
                <tr>
                  <th>Pack</th>
                  <th>Prompts</th>
                  <th>Average</th>
                  <th>Blanks</th>
                </tr>
              </thead>
              <tbody>
                {stats.packs.map((p) => (
                  <tr key={p.pack}>
                    <td>
                      <a href={`#/pack/${p.pack}`}>{p.name}</a>
                    </td>
                    <td>{p.prompts}</td>
                    <td>{p.avg}</td>
                    <td>{p.blanks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">
              Weakest first. By prompt type:{" "}
              {stats.kinds.map((k) => `${KIND[k.kind] ?? k.kind} ${k.avg}`).join(" · ")}
            </p>
          </>
        )}
      </section>

      <section className="card">
        <h3>Words that crowd out rarer ones</h3>
        {stats.interference.length === 0 ? (
          <p className="muted">Nothing yet. When you give an easy answer, the rare words it blocked show up here.</p>
        ) : (
          <ul className="interf">
            {stats.interference.map((e) => (
              <li key={`${e.said}>${e.missed}`}>
                <span className="said">{e.said}</span> <span className="muted">blocked</span> <strong>{e.missed}</strong>
                <span className="muted small">
                  {" "}
                  · {e.times}× · similarity {e.sim}
                </span>
              </li>
            ))}
          </ul>
        )}
        {stats.comfort.length > 0 && (
          <p className="small">
            <span className="smap-k">your comfort words</span>
            {stats.comfort.map((c) => `${c.w} (${c.n}×)`).join(", ")}
          </p>
        )}
        <p>
          <a className="btn" href="#/review">
            Review {dueCount(bank, Date.now())} due word{dueCount(bank, Date.now()) === 1 ? "" : "s"} ▸
          </a>
        </p>
      </section>

      <section className="card">
        <h3>AI diagnosis</h3>
        <p className="muted small">
          Sends the summary above (no personal data) to your freellmapi router. It uses the “fusion” model when available:
          several free models draft a diagnosis and a judge model merges them.
        </p>
        <button className="btn primary" onClick={diagnose} disabled={!status?.on || busy || stats.prompts === 0}>
          {busy ? "Thinking… (fusion can take a minute)" : "Diagnose my blanks"}
        </button>
        {!status?.on && <p className="muted small">Connect AI first (see above).</p>}
        {err && <p className="error small">{err}</p>}
        {diag && (
          <div className="diag">
            <p className="smap-cue">{diag.summary}</p>
            {diag.patterns.map((p) => (
              <div key={p.name} className="smap-quad">
                <p>
                  <strong>{p.name}</strong>
                </p>
                <p className="small">
                  <span className="smap-k">evidence</span>
                  {p.evidence}
                </p>
                <p className="small">
                  <span className="smap-k">drill</span>
                  {p.drill}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function AiPanel({ onRecheck }: { onRecheck: () => void }) {
  const s = useAiStatus();
  return (
    <section className="card">
      <h3>
        AI: {s === null ? "checking…" : s.on ? (s.mode === "mock" ? "on (mock replies)" : "connected to freellmapi") : "off"}
      </h3>
      {s?.on ? (
        <p className="muted small">
          {s.mode === "mock"
            ? "FREELLM_MOCK=1 is set: replies are canned examples marked [mock]. Remove it from .env.local to use real models."
            : "The AI maps missed words, rates how strongly words interfere, writes near-miss choices, plays a student for you to correct, and diagnoses your blanks. Answers are cached in this browser."}
        </p>
      ) : (
        <>
          <p className="muted small">
            Everything works without AI. With it, every word you miss gets a retrieval cue and a map of the words that get in
            the way. Setup (free, runs on your machine):
          </p>
          <ol className="small">
            <li>
              Install freellmapi (Docker or the Windows desktop app) from github.com/tashfeenahmed/freellmapi and open its
              dashboard at http://localhost:3001.
            </li>
            <li>Add free provider keys on its Keys page, then copy the unified key from the page header.</li>
            <li>
              Copy <code>.env.example</code> to <code>.env.local</code> in this project and paste the key into{" "}
              <code>FREELLM_API_KEY</code>.
            </li>
            <li>
              Restart <code>npm run dev</code>, then check again.
            </li>
          </ol>
          {s?.reason && <p className="muted small">Status: {REASON[s.reason] ?? s.reason}</p>}
        </>
      )}
      <button className="btn small" onClick={onRecheck}>
        Check again
      </button>
    </section>
  );
}

const REASON: Record<string, string> = {
  "no-key": "no FREELLM_API_KEY in .env.local",
  "bad-key": "freellmapi refused the key",
  unreachable: "freellmapi is not running at FREELLM_URL",
  "no-server": "the AI bridge only runs with npm run dev or npm run preview",
};
