import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Answer, DataIndex, Mode, Run, Turn } from "../engine/types";
import type { Saved } from "../engine/storage";
import { runTotal } from "../engine/storage";
import { loadPrompt, type LoadedPrompt } from "../engine/data";
import { PROMPTS_PER_RUN, SECONDS_PER_PROMPT, dailyPrompts, dayNumber, packPrompts, pickMixed, today } from "../engine/daily";
import { MAX_PER_PROMPT } from "../engine/tiers";
import Reveal from "./Reveal";
import Summary from "./Summary";

type Phase = "intro" | "playing" | "reveal" | "summary";

const LIMIT_MS = SECONDS_PER_PROMPT * 1000;

function newRun(mode: Mode, refId: string, index: DataIndex, saved: Saved): Run {
  const recent = new Set(saved.recent);
  const seed = `${mode}:${refId}:${Date.now()}`;
  let promptIds: string[];
  if (mode === "daily") promptIds = dailyPrompts(index.prompts, refId);
  else if (mode === "pack") promptIds = packPrompts(index.prompts, refId, PROMPTS_PER_RUN, seed, recent);
  else promptIds = pickMixed(index.prompts, 1, seed, recent);
  return { id: seed, mode, ref: refId, startedAt: Date.now(), promptIds, turns: [], finished: false };
}

