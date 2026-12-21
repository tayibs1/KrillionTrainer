import { useEffect, useState } from "react";
import { aiStatus, cached, runTask, type AiStatus, type Task } from "./client";

export function useAiStatus(): AiStatus | null {
  const [s, setS] = useState<AiStatus | null>(null);
  useEffect(() => {
    let live = true;
    void aiStatus().then((x) => live && setS(x));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** Run a task when `input` is set (and AI is on). Shows a cached answer at once. */
export function useAiTask<I, O>(task: Task<I, O>, input: I | null, enabled: boolean) {
  const key = input ? JSON.stringify(input) : "";
  const [state, setState] = useState<{ key: string; data: O | null; error: string | null; loading: boolean }>({
    key: "",
    data: null,
    error: null,
    loading: false,
  });
  useEffect(() => {
    if (!input || !enabled) return;
    const hit = cached(task, input);
    if (hit) {
      setState({ key, data: hit, error: null, loading: false });
      return;
    }
    const ctl = new AbortController();
    setState({ key, data: null, error: null, loading: true });
    runTask(task, input, ctl.signal)
      .then((data) => setState({ key, data, error: null, loading: false }))
      .catch((e: Error) => {
        if (!ctl.signal.aborted) setState({ key, data: null, error: e.message, loading: false });
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state.key === key ? state : { key, data: null, error: null, loading: !!input && enabled };
}
