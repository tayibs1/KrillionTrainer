import { useEffect, useMemo, useRef, useState } from "react";
import type { PromptData } from "../engine/types";
import {
  buildSession,
  dueCount,
  grade,
  interference,
  recordConfusion,
  type Bank,
  type Card,
  type Grade,
  type Item,
  type Level,
} from "../engine/bank";
import { loadPrompt } from "../engine/data";
import { editDistance, normalizeKey, typoAllowance, variants } from "../engine/match";
import { hash, rng, shuffle } from "../engine/daily";
import { claimTask, distractTask, gradeTask } from "../ai/tasks";
import { runTask } from "../ai/client";
import { useAiStatus, useAiTask } from "../ai/useAi";
import { nearest } from "./SemanticMap";
import { TierBadge } from "./WordCard";

type Update = (f: (b: Bank) => Bank) => void;
type Result = { k: string; w: string; g: Grade };

export default function Review({ bank, update }: { bank: Bank; update: Update }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [i, setI] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const status = useAiStatus();
  const now = Date.now();
  const total = Object.keys(bank.cards).length;
  const due = dueCount(bank, now);

  const start = () => {
    setItems(buildSession(bank, Date.now()));
    setI(0);
    setResults([]);
    window.scrollTo(0, 0);
  };

  const done = (k: string, g: Grade, confusedWith?: { k: string; w: string }) => {
    update((b) => {
      let nb = b;
      if (confusedWith) nb = recordConfusion(nb, confusedWith.k, confusedWith.w, k, Date.now());
      return grade(nb, k, g, Date.now());
    });
    setResults((r) => [...r, { k, w: bank.cards[k]?.w ?? k, g }]);
  };

  const item = items?.[i];
  const card = item ? bank.cards[item.k] : undefined;

  return (
    <main className="page">
      <header className="bar">
        <a href="#/" className="back">
          ← Long Tail
        </a>
        <span className="bar-title">Review</span>
        <span className="bar-score">{items ? `${Math.min(i + 1, items.length)} / ${items.length}` : ""}</span>
      </header>

      {!items && (
        <section className="card center">
          <h2>Your word bank</h2>
          <p>
            <strong>{due}</strong> due now · {total} word{total === 1 ? "" : "s"} saved
          </p>
          <p className="muted small">
            Every prompt you play adds the rare words you missed. Words you keep crowding out with an easy answer come back
            first, and words you mix up are tested side by side.
            {status?.on ? " The AI writes near-miss choices and plays a student for you to correct." : ""}
          </p>
          {due > 0 ? (
            <button className="btn primary big" onClick={start} autoFocus>
              Start review ▸
            </button>
          ) : total > 0 ? (
            <p>Nothing is due. Come back later, or play a run.</p>
          ) : (
            <a className="btn primary" href="#/endless">
              Play a few prompts first
            </a>
          )}
        </section>
      )}

      {items && item && card && i < items.length && status !== null && (
        <Question
          key={`${i}:${item.k}`}
          item={item}
          card={card}
          bank={bank}
          aiOn={!!status?.on}
          onDone={done}
          onNext={() => setI((x) => x + 1)}
        />
      )}

      {items && i >= items.length && (
        <section className="card center">
          <h2>Session done</h2>
          <p>
            {results.filter((r) => r.g >= 2).length} of {results.length} solid.{" "}
            {results.some((r) => r.g === 0) && "The ones you missed come back in ten minutes."}
          </p>
          <div className="words center-words">
            {results.map((r, n) => (
              <span key={n} className={`word ${r.g >= 2 ? "t-common" : r.g === 1 ? "t-rare" : "t-legend"}`}>
                {r.w}
              </span>
            ))}
          </div>
          <div className="reveal-actions center">
            {dueCount(bank, Date.now()) > 0 && (
              <button className="btn" onClick={start}>
                Another round
              </button>
            )}
            <a className="btn primary" href="#/">
              Home
            </a>
          </div>
        </section>
      )}

      {!items && total > 0 && <BankList bank={bank} />}
    </main>
  );
}