export default function Game({
  mode,
  refId,
  index,
  saved,
  onRun,
  onRestart,
}: {
  mode: Mode;
  refId: string;
  index: DataIndex;
  saved: Saved;
  onRun: (run: Run) => void;
  /** start a fresh game on the same route */
  onRestart: () => void;
}) {
  // A daily run that was started before is resumed (or reviewed, if finished).
  const [run, setRun] = useState<Run>(() =>
    mode === "daily" && saved.daily[refId] ? structuredClone(saved.daily[refId]) : newRun(mode, refId, index, saved),
  );
  const [phase, setPhase] = useState<Phase>(() => (run.finished ? "summary" : "intro"));
  const [loaded, setLoaded] = useState<Record<string, LoadedPrompt>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  // per-prompt play state
  const [input, setInput] = useState("");
  const [misses, setMisses] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ kind: "miss" | "typo"; text: string } | null>(null);
  const [pending, setPending] = useState<Answer | null>(null);
  const [shaking, setShaking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const startRef = useRef(0);
  const doneRef = useRef(true);
  const revealAtRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const current = run.promptIds[run.turns.length];
  const currentData = current ? loaded[current] : undefined;
  const total = runTotal(run);
  const lastTurn = run.turns[run.turns.length - 1];
  const packName = index.packs.find((p) => p.id === refId)?.name ?? refId;

  // Load every prompt in the run (daily/pack: all 7 up front, so play never waits).
  useEffect(() => {
    for (const id of run.promptIds) {
      if (loaded[id]) continue;
      loadPrompt(id)
        .then((lp) => setLoaded((prev) => (prev[id] ? prev : { ...prev, [id]: lp })))
        .catch((e: Error) => setLoadError(e.message));
    }
  }, [run.promptIds, loaded]);

  const startPrompt = useCallback(() => {
    setInput("");
    setMisses([]);
    setFeedback(null);
    setPending(null);
    setShaking(false);
    startRef.current = Date.now();
    setNow(startRef.current);
    doneRef.current = false;
    setPhase("playing");
  }, []);

  const finish = useCallback(
    (answer: Answer | null, typed: string | null) => {
      if (doneRef.current || !current) return;
      doneRef.current = true;
      const turn: Turn = {
        promptId: current,
        text: currentData?.data.text ?? current,
        key: answer?.k ?? null,
        typed,
        word: answer?.w ?? null,
        score: answer?.s ?? 0,
        misses,
        ms: Math.min(Date.now() - startRef.current, LIMIT_MS),
      };
      const turns = [...run.turns, turn];
      const finished = mode !== "endless" && turns.length >= run.promptIds.length;
      const next: Run = { ...run, turns, finished };
      setRun(next);
      // daily runs are saved after every prompt, so a reload cannot replay an answered prompt
      if (mode === "daily" || finished) onRun(next);
      revealAtRef.current = Date.now();
      setPhase("reveal");
    },
    [current, currentData, misses, run, mode, onRun],
  );

  // The clock. A ref keeps the latest finish() for the interval.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (phase !== "playing") return;
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n - startRef.current >= LIMIT_MS) finishRef.current(null, null);
    }, 100);
    return () => window.clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "playing") inputRef.current?.focus();
  }, [phase, current]);

  const submit = () => {
    if (!currentData || doneRef.current) return;
    const typed = input.trim();
    if (!typed) return;
    if (pending) {
      finish(pending, typed);
      return;
    }
    const m = currentData.index.match(typed);
    if (!m) {
      setMisses((xs) => (xs.includes(typed) ? xs : [...xs, typed]));
      setFeedback({ kind: "miss", text: `“${typed}” is not on the list. Try another.` });
      setShaking(true);
      inputRef.current?.focus();
      setInput("");
      return;
    }
    if (m.kind === "typo") {
      setPending(m.answer);
      setFeedback({ kind: "typo", text: `Did you mean “${m.answer.w}”? Press Enter to accept, or keep typing.` });
      return;
    }
    finish(m.answer, typed);
  };

  const goNext = useCallback(() => {
    if (run.finished) {
      setPhase("summary");
      return;
    }
    if (mode === "endless") {
      const avoid = new Set([...saved.recent, ...run.promptIds]);
      const [id] = pickMixed(index.prompts, 1, `${run.id}:${run.turns.length}`, avoid);
      setRun((r) => ({ ...r, promptIds: [...r.promptIds, id] }));
      setPhase("intro");
      return;
    }
    if (loaded[run.promptIds[run.turns.length]]) startPrompt();
    else setPhase("intro");
  }, [run, mode, saved.recent, index.prompts, loaded, startPrompt]);

  const endRun = () => {
    const next = { ...run, finished: true };
    setRun(next);
    if (next.turns.length > 0) onRun(next);
    setPhase("summary");
  };

  // Endless: start the next prompt as soon as its data is in.
  useEffect(() => {
    if (mode === "endless" && phase === "intro" && run.turns.length > 0 && currentData) startPrompt();
  }, [mode, phase, run.turns.length, currentData, startPrompt]);

  // Enter moves on from the reveal screen (unless the player is typing in the deep-dive search).
  useEffect(() => {
    if (phase !== "reveal") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // ignore the Enter that submitted the answer (key repeat) for a moment
      if (Date.now() - revealAtRef.current < 600) return;
      if (e.key === "Enter" && !(el && (el.tagName === "INPUT" || el.tagName === "BUTTON"))) {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, goNext]);

  const title =
    mode === "daily" ? `Day #${dayNumber(refId)}` : mode === "pack" ? `Pack · ${packName}` : phase === "summary"
          ? `Endless · ${run.turns.length} prompt${run.turns.length === 1 ? "" : "s"}`
          : `Endless · prompt ${run.turns.length + (phase === "reveal" ? 0 : 1)}`;
  const maxTotal = (mode === "endless" ? Math.max(run.turns.length, 1) : run.promptIds.length) * MAX_PER_PROMPT;
  const remaining = Math.max(0, LIMIT_MS - (now - startRef.current));
  const secs = Math.ceil(remaining / 1000);

  const revealData = lastTurn ? loaded[lastTurn.promptId]?.data : undefined;

  const progress = useMemo(
    () =>
      mode === "endless"
        ? null
        : run.promptIds.map((id, i) => {
            const t = run.turns[i];
            const cls = t ? (t.key ? "done" : "zero") : i === run.turns.length && phase === "playing" ? "now" : "";
            return <span key={id} className={`dot ${cls}`} title={t ? `${t.score} points` : undefined} />;
          }),
    [mode, run, phase],
  );

  return (
    <main className="page game">
      <header className="bar">
        <a href="#/" className="back" aria-label="Back to home">
          ← Long Tail
        </a>
        <span className="bar-title">{title}</span>
        <span className="bar-score" aria-label={`Score ${total} of ${maxTotal}`}>
          {total}
          <span className="muted"> / {maxTotal}</span>
        </span>
      </header>
      {progress && <div className="progress">{progress}</div>}

      {loadError && (
        <p className="error">
          A word list did not load ({loadError}).{" "}
          <button className="btn small" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      )}

      {phase === "intro" && (
        <section className="card intro">
          {mode === "endless" && run.turns.length > 0 ? (
            <p className="muted">Loading the next prompt…</p>
          ) : (
            <>
              <h2>{mode === "daily"
                  ? run.turns.length
                    ? "Continue your run"
                    : refId === today()
                      ? "Today's run"
                      : `Run for ${refId}`
                  : mode === "pack"
                    ? packName
                    : "Endless"}</h2>
              <p className="muted">
                {mode === "endless"
                  ? `${SECONDS_PER_PROMPT} seconds per prompt. Keep going as long as you like; end the run from any result screen.`
                  : `${run.promptIds.length - run.turns.length} prompt${run.promptIds.length - run.turns.length === 1 ? "" : "s"} left · ${SECONDS_PER_PROMPT} seconds each. The clock starts when you press start.`}
              </p>
              <button className="btn primary big" onClick={startPrompt} disabled={!currentData} autoFocus>
                {currentData ? (run.turns.length ? "Continue ▸" : "Start ▸") : "Loading…"}
              </button>
            </>
          )}
        </section>
      )}

      {phase === "playing" && currentData && (
        <section className="card play">
          <div className={`timer ${secs <= 5 ? "low" : ""}`} role="timer" aria-live="off">
            <div className="timer-fill" style={{ width: `${(remaining / LIMIT_MS) * 100}%` }} />
            <span className="timer-num">{secs}s</span>
          </div>
          <p className="prompt-pre">Name</p>
          <h2 className="prompt">{currentData.data.text}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className={`answer ${shaking ? "shake" : ""}`}
            onAnimationEnd={() => setShaking(false)}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (pending) {
                  setPending(null);
                  setFeedback(null);
                }
              }}
              placeholder="type one answer…"
              aria-label={`Name ${currentData.data.text}`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={40}
            />
            <button className="btn primary" type="submit">
              Enter
            </button>
          </form>
          <p className={`feedback ${feedback?.kind ?? ""}`} aria-live="polite">
            {feedback?.text ?? "\u00a0"}
            {pending && (
              <button className="btn small" type="button" onClick={() => finish(pending, input.trim())}>
                Yes, {pending.w}
              </button>
            )}
          </p>
          <div className="play-foot">
            <span className="muted small">{currentData.data.answers.length.toLocaleString()} answers accepted</span>
            <button className="btn ghost small" type="button" onClick={() => finish(null, null)}>
              Pass
            </button>
          </div>
        </section>
      )}

      {phase === "reveal" && lastTurn && revealData && (
        <Reveal
          turn={lastTurn}
          data={revealData}
          onNext={goNext}
          nextLabel={run.finished ? "See results ▸" : "Next prompt ▸"}
          onEnd={mode === "endless" ? endRun : undefined}
        />
      )}

      {phase === "summary" && <Summary run={run} index={index} onPlayAgain={mode === "daily" ? undefined : onRestart} />}
    </main>
  );
}
