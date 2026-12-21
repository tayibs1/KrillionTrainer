/**
 * The AI tasks. Each has a prompt, a model tier and a strict check on the reply.
 * The AI never decides scores in the game: the word lists stay the referee.
 * It does what a dictionary cannot: rate how confusable words are, map the words around
 * a missed word, write near-miss distractors, play a student who gets things wrong, and
 * read patterns in your history.
 */
import type { Task } from "./client";

const str = (x: unknown, max = 300): string | null =>
  typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
const strList = (x: unknown, n: number): string[] =>
  Array.isArray(x) ? x.map((v) => str(v, 60)).filter((v): v is string => !!v).slice(0, n) : [];
const clamp01 = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : null);
const lc = (s: string) => s.toLowerCase();

// ---------- 1. semantic interference map ----------
export interface MapIn {
  word: string;
  def: string;
  prompt: string;
  /** what the player said instead, if anything */
  said?: string;
  /** other accepted answers to the prompt (candidates for neighbours) */
  pool: string[];
}
export interface SemanticMap {
  cue: string;
  contrast: string;
  neighbors: { w: string; why: string }[];
  broader: string[];
  narrower: string[];
  falseFriends: { w: string; means: string }[];
}
export const mapTask: Task<MapIn, SemanticMap> = {
  name: "map",
  tier: "smart",
  maxTokens: 700,
  system:
    "You are a vocabulary coach for a timed word game. Players go blank because they lack retrieval paths to rare words, not because they lack the words. Build those paths. Be accurate and brief; use plain British English.",
  user: (i) => `Prompt: "Name ${i.prompt}".
Target word (rare, worth learning): "${i.word}" — ${i.def}
${i.said ? `The player said "${i.said}" instead.` : "The player did not answer."}
Other accepted answers: ${i.pool.slice(0, 40).join(", ")}

Return JSON:
{"cue": one sentence, a retrieval path: what to think of next time to reach "${i.word}" under time pressure,
 "contrast": one sentence on how "${i.word}" differs from ${i.said ? `"${i.said}"` : "the obvious answers"} (empty string if nothing useful),
 "neighbors": up to 4 words easily confused with it, each {"w","why"} (prefer words from the accepted answers),
 "broader": up to 3 hypernyms, "narrower": up to 3 hyponyms or kinds,
 "falseFriends": up to 3 words that look or sound alike but mean something else, each {"w","means"}}`,
  check: (r) => {
    const o = r as Record<string, unknown>;
    const cue = str(o.cue);
    if (!cue) return null;
    const pairs = (x: unknown, a: string, b: string) =>
      Array.isArray(x)
        ? x
            .map((v) => v as Record<string, unknown>)
            .map((v) => ({ w: str(v?.[a], 60), t: str(v?.[b], 200) }))
            .filter((v): v is { w: string; t: string } => !!v.w && !!v.t)
            .slice(0, 4)
        : [];
    return {
      cue,
      contrast: str(o.contrast) ?? "",
      neighbors: pairs(o.neighbors, "w", "why").map((p) => ({ w: p.w, why: p.t })),
      broader: strList(o.broader, 3),
      narrower: strList(o.narrower, 3),
      falseFriends: pairs(o.falseFriends, "w", "means").map((p) => ({ w: p.w, means: p.t })),
    };
  },
  cacheKey: (i) => `${lc(i.word)}|${lc(i.prompt)}|${lc(i.said ?? "")}`,
};

// ---------- 2. semantic similarity (interference strength) ----------
export interface SimsIn {
  prompt: string;
  pairs: { a: string; b: string }[];
}
export const simsTask: Task<SimsIn, { a: string; b: string; sim: number }[]> = {
  name: "sims",
  tier: "fast",
  maxTokens: 400,
  system:
    "You rate how likely one word is to block recall of another (semantic interference): same category, shared features, similar use. 0 = unrelated, 1 = near-synonyms that are easily mixed up.",
  user: (i) =>
    `Context prompt: "Name ${i.prompt}".\nRate each pair. Return {"pairs":[{"a","b","sim"}]} with sim from 0 to 1.\n${i.pairs
      .map((p) => `- "${p.a}" vs "${p.b}"`)
      .join("\n")}`,
  check: (r, i) => {
    const list = (r as { pairs?: unknown }).pairs;
    if (!Array.isArray(list)) return null;
    const out = i.pairs
      .map((p) => {
        const m = list.find(
          (x) => lc(String((x as Record<string, unknown>)?.a)) === lc(p.a) && lc(String((x as Record<string, unknown>)?.b)) === lc(p.b),
        ) as Record<string, unknown> | undefined;
        const sim = clamp01(m?.sim);
        return sim === null ? null : { ...p, sim };
      })
      .filter((x): x is { a: string; b: string; sim: number } => !!x);
    return out.length ? out : null;
  },
  cacheKey: (i) => i.pairs.map((p) => `${lc(p.a)}>${lc(p.b)}`).join(",") + `|${lc(i.prompt)}`,
};

