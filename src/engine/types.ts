/** One accepted answer for a prompt. Field names are short because the data files are large. */
export interface Answer {
  /** display form, e.g. "Labrador retriever" */
  w: string;
  /** matching key: normalizeKey(w) */
  k: string;
  /** zipf frequency (0 = unknown to wordfreq, ~7 = "the") */
  z: number;
  /** definition */
  d: string;
  /** example sentence, may be "" */
  ex: string;
  /** part of speech: n | v | a | r */
  pos: string;
  /** other words for the same meaning */
  syn: string[];
  /** points, 0-100 */
  s: number;
}

export interface PromptData {
  id: string;
  text: string;
  pack: string;
  kind: "category" | "shades" | "ways" | "pattern";
  /** key of the answer most worth learning, or null */
  gem: string | null;
  /** sorted from most obvious (lowest score) to rarest */
  answers: Answer[];
}

export interface PromptMeta {
  id: string;
  text: string;
  pack: string;
  kind: PromptData["kind"];
  /** number of answers */
  n: number;
}

export interface Pack {
  id: string;
  name: string;
  blurb: string;
  count: number;
}

export interface DataIndex {
  version: number;
  packs: Pack[];
  prompts: PromptMeta[];
}

export type Mode = "daily" | "endless" | "pack";

/** The result of one prompt inside a run. */
export interface Turn {
  promptId: string;
  text: string;
  /** key of the accepted answer, or null if time ran out */
  key: string | null;
  /** what the player typed for the accepted answer */
  typed: string | null;
  /** display form of the accepted answer */
  word: string | null;
  score: number;
  /** guesses that were not on the list */
  misses: string[];
  /** ms from prompt shown to accepted answer (or to time-out) */
  ms: number;
}

export interface Run {
  id: string;
  mode: Mode;
  /** daily: the YYYY-MM-DD it belongs to; pack: the pack id; endless: "" */
  ref: string;
  startedAt: number;
  promptIds: string[];
  turns: Turn[];
  finished: boolean;
}
