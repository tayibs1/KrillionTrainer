import { useCallback, useEffect, useState } from "react";
import type { DataIndex, PromptData, Run, Turn } from "./engine/types";
import { addTurn, loadBank, saveBank, setSims, targetsFor, type Bank } from "./engine/bank";
import { aiStatus, runTask } from "./ai/client";
import { simsTask } from "./ai/tasks";
import Review from "./ui/Review";
import Coach from "./ui/Coach";
import { loadIndex } from "./engine/data";
import { load, recordRun, recordTurn, save, type Saved } from "./engine/storage";
import { FIRST_DAY, today } from "./engine/daily";
import Home from "./ui/Home";
import Game from "./ui/Game";
import Packs from "./ui/Packs";
import Archive from "./ui/Archive";

export type Route =
  | { name: "home" }
  | { name: "daily"; day: string }
  | { name: "endless" }
  | { name: "pack"; pack: string }
  | { name: "packs" }
  | { name: "archive" }
  | { name: "review" }
  | { name: "coach" };

export function parseRoute(hash: string, now: string = today()): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  switch (parts[0]) {
    case "daily": {
      const day = parts[1] ?? now;
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= FIRST_DAY && day <= now;
      return valid ? { name: "daily", day } : { name: "home" };
    }
    case "endless":
      return { name: "endless" };
    case "pack":
      return parts[1] ? { name: "pack", pack: parts[1] } : { name: "packs" };
    case "packs":
      return { name: "packs" };
    case "archive":
      return { name: "archive" };
    case "review":
      return { name: "review" };
    case "coach":
      return { name: "coach" };
    default:
      return { name: "home" };
  }
}

export function go(path: string) {
  window.location.hash = path;
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [index, setIndex] = useState<DataIndex | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved>(() => load());
  const [bank, setBank] = useState<Bank>(() => loadBank());
  // a new key each time the player starts a route, so "play again" gets a fresh game
  const [visit, setVisit] = useState(0);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute(window.location.hash));
      setVisit((v) => v + 1);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const fetchIndex = useCallback(() => {
    setError(null);
    loadIndex()
      .then(setIndex)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(fetchIndex, [fetchIndex]);

  const restart = useCallback(() => {
    setVisit((v) => v + 1);
    window.scrollTo(0, 0);
  }, []);

  const onRun = useCallback((run: Run) => {
    setSaved((s) => {
      const next = recordRun(s, run);
      save(next);
      return next;
    });
  }, []);

  const updateBank = useCallback((f: (b: Bank) => Bank) => {
    setBank((b) => {
      const next = f(b);
      saveBank(next);
      return next;
    });
  }, []);

  // Each finished prompt feeds the word bank. With AI on, the AI then rates how strongly
  // the word you said interferes with each rare word you missed.
  const onTurn = useCallback(
    (turn: Turn, data: PromptData) => {
      setSaved((s) => {
        const next = recordTurn(s, turn);
        save(next);
        return next;
      });
      updateBank((b) => addTurn(b, turn, data, Date.now()).bank);
      const said = turn.key && turn.word ? { k: turn.key, w: turn.word } : null;
      const targets = targetsFor(turn, data);
      if (!said || !targets.length) return;
      void aiStatus()
        .then((st) =>
          st.on ? runTask(simsTask, { prompt: data.text, pairs: targets.map((t) => ({ a: said.w, b: t.w })) }) : null,
        )
        .then((sims) => {
          if (!sims) return;
          const byWord = new Map(targets.map((t) => [t.w.toLowerCase(), t.k]));
          const rows = sims.flatMap((x) => {
            const b = byWord.get(x.b.toLowerCase());
            return b ? [{ a: said.k, b, sim: x.sim }] : [];
          });
          updateBank((bk) => setSims(bk, rows));
        })
        .catch(() => undefined); // the bank keeps its default similarity
    },
    [updateBank],
  );

  if (error) {
    return (
      <main className="page center">
        <h1 className="logo">Long Tail</h1>
        <p className="error">The word lists did not load: {error}</p>
        <button className="btn" onClick={fetchIndex}>
          Try again
        </button>
      </main>
    );
  }
  if (!index) {
    return (
      <main className="page center">
        <h1 className="logo">Long Tail</h1>
        <p className="muted">Loading word lists…</p>
      </main>
    );
  }

  const key = `${visit}:${JSON.stringify(route)}`;
  switch (route.name) {
    case "daily":
      return <Game key={key} mode="daily" refId={route.day} index={index} saved={saved} onRun={onRun} onRestart={restart} onTurn={onTurn} />;
    case "endless":
      return <Game key={key} mode="endless" refId="" index={index} saved={saved} onRun={onRun} onRestart={restart} onTurn={onTurn} />;
    case "pack":
      return index.packs.some((p) => p.id === route.pack) ? (
        <Game key={key} mode="pack" refId={route.pack} index={index} saved={saved} onRun={onRun} onRestart={restart} onTurn={onTurn} />
      ) : (
        <Packs index={index} />
      );
    case "packs":
      return <Packs index={index} />;
    case "archive":
      return <Archive saved={saved} />;
    case "review":
      return <Review key={key} bank={bank} update={updateBank} />;
    case "coach":
      return <Coach saved={saved} index={index} bank={bank} />;
    default:
      return <Home index={index} saved={saved} bank={bank} />;
  }
}