// ---------- 3. near-miss distractors, with controlled ambiguity ----------
export interface DistractIn {
  word: string;
  def: string;
  /** 1 = clearly different, 2 = same field, 3 = very close (for words you already know well) */
  level: 1 | 2 | 3;
  pool: string[];
}
export const distractTask: Task<DistractIn, { w: string; def: string }[]> = {
  name: "distractors",
  tier: "smart",
  maxTokens: 400,
  system:
    "You write multiple-choice distractors for a vocabulary quiz. Distractors are real English words with their real meanings. They must be wrong for the definition given.",
  user: (i) => `Definition: "${i.def}" (answer: "${i.word}").
Give 3 real words that do NOT fit this definition, at closeness level ${i.level} of 3:
1 = same broad topic but clearly different, 2 = same field, easy to confuse, 3 = very close neighbours that only a careful reader separates.
Prefer words from this list when they fit: ${i.pool.slice(0, 30).join(", ")}
Return {"options":[{"w","def"}]} where def is that word's own short real definition.`,
  check: (r, i) => {
    const list = (r as { options?: unknown }).options;
    if (!Array.isArray(list)) return null;
    const out = list
      .map((v) => v as Record<string, unknown>)
      .map((v) => ({ w: str(v?.w, 60), def: str(v?.def, 200) }))
      .filter((v): v is { w: string; def: string } => !!v.w && !!v.def && lc(v.w) !== lc(i.word))
      .slice(0, 3);
    return out.length >= 2 ? out : null;
  },
  cacheKey: (i) => `${lc(i.word)}|${i.level}`,
};

// ---------- 4. learning by teaching: the AI student gets it wrong ----------
export interface ClaimIn {
  word: string;
  def: string;
  neighbors: string[];
}
export interface Claim {
  claim: string;
  truth: string;
  trap: string;
}
export const claimTask: Task<ClaimIn, Claim> = {
  name: "claim",
  tier: "smart",
  maxTokens: 300,
  system:
    "You play a keen student who has just learned a word and gets its meaning subtly wrong, the way real learners do: mixing it up with a neighbour, over-generalising, or getting the scope wrong. The mistake must be plausible but clearly wrong to someone who knows the word.",
  user: (i) => `Word: "${i.word}". True meaning: ${i.def}
Easily confused with: ${i.neighbors.slice(0, 5).join(", ") || "(none given)"}
Return {"claim": one confident sentence by the student with the mistake, "truth": the correct meaning in one sentence, "trap": what kind of mistake it is, in a few words}`,
  check: (r) => {
    const o = r as Record<string, unknown>;
    const claim = str(o.claim);
    const truth = str(o.truth);
    return claim && truth ? { claim, truth, trap: str(o.trap, 120) ?? "" } : null;
  },
  cacheKey: (i) => lc(i.word),
};

export interface GradeIn {
  word: string;
  def: string;
  claim: string;
  answer: string;
}
export const gradeTask: Task<GradeIn, { score: 0 | 1 | 2; feedback: string }> = {
  name: "grade",
  tier: "smart",
  maxTokens: 250,
  system:
    "You grade a player's correction of a wrong claim about a word. 2 = they say what the word really means (paraphrase is fine), 1 = partly right or vague, 0 = wrong or no real correction. Be fair and brief.",
  user: (i) => `Word: "${i.word}". True meaning: ${i.def}
The wrong claim: ${i.claim}
The player's correction: ${i.answer}
Return {"score": 0|1|2, "feedback": one or two sentences to the player}`,
  check: (r) => {
    const o = r as Record<string, unknown>;
    const s = o.score;
    const feedback = str(o.feedback);
    return (s === 0 || s === 1 || s === 2) && feedback ? { score: s, feedback } : null;
  },
};

// ---------- 5. weakness diagnosis ----------
export interface DiagnoseIn {
  stats: unknown;
}
export interface Diagnosis {
  summary: string;
  patterns: { name: string; evidence: string; drill: string }[];
}
export const diagnoseTask: Task<DiagnoseIn, Diagnosis> = {
  name: "diagnose",
  tier: "deep",
  maxTokens: 900,
  system:
    "You are a coach for a timed rarity word game (name one thing that fits a prompt in 25 seconds; rarer answers score more). From the player's data, find the semantic categories and habits behind their blanks and low scores. Be specific, cite the data, and give drills that fit this game.",
  user: (i) => `Player data (JSON):
${JSON.stringify(i.stats)}

Return {"summary": two sentences, "patterns": up to 4 items {"name": short label, "evidence": what in the data shows it, "drill": one concrete exercise}}`,
  check: (r) => {
    const o = r as Record<string, unknown>;
    const summary = str(o.summary, 500);
    if (!summary || !Array.isArray(o.patterns)) return null;
    const patterns = o.patterns
      .map((p) => p as Record<string, unknown>)
      .map((p) => ({ name: str(p?.name, 80), evidence: str(p?.evidence), drill: str(p?.drill) }))
      .filter((p): p is { name: string; evidence: string; drill: string } => !!p.name && !!p.evidence && !!p.drill)
      .slice(0, 4);
    return { summary, patterns };
  },
};
