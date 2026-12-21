import { useCallback, useEffect, useState } from "react";
import type { DataIndex, Run } from "./engine/types";
import { loadIndex } from "./engine/data";
import { load, recordRun, save, type Saved } from "./engine/storage";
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
  | { name: "archive" };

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
      return <Game key={key} mode="daily" refId={route.day} index={index} saved={saved} onRun={onRun} onRestart={restart} />;
    case "endless":
      return <Game key={key} mode="endless" refId="" index={index} saved={saved} onRun={onRun} onRestart={restart} />;
    case "pack":
      return index.packs.some((p) => p.id === route.pack) ? (
        <Game key={key} mode="pack" refId={route.pack} index={index} saved={saved} onRun={onRun} onRestart={restart} />
      ) : (
        <Packs index={index} />
      );
    case "packs":
      return <Packs index={index} />;
    case "archive":
      return <Archive saved={saved} />;
    default:
      return <Home index={index} saved={saved} />;
  }
}
