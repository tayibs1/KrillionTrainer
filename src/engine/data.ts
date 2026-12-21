import type { DataIndex, PromptData } from "./types";
import { AnswerIndex } from "./match";

const base = `${import.meta.env.BASE_URL}data/`;

let indexPromise: Promise<DataIndex> | null = null;
const promptCache = new Map<string, Promise<LoadedPrompt>>();

export interface LoadedPrompt {
  data: PromptData;
  index: AnswerIndex;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

export function loadIndex(): Promise<DataIndex> {
  if (!indexPromise) {
    indexPromise = getJson<DataIndex>(`${base}index.json`).catch((e) => {
      indexPromise = null; // allow a retry
      throw e;
    });
  }
  return indexPromise;
}

export function loadPrompt(id: string): Promise<LoadedPrompt> {
  let p = promptCache.get(id);
  if (!p) {
    p = getJson<PromptData>(`${base}p/${encodeURIComponent(id)}.json`).then((data) => ({
      data,
      index: new AnswerIndex(data.answers),
    }));
    p.catch(() => promptCache.delete(id));
    promptCache.set(id, p);
  }
  return p;
}
