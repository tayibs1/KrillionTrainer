/**
 * Canned AI replies, shaped like the real ones, for FREELLM_MOCK=1.
 * They let you try the AI features (and let the tests run) without any provider keys.
 * They are clearly fake: every text starts with "[mock]".
 */
type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const pick = <T>(xs: T[], n: number): T[] => xs.slice(0, Math.max(0, n));

export function mockReply(task: string, input: unknown): string {
  const i = (input ?? {}) as Any;
  switch (task) {
    case "map": {
      const pool: string[] = Array.isArray(i.pool) ? i.pool : [];
      return JSON.stringify({
        cue: `[mock] Picture where a ${i.word} is used, then name its rarer cousins.`,
        contrast: i.said ? `[mock] ${i.said} is the everyday pick; ${i.word} is narrower.` : "",
        neighbors: pick(pool, 4).map((w) => ({ w, why: `[mock] another answer to “${i.prompt}”` })),
        broader: [`[mock] kind of ${String(i.word).split(" ").pop()}`],
        narrower: [],
        falseFriends: [{ w: `${String(i.word).slice(0, -1)}e`, means: "[mock] a look-alike word" }],
      });
    }
    case "sims":
      return JSON.stringify({
        pairs: (Array.isArray(i.pairs) ? i.pairs : []).map((p: Any) => ({
          a: p.a,
          b: p.b,
          sim: String(p.a).slice(-4) === String(p.b).slice(-4) ? 0.85 : 0.55,
        })),
      });
    case "distractors": {
      const pool: string[] = (Array.isArray(i.pool) ? i.pool : []).filter((w: string) => w !== i.word);
      return JSON.stringify({ options: pick(pool, 3).map((w) => ({ w, def: `[mock] meaning of ${w}` })) });
    }
    case "claim":
      return JSON.stringify({
        claim: `[mock] “${i.word}” means ${Array.isArray(i.neighbors) && i.neighbors[0] ? `the same as “${i.neighbors[0]}”` : "something you eat"}.`,
        truth: i.def,
        trap: "[mock] it mixes the word up with a neighbour",
      });
    case "grade": {
      const words = String(i.def ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? [];
      const hit = words.some((w) => String(i.answer ?? "").toLowerCase().includes(w));
      return JSON.stringify({
        score: hit ? 2 : String(i.answer ?? "").trim().length > 8 ? 1 : 0,
        feedback: hit ? "[mock] Yes, that is the right meaning." : "[mock] Close, but say what it actually means.",
      });
    }
    case "diagnose":
      return JSON.stringify({
        summary: "[mock] You reach for the first common word, then stop.",
        patterns: [
          { name: "[mock] Stopping at the obvious", evidence: "Most answers score under 20.", drill: "Count to three before you type." },
          { name: "[mock] Blank on word-part prompts", evidence: "Time ran out on pattern prompts.", drill: "Play the word parts pack." },
        ],
      });
    default:
      return JSON.stringify({ error: `unknown task ${task}` });
  }
}
