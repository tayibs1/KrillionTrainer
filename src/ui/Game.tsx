import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Answer, DataIndex, Mode, Run, Turn } from "../engine/types";
import type { Saved } from "../engine/storage";
import { runTotal } from "../engine/storage";
import { loadPrompt, type LoadedPrompt } from "../engine/data";
import { PROMPTS_PER_RUN, SECONDS_PER_PROMPT, dailyPrompts, dayNumber, packPrompts, pickMixed, today } from "../engine/daily";
import { TIERS, tierFor } from "../engine/tiers";
import { deepestPassed, depthFor, formatDepth, type Landmark } from "../engine/geology";
import DigScene, { type Drop, type Fossil } from "./DigScene";
import Reveal from "./Reveal";
import Summary from "./Summary";
import { isMuted, land, miss, rumble, setMuted } from "./sound";

type Phase = "intro" | "playing" | "drop" | "reveal" | "summary";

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
  onTurn,
}: {
  mode: Mode;
  refId: string;
  index: DataIndex;
  saved: Saved;
  onRun: (run: Run) => void;
  /** start a fresh game on the same route */
  onRestart: () => void;
  /** every finished prompt, with its data (feeds the word bank) */
  onTurn?: (turn: Turn, data: LoadedPrompt["data"]) => void;
}) {
  // A daily run that was started before is resumed (or reviewed, if finished).
  const [run, setRun] = useState<Run>(() =>
    mode === "daily" && saved.daily[refId] ? structuredClone(saved.daily[refId]) : newRun(mode, refId, index, saved),
  );
  const [phase, setPhase] = useState<Phase>(() => (run.finished ? "summary" : "intro"));
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [loaded, setLoaded] = useState<Record<string, LoadedPrompt>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  // per-prompt play state
  const [input, setInput] = useState("");
  const [misses, setMisses] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ kind: "miss" | "typo"; text: string } | null>(null);
  const [pending, setPending] = useState<Answer | null>(null);
  const [shaking, setShaking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [drop, setDrop] = useState<Drop | null>(null);
  const [passed, setPassed] = useState<Landmark | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMutedState] = useState(isMuted());
  const startRef = useRef(0);
  const doneRef = useRef(true);
  const revealAtRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const toastTimer = useRef(0);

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
    setDrop(null);
    setPassed(null);
    startRef.current = Date.now();
    setNow(startRef.current);
    doneRef.current = false;
    window.scrollTo(0, 0);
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
      const before = runTotal(run);
      const turns = [...run.turns, turn];
      const finished = mode !== "endless" && turns.length >= run.promptIds.length;
      const next: Run = { ...run, turns, finished };
      setRun(next);
      // daily runs are saved after every prompt, so a reload cannot replay an answered prompt
      if (mode === "daily" || finished) onRun(next);
      if (currentData) onTurn?.(turn, currentData.data);
      window.scrollTo(0, 0);
      setDrop({
        id: turns.length,
        from: depthFor(before),
        to: depthFor(before + turn.score),
        word: answer?.w ?? "",
        tier: tierFor(turn.score).id,
      });
      if (turn.score > 0) rumble(1.2 + turn.score / 100);
      setPhase("drop");
    },
    [current, currentData, misses, run, mode, onRun, onTurn],
  );

  const onLanded = useCallback(() => {
    if (phaseRef.current !== "drop") return;
    revealAtRef.current = Date.now();
    const t = run.turns[run.turns.length - 1];
    if (t?.key) land(TIERS.findIndex((x) => x.id === tierFor(t.score).id));
    setPhase("reveal");
  }, [run.turns]);

  const onCross = useCallback((l: Landmark) => {
    setPassed(l);
    setToast(l.text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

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
    if (phase === "reveal") nextRef.current?.focus({ preventScroll: true });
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
      miss();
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
      setDrop(null);
      window.scrollTo(0, 0);
      setPhase("summary");
      return;
    }
    if (mode === "endless") {
      const avoid = new Set([...saved.recent, ...run.promptIds]);
      const [id] = pickMixed(index.prompts, 1, `${run.id}:${run.turns.length}`, avoid);
      setRun((r) => ({ ...r, promptIds: [...r.promptIds, id] }));
      setDrop(null);
      setPhase("intro");
      return;
    }
    if (loaded[run.promptIds[run.turns.length]]) startPrompt();
    else {
      setDrop(null);
      setPhase("intro");
    }
  }, [run, mode, saved.recent, index.prompts, loaded, startPrompt]);

  const endRun = () => {
    const next = { ...run, finished: true };
    setRun(next);
    if (next.turns.length > 0) onRun(next);
    setDrop(null);
    window.scrollTo(0, 0);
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
      if (e.key === "Enter" && !(el && (el.tagName === "INPUT" || el.tagName === "BUTTON" || el.tagName === "TEXTAREA"))) {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, goNext]);

  const remaining = Math.max(0, LIMIT_MS - (now - startRef.current));
  const secs = Math.ceil(remaining / 1000);
  const revealData = lastTurn ? loaded[lastTurn.promptId]?.data : undefined;
  const yours = lastTurn?.key ? revealData?.answers.find((a) => a.k === lastTurn.key) : undefined;
  const inDrop = phase === "drop" || phase === "reveal";
  const shownScore = phase === "drop" && lastTurn ? total - lastTurn.score : total;

  // HUD squares: one per prompt, coloured by tier once it has landed
  const squares = useMemo(() => {
    if (mode === "endless") return null;
    return run.promptIds.map((_, i) => {
      const t = run.turns[i];
      if (t && !(phase === "drop" && i === run.turns.length - 1)) return t.key ? tierFor(t.score).id : "none";
      return i === run.turns.length - (phase === "drop" ? 1 : 0) && phase !== "summary" ? "now" : null;
    });
  }, [mode, run, phase]);

  const promptNo = Math.min(run.turns.length + (phase === "intro" || phase === "playing" ? 1 : 0), run.promptIds.length);
  const hudLabel =
    phase === "summary"
      ? "run complete"
      : mode === "endless"
        ? `endless · prompt ${Math.max(1, promptNo)}`
        : `prompt ${Math.max(1, promptNo)} of ${run.promptIds.length}`;

  // Earlier answers stay in the rock where they landed.
  const fossils = useMemo(() => {
    const out: Fossil[] = [];
    let sum = 0;
    run.turns.forEach((t, i) => {
      sum += t.score;
      const isLast = i === run.turns.length - 1;
      if (t.key && t.word && !(isLast && inDrop)) out.push({ depth: depthFor(sum), word: t.word, tier: tierFor(t.score).id });
    });
    return out;
  }, [run.turns, inDrop]);

  const title =
    mode === "daily"
      ? run.turns.length && phase === "intro"
        ? "Continue your run"
        : refId === today()
          ? `Today's dig · #${dayNumber(refId)}`
          : `Dig for ${refId} · #${dayNumber(refId)}`
      : mode === "pack"
        ? `${packName} pack`
        : "Endless dig";

  const tier = tierFor(lastTurn?.score ?? 0);
  const deepest = deepestPassed(depthFor(total));

  return (
    <main className="game">
      <DigScene
        restDepth={depthFor(total)}
        drop={inDrop ? drop : null}
        fossils={fossils}
        anchor={0.3}
        stoneTier={lastTurn?.key ? tierFor(lastTurn.score).id : null}
        onLanded={onLanded}
        onCross={onCross}
        hud={{
          score: shownScore,
          squares,
          label: hudLabel,
          muted,
          onMute: () => {
            setMuted(!muted);
            setMutedState(!muted);
          },
        }}
      >
        {toast && phase === "drop" && <div className="dig-toast">↓ {toast}</div>}

        {phase === "intro" && (
          <div className="dig-center">
            <div className="dig-card">
              {mode === "endless" && run.turns.length > 0 ? (
                <p className="dig-muted">Loading the next prompt…</p>
              ) : (
                <>
                  <p className="dig-kicker">{title}</p>
                  <h2 className="dig-prompt">
                    {mode === "endless"
                      ? "Dig as deep as you can."
                      : `${run.promptIds.length - run.turns.length} prompt${run.promptIds.length - run.turns.length === 1 ? "" : "s"} to go.`}
                  </h2>
                  <p className="dig-muted">
                    {SECONDS_PER_PROMPT} seconds each. Every point drops your stone 20 m. Rare words dig deepest.
                  </p>
                  <button className="dig-go" onClick={startPrompt} disabled={!currentData} autoFocus>
                    {currentData ? (run.turns.length ? "Continue ▼" : "Start digging ▼") : "Loading…"}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {phase === "playing" && currentData && (
          <>
            <div className="dig-center">
              <div className="dig-card">
                <p className="dig-kicker">{hudLabel}</p>
                <h2 className="dig-prompt">Name {currentData.data.text}</h2>
                <p className="dig-hint">▼ rarer words dig deeper ▼</p>
              </div>
            </div>
            <div className="dig-bottom">
              <p className={`dig-feedback ${feedback?.kind ?? ""}`} aria-live="polite">
                {feedback?.text ?? "\u00a0"}
                {pending && (
                  <button className="dig-small" type="button" onClick={() => finish(pending, input.trim())}>
                    Yes, {pending.w}
                  </button>
                )}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
                className={`dig-form ${shaking ? "shake" : ""}`}
                onAnimationEnd={() => setShaking(false)}
              >
                <Ring secs={secs} frac={remaining / LIMIT_MS} />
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
                <button className="dig-go" type="submit">
                  Dig
                </button>
              </form>
              <div className="dig-bar">
                <div className={`dig-bar-fill ${secs <= 5 ? "low" : ""}`} style={{ width: `${(remaining / LIMIT_MS) * 100}%` }} />
              </div>
              <div className="dig-foot">
                <span>{currentData.data.answers.length.toLocaleString()} answers accepted</span>
                <button className="dig-small" type="button" onClick={() => finish(null, null)}>
                  Pass
                </button>
              </div>
            </div>
          </>
        )}

        {phase === "reveal" && lastTurn && (
          <div className="dig-center low">
            <div className="dig-result">
              {lastTurn.key ? (
                <>
                  <p className={`dig-tier glow-${tier.id}`}>{tier.name}</p>
                  <p className="dig-word">“{lastTurn.word}”</p>
                  <p className="dig-pts">
                    <span className={`glow-${tier.id}`}>+{lastTurn.score} pts</span> · {formatDepth(depthFor(lastTurn.score))} down
                  </p>
                  {yours && <p className="dig-def">{yours.d}</p>}
                </>
              ) : (
                <>
                  <p className="dig-tier">{lastTurn.ms >= LIMIT_MS - 100 ? "Time's up" : "Passed"}</p>
                  <p className="dig-def">The stone stays where it is. See what you could have said below.</p>
                </>
              )}
              {passed && <p className="dig-passed">passed: {passed.text}</p>}
              <div className="dig-actions">
                <button
                  className="dig-small"
                  onClick={() => document.getElementById("learn")?.scrollIntoView({ behavior: "smooth" })}
                >
                  Learn ▾
                </button>
                {mode === "endless" && (
                  <button className="dig-small" onClick={endRun}>
                    End run
                  </button>
                )}
                <button className="dig-go" onClick={goNext} ref={nextRef}>
                  {run.finished ? "See results ▼" : "Dig deeper ▼"}
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === "summary" && (
          <div className="dig-center low">
            <div className="dig-result">
              <p className="dig-tier">{formatDepth(depthFor(total))}</p>
              <p className="dig-word">{total} points</p>
              {deepest && <p className="dig-passed">deepest landmark: {deepest.text}</p>}
              <div className="dig-actions">
                <button
                  className="dig-go"
                  onClick={() => document.getElementById("learn")?.scrollIntoView({ behavior: "smooth" })}
                >
                  Your results ▾
                </button>
              </div>
            </div>
          </div>
        )}
      </DigScene>

      <div className="page below" id="learn">
        {loadError && (
          <p className="error">
            A word list did not load ({loadError}).{" "}
            <button className="btn small" onClick={() => window.location.reload()}>
              Reload
            </button>
          </p>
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
      </div>
    </main>
  );
}

function Ring({ secs, frac }: { secs: number; frac: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className={`dig-ring ${secs <= 5 ? "low" : ""}`} role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">
        <circle cx="28" cy="28" r={r} className="ring-bg" />
        <circle
          cx="28"
          cy="28"
          r={r}
          className="ring-fg"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span>{secs}</span>
    </div>
  );
}