function usePrompt(id: string): PromptData | null {
  const [d, setD] = useState<PromptData | null>(null);
  useEffect(() => {
    let live = true;
    loadPrompt(id)
      .then((lp) => live && setD(lp.data))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);
  return d;
}

function Question({
  item,
  card,
  bank,
  aiOn,
  onDone,
  onNext,
}: {
  item: Item;
  card: Card;
  bank: Bank;
  aiOn: boolean;
  onDone: (k: string, g: Grade, confusedWith?: { k: string; w: string }) => void;
  onNext: () => void;
}) {
  const data = usePrompt(card.promptId);
  const [answered, setAnswered] = useState(false);
  const finish = (g: Grade, c?: { k: string; w: string }) => {
    if (answered) return;
    setAnswered(true);
    onDone(card.k, g, c);
  };
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered]);

  return (
    <section className="card review-q">
      <p className="prompt-pre">
        {item.kind === "recall" ? "Recall" : item.kind === "contrast" ? "Which word fits?" : "Teach it back"} · from “Name{" "}
        {card.prompt}”
      </p>
      {item.kind === "recall" && <Recall card={card} answered={answered} finish={finish} />}
      {item.kind === "contrast" && (
        <Contrast card={card} item={item} bank={bank} data={data} aiOn={aiOn} answered={answered} finish={finish} />
      )}
      {item.kind === "teach" && <Teach card={card} bank={bank} data={data} aiOn={aiOn} answered={answered} finish={finish} />}
      {answered && (
        <div className="review-after">
          <p>
            <strong className="wc-word">{card.w}</strong> <TierBadge score={card.s} /> · {card.d}
          </p>
          <div className="reveal-actions">
            <button className="btn primary" onClick={onNext} ref={nextRef}>
              Next ▸
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

type Finish = (g: Grade, confusedWith?: { k: string; w: string }) => void;

function Recall({ card, answered, finish }: { card: Card; answered: boolean; finish: Finish }) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState(false);
  const [verdict, setVerdict] = useState<string | null>(null);
  const t0 = useRef(Date.now());
  const check = () => {
    const k = normalizeKey(text);
    if (!k) return;
    const ok = k === card.k || variants(k).includes(card.k) || editDistance(k, card.k) <= typoAllowance(card.k.length);
    const fast = Date.now() - t0.current < 8000;
    setVerdict(ok ? "Right." : `Not quite: you typed “${text}”.`);
    finish(ok ? (hint ? 1 : fast ? 3 : 2) : 0);
  };
  return (
    <>
      <h2 className="review-def">{card.d}</h2>
      {hint && (
        <p className="muted">
          Starts with “{card.w[0]}”, {card.w.length} letters{card.syn.length ? `; also called ${card.syn[0]}` : ""}.
        </p>
      )}
      {!answered ? (
        <form
          className="answer"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="the word…" autoFocus aria-label="Your answer" />
          <button className="btn primary" type="submit">
            Check
          </button>
        </form>
      ) : (
        <p className={verdict === "Right." ? "ok" : "error"}>{verdict}</p>
      )}
      {!answered && (
        <div className="play-foot">
          <button className="btn ghost small" type="button" onClick={() => setHint(true)} disabled={hint}>
            Hint
          </button>
          <button className="btn ghost small" type="button" onClick={() => finish(0)}>
            I don't know
          </button>
        </div>
      )}
    </>
  );
}

interface Option {
  w: string;
  k: string;
  def: string;
}

function Contrast({
  card,
  item,
  bank,
  data,
  aiOn,
  answered,
  finish,
}: {
  card: Card;
  item: Extract<Item, { kind: "contrast" }>;
  bank: Bank;
  data: PromptData | null;
  aiOn: boolean;
  answered: boolean;
  finish: Finish;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const pool = useMemo(() => (data ? nearest(data.answers, data.answers.find((a) => a.k === card.k) ?? data.answers[0], 30) : []), [data, card.k]);
  const foils: Option[] = item.foils.map((k) => {
    const c = bank.cards[k];
    const a = data?.answers.find((x) => x.k === k);
    const e = bank.edges.find((x) => x.a === k);
    return { k, w: c?.w ?? a?.w ?? e?.aw ?? k, def: c?.d ?? a?.d ?? "" };
  });
  const need = Math.max(0, 3 - foils.length);
  const ai = useAiTask(
    distractTask,
    need > 0 && data ? { word: card.w, def: card.d, level: item.level, pool: pool.map((a) => a.w) } : null,
    aiOn,
  );
  const fill: Option[] | null =
    need === 0
      ? []
      : ai.data
        ? ai.data.map((o) => {
            // a word the dictionary knows keeps its dictionary meaning
            const known = data?.answers.find((a) => a.k === normalizeKey(o.w));
            return { w: o.w, k: normalizeKey(o.w), def: known?.d ?? o.def };
          })
        : (aiOn && ai.loading) || !data
          ? null
          : offlineFoils(pool, card, item.level).map((a) => ({ w: a.w, k: a.k, def: a.d }));

  const options = useMemo(() => {
    if (!fill) return null;
    const seen = new Set([card.k]);
    const list: Option[] = [{ w: card.w, k: card.k, def: card.d }];
    for (const o of [...foils, ...fill]) if (!seen.has(o.k) && list.length < 4) (seen.add(o.k), list.push(o));
    return shuffle(list, rng(hash(card.k + item.level)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill === null, card.k]);

  return (
    <>
      <h2 className="review-def">{card.d}</h2>
      {item.foils.length > 0 && <p className="muted small">You mixed these up before. Look closely.</p>}
      {!options ? (
        <p className="muted">{aiOn ? "The AI is writing near-miss choices…" : "Loading…"}</p>
      ) : (
        <div className="options">
          {options.map((o) => {
            const right = o.k === card.k;
            const cls = !answered ? "" : right ? "right" : o.k === picked ? "wrong" : "dim";
            return (
              <button
                key={o.k}
                className={`option ${cls}`}
                disabled={answered}
                onClick={() => {
                  setPicked(o.k);
                  finish(right ? (item.level >= 2 ? 3 : 2) : 0, right ? undefined : { k: o.k, w: o.w });
                }}
              >
                <strong>{o.w}</strong>
                {answered && o.def && <span className="small"> · {o.def}</span>}
              </button>
            );
          })}
        </div>
      )}
      {ai.error && <p className="error small">AI choices failed ({ai.error}); using the word list.</p>}
    </>
  );
}

/** Without AI: answers to the same prompt; closer scores for higher levels. */
export function offlineFoils<T extends { k: string; s: number }>(pool: T[], card: { k: string; s: number }, level: Level): T[] {
  const others = pool.filter((a) => a.k !== card.k);
  const byDist = others.slice().sort((a, b) => Math.abs(a.s - card.s) - Math.abs(b.s - card.s));
  if (level === 3) return byDist.slice(0, 3);
  if (level === 2) return byDist.slice(3, 6).length >= 2 ? byDist.slice(3, 6) : byDist.slice(0, 3);
  return byDist.slice(-3).reverse();
}

function Teach({
  card,
  bank,
  data,
  aiOn,
  answered,
  finish,
}: {
  card: Card;
  bank: Bank;
  data: PromptData | null;
  aiOn: boolean;
  answered: boolean;
  finish: Finish;
}) {
  const neighbors = useMemo(
    () => [
      ...bank.edges.filter((e) => e.b === card.k).map((e) => e.aw),
      ...(data ? nearest(data.answers, data.answers.find((a) => a.k === card.k) ?? data.answers[0], 4).map((a) => a.w) : []),
    ],
    [bank.edges, card.k, data],
  );
  const claim = useAiTask(claimTask, aiOn && data ? { word: card.w, def: card.d, neighbors } : null, aiOn);
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Without AI: a statement that is either the real meaning or a neighbour's meaning.
  const offline = useMemo(() => {
    if (!data) return null;
    const other = nearest(data.answers, data.answers.find((a) => a.k === card.k) ?? data.answers[0], 3).find((a) => a.d !== card.d);
    const lie = !!other && hash(card.k + card.reps) % 2 === 0;
    return { lie, text: `“${card.w}” means: ${lie ? other!.d : card.d}` };
  }, [data, card]);

  if (aiOn && claim.data) {
    const submit = async () => {
      if (!text.trim() || busy) return;
      setBusy(true);
      try {
        const r = await runTask(gradeTask, { word: card.w, def: card.d, claim: claim.data!.claim, answer: text.trim() });
        setFeedback(r.feedback);
        finish(r.score === 2 ? 2 : r.score === 1 ? 1 : 0);
      } catch (e) {
        setFeedback(`Could not grade (${(e as Error).message}). Compare with the meaning below.`);
        finish(1);
      } finally {
        setBusy(false);
      }
    };
    return (
      <>
        <p className="student">
          <span className="smap-k">your AI study partner says</span>
          {claim.data.claim}
        </p>
        <p>That's wrong. Explain to them what “{card.w}” really means, in your own words.</p>
        {!answered ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="teach-box" autoFocus aria-label="Your correction" />
            <div className="reveal-actions">
              <button className="btn ghost small" type="button" onClick={() => finish(0)}>
                I'm not sure
              </button>
              <button className="btn primary" type="submit" disabled={busy || !text.trim()}>
                {busy ? "Checking…" : "Correct them"}
              </button>
            </div>
          </form>
        ) : (
          <>
            {feedback && <p className="student-reply">{feedback}</p>}
            {claim.data.trap && <p className="muted small">The trap: {claim.data.trap}.</p>}
          </>
        )}
      </>
    );
  }

  if (aiOn && claim.loading) return <p className="muted">Your AI study partner is thinking…</p>;
  if (!offline) return <p className="muted">Loading…</p>;
  return (
    <>
      <p className="student">
        <span className="smap-k">a study partner says</span>
        {offline.text}
      </p>
      <p>Are they right?</p>
      {!answered ? (
        <div className="reveal-actions">
          <button className="btn" onClick={() => finish(offline.lie ? 0 : 2)}>
            Yes, that's right
          </button>
          <button className="btn" onClick={() => finish(offline.lie ? 2 : 0)}>
            No, that's wrong
          </button>
        </div>
      ) : (
        <p className="muted">{offline.lie ? "It was wrong: that is a neighbour's meaning." : "It was right."}</p>
      )}
      {claim.error && <p className="error small">AI partner failed ({claim.error}); using the word list.</p>}
    </>
  );
}

function BankList({ bank }: { bank: Bank }) {
  const now = Date.now();
  const cards = Object.values(bank.cards).sort((a, b) => a.due - b.due);
  return (
    <section className="card">
      <h3>All saved words</h3>
      <ul className="bank-list">
        {cards.map((c) => {
          const inter = interference(bank, c.k);
          return (
            <li key={c.k}>
              <span className="wc-word">{c.w}</span>
              <span className="muted small">{c.prompt}</span>
              <span className="meter" title={`interference ${Math.round(inter * 100)}%`}>
                <span style={{ width: `${Math.round(inter * 100)}%` }} />
              </span>
              <span className="small">{c.due <= now ? "due" : `in ${fmtWait(c.due - now)}`}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">The bar shows interference: how strongly other words crowd this one out.</p>
    </section>
  );
}

function fmtWait(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h`;
  return `${Math.round(h / 24)} days`;
}
